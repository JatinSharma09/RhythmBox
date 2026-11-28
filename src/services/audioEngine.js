/**
 * RhythmBox High-Performance Audio Engine
 * Features:
 * - Single HTMLAudioElement architecture for 100% reliable continuous playback across all browsers
 * - Monotonic session counter + event validation to eliminate duplicate/cascading skips
 * - Immediate time & duration synchronization on track change (no stuck scrubbers)
 * - Zero-rerender high-frequency time subscription for UI components
 * - Rock-solid autoplay continuation on natural track end
 */

import offlineDownloads from './offlineDownloads';
import { settingsManager } from './settingsManager';
import { equalizerEngine } from './equalizer';

class AudioEngine {
  constructor() {
    this.audio = typeof Audio !== 'undefined' ? new Audio() : {
      addEventListener: () => {},
      removeEventListener: () => {},
      play: async () => {},
      pause: () => {},
      load: () => {},
      src: '',
      currentTime: 0,
      duration: 0,
    };
    if (typeof Audio !== 'undefined') {
      this.audio.preload = 'auto';
      // Required so Web Audio API can read CDN audio without CORS tainting
      this.audio.crossOrigin = 'anonymous';
    }

    // Playback settings
    this.targetVolume = 1.0;
    this.playbackRate = 1.0;
    this.crossfadeEnabled = false;
    this.crossfadeDuration = 0;

    // Monotonic playback session counter: discards events from previous tracks
    this.sessionId = 0;

    // Active state
    this.currentTrack = null;
    this.isPlaying = false;
    this.duration = 0;
    this.currentTime = 0;

    // Guard to ensure ended triggers at most ONCE per track session
    this.sessionEndedTriggered = false;
    this.lastErrorTime = 0;

    // Event subscribers
    this.timeSubscribers = new Set();
    this.stateSubscribers = new Set();
    this.onEndedCallback = null;
    this.onErrorCallback = null;

    this._setupAudioListeners();
    this._corsRetriedSession = -1;
    this._setupDspSync();
  }

  _setupDspSync() {
    this._applyCurrentDsp();
    settingsManager.subscribe((settings) => {
      equalizerEngine.applySettings(this.audio, settings);
      if (this.isPlaying) {
        equalizerEngine.resumeContext();
      }
    });
  }

  _applyCurrentDsp() {
    const settings = settingsManager.getSettings();
    equalizerEngine.applySettings(this.audio, settings);
  }

  // Backward compatibility getter for existing code accessing audioEngine.activeAudio
  get activeAudio() {
    return this.audio;
  }

  _setupAudioListeners() {
    this.audio.addEventListener('timeupdate', () => {
      this.currentTime = this.audio.currentTime || 0;
      this.duration = this.audio.duration || this.duration;
      this._notifyTime();
    });

    this.audio.addEventListener('loadedmetadata', () => {
      if (this.audio.duration && Number.isFinite(this.audio.duration)) {
        this.duration = this.audio.duration;
        this._notifyTime();
      }
    });

    this.audio.addEventListener('playing', () => {
      if (this.audio._sessionId === this.sessionId) {
        this.isPlaying = true;
        this._notifyState();
      }
    });

    this.audio.addEventListener('pause', () => {
      // Only set isPlaying = false if not ended and belongs to current session
      if (this.audio._sessionId === this.sessionId && !this.audio.ended) {
        this.isPlaying = false;
        this._notifyState();
      }
    });

    this.audio.addEventListener('ended', () => {
      // Only process ended if this event belongs to the current session and hasn't fired yet
      if (this.audio._sessionId !== this.sessionId || this.sessionEndedTriggered) return;
      this.sessionEndedTriggered = true;
      if (this.onEndedCallback) {
        this.onEndedCallback();
      }
    });

    this.audio.addEventListener('error', (e) => {
      if (!this.audio.src || this.audio._sessionId !== this.sessionId) return;
      // Ignore intentional abort errors (code 1 = MEDIA_ERR_ABORTED)
      if (this.audio.error && this.audio.error.code === 1) return;

      // Safety fallback: if a third-party stream rejects CORS when Web Audio is not attached, retry cleanly without crossOrigin
      if (
        this.audio.crossOrigin &&
        !equalizerEngine.ctx &&
        this._corsRetriedSession !== this.sessionId &&
        typeof this.audio.src === 'string' &&
        !this.audio.src.startsWith('blob:')
      ) {
        this._corsRetriedSession = this.sessionId;
        const retryUrl = this.audio.src;
        this.audio.crossOrigin = null;
        this.audio.removeAttribute?.('crossorigin');
        this.audio.src = retryUrl;
        this.audio.play().catch(() => {});
        return;
      }

      const now = Date.now();
      if (now - this.lastErrorTime < 4000) return;
      this.lastErrorTime = now;

      console.warn('[AudioEngine] Playback error:', this.audio.error || e);
      if (this.onErrorCallback) {
        this.onErrorCallback(e);
      }
    });
  }

  // --- Track Loading and Playback Controls ---

  async playTrack(track, options = {}) {
    if (!track || !track.url) return;
    const { startTime = 0 } = options;

    const currentSession = ++this.sessionId;
    this.sessionEndedTriggered = false;
    this.currentTrack = track;

    // Immediately update local time and duration to match the new track so UI scrubber resets instantly
    this.currentTime = startTime;
    this.duration = Number(track.duration) || 0;
    this._notifyTime();

    this.audio._sessionId = currentSession;

    let effectiveUrl = track.url;
    if (offlineDownloads.isDownloaded(track.id)) {
      const cachedBlobUrl = offlineDownloads.objectUrlCache.get(String(track.id));
      if (cachedBlobUrl) {
        effectiveUrl = cachedBlobUrl;
      } else {
        const resolvedOfflineUrl = await offlineDownloads.getOfflineAudioUrl(track);
        if (this.sessionId !== currentSession) return;
        if (resolvedOfflineUrl) {
          effectiveUrl = resolvedOfflineUrl;
        }
      }
    }

    const currentSrc = this.audio.src || '';
    const isSameSrc = currentSrc === effectiveUrl || currentSrc.endsWith(effectiveUrl);

    if (!isSameSrc) {
      if (typeof Audio !== 'undefined' && !equalizerEngine.ctx && !this.audio.crossOrigin) {
        this.audio.crossOrigin = 'anonymous';
      }
      // Setting .src directly initiates loading without calling .load(), which preserves the browser user-gesture token
      this.audio.src = effectiveUrl;
    } else {
      try {
        this.audio.currentTime = 0;
      } catch {
        // Ignore
      }
    }

    if (startTime > 0) {
      try {
        this.audio.currentTime = startTime;
      } catch {
        // Will apply once metadata loads
      }
    }

    this.audio.volume = this.targetVolume;
    this.audio.playbackRate = this.playbackRate;

    this._applyCurrentDsp();
    equalizerEngine.resumeContext();

    try {
      const playPromise = this.audio.play();
      if (playPromise !== undefined) {
        await playPromise;
      }
      if (this.sessionId !== currentSession) return;
      this.isPlaying = true;
      this.currentTime = this.audio.currentTime || 0;
      this.duration = this.audio.duration || Number(track.duration) || 0;
      this._notifyState();
      this._notifyTime();
    } catch (err) {
      if (err.name === 'NotAllowedError') {
        console.warn('[AudioEngine] Playback blocked by browser autoplay policy:', err);
      } else if (err.name !== 'AbortError') {
        console.warn('[AudioEngine] Play failed:', err);
      }
      if (this.sessionId === currentSession) {
        this.isPlaying = false;
        this._notifyState();
      }
    }
  }

  async resume() {
    if (this.audio.src) {
      try {
        this._applyCurrentDsp();
        await equalizerEngine.resumeContext();
        await this.audio.play();
        this.isPlaying = true;
        this._notifyState();
      } catch (err) {
        console.warn('[AudioEngine] Resume failed:', err);
      }
    }
  }

  pause() {
    this.audio.pause();
    this.isPlaying = false;
    this._notifyState();
  }

  togglePlayPause() {
    if (this.isPlaying) {
      this.pause();
    } else {
      this.resume();
    }
  }

  seek(time) {
    if (Number.isFinite(time)) {
      try {
        this.audio.currentTime = Math.max(0, Math.min(time, this.duration || time));
      } catch {
        // Ignore
      }
      this.currentTime = this.audio.currentTime || 0;
      this._notifyTime();
    }
  }

  setVolume(vol) {
    const clamped = Math.max(0, Math.min(1, vol));
    this.targetVolume = clamped;
    this.audio.volume = clamped;
    this._notifyState();
  }

  setPlaybackRate(rate) {
    this.playbackRate = rate;
    this.audio.playbackRate = rate;
    this._notifyState();
  }

  // Crossfade API kept as harmless no-op for backward compatibility
  setCrossfade(_enabled, _durationSeconds = 0) {
    this.crossfadeEnabled = false;
    this.crossfadeDuration = 0;
  }

  preloadNextTrack(_track) {
    // Single-audio element mode does not load tracks onto a secondary element.
    // apiClient.prefetchNextTrack handles HTTP prefetching cleanly.
  }

  // --- Subscriptions for React & DOM (Zero-Rerender Audio Progress) ---

  subscribeTime(callback) {
    this.timeSubscribers.add(callback);
    callback({
      currentTime: this.currentTime,
      duration: this.duration,
      progress: this.duration > 0 ? (this.currentTime / this.duration) * 100 : 0,
    });
    return () => this.timeSubscribers.delete(callback);
  }

  subscribeState(callback) {
    this.stateSubscribers.add(callback);
    callback({
      isPlaying: this.isPlaying,
      volume: this.targetVolume,
      playbackRate: this.playbackRate,
      currentTrack: this.currentTrack,
    });
    return () => this.stateSubscribers.delete(callback);
  }

  _notifyTime() {
    const payload = {
      currentTime: this.currentTime,
      duration: this.duration,
      progress: this.duration > 0 ? (this.currentTime / this.duration) * 100 : 0,
    };
    this.timeSubscribers.forEach((cb) => cb(payload));
  }

  _notifyState() {
    const payload = {
      isPlaying: this.isPlaying,
      volume: this.targetVolume,
      playbackRate: this.playbackRate,
      currentTrack: this.currentTrack,
    };
    this.stateSubscribers.forEach((cb) => cb(payload));
  }

  destroy() {
    this.audio.pause();
    this.audio.src = '';
    this.timeSubscribers.clear();
    this.stateSubscribers.clear();
  }
}

export const audioEngine = new AudioEngine();
export default audioEngine;
