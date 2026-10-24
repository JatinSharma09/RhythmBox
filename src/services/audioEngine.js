/**
 * RhythmBox High-Performance Dual-Element Audio Engine
 * Features:
 * - Dual HTMLAudioElement architecture for true gapless playback
 * - Smooth Web Audio / programmatic crossfading without gaps
 * - Monotonic session counter + mutex-protected transitions to eliminate cascading skips
 * - High-frequency time subscription without triggering React component tree re-renders
 * - Next track preloading and instant switching
 */

class AudioEngine {
  constructor() {
    this.primaryAudio = new Audio();
    this.secondaryAudio = new Audio();
    this.activeAudio = this.primaryAudio;
    this.standbyAudio = this.secondaryAudio;

    // Playback settings
    this.targetVolume = 1.0;
    this.playbackRate = 1.0;
    this.crossfadeDuration = 2.0; // Seconds
    this.crossfadeEnabled = true;

    // Monotonic playback session counter: discards events from previous tracks
    this.sessionId = 0;

    // Active state
    this.currentTrack = null;
    this.nextTrack = null;
    this.isPlaying = false;
    this.isTransitioning = false;
    this.duration = 0;
    this.currentTime = 0;

    // Guard to ensure auto-crossfade or ended triggers at most ONCE per track session
    this.sessionEndedTriggered = false;
    this.lastErrorTime = 0;

    // Event listeners
    this.timeSubscribers = new Set();
    this.stateSubscribers = new Set();
    this.onEndedCallback = null;
    this.onErrorCallback = null;

    this.fadeInterval = null;

    this._setupAudioListeners(this.primaryAudio, 'primary');
    this._setupAudioListeners(this.secondaryAudio, 'secondary');
  }

  _setupAudioListeners(audio, label) {
    audio.preload = 'auto';

    audio.addEventListener('timeupdate', () => {
      if (audio === this.activeAudio && !this.isTransitioning) {
        this.currentTime = audio.currentTime;
        this.duration = audio.duration || this.duration;
        this._notifyTime();

        // Check if we should trigger gapless auto-crossfade before end of track
        if (
          this.crossfadeEnabled &&
          this.crossfadeDuration > 0 &&
          this.isPlaying &&
          !this.sessionEndedTriggered &&
          this.nextTrack &&
          this.nextTrack.url &&
          audio.duration > 8 &&
          audio.currentTime >= audio.duration - this.crossfadeDuration
        ) {
          // Crossfade only if standby audio has buffered enough data to start instantly
          if (this.standbyAudio.src === this.nextTrack.url && this.standbyAudio.readyState >= 2) {
            this.sessionEndedTriggered = true;
            this._startAutoCrossfade();
          }
        }
      }
    });

    audio.addEventListener('loadedmetadata', () => {
      if (audio === this.activeAudio) {
        this.duration = audio.duration || 0;
        this._notifyTime();
      }
    });

    audio.addEventListener('ended', () => {
      // Only process ended if this is the active audio and transition hasn't already fired for this session
      if (audio === this.activeAudio && !this.sessionEndedTriggered && !this.isTransitioning) {
        this.sessionEndedTriggered = true;
        if (this.onEndedCallback) {
          this.onEndedCallback(false);
        }
      }
    });

    audio.addEventListener('error', (e) => {
      // Ignore errors if audio has no source or is currently the standby element
      if (!audio.src || audio !== this.activeAudio || !this.isPlaying) return;

      const now = Date.now();
      // Debounce error handling: never skip more than once every 4 seconds
      if (now - this.lastErrorTime < 4000) return;
      this.lastErrorTime = now;

      console.warn(`[AudioEngine ${label}] playback error:`, e);
      if (this.onErrorCallback) {
        this.onErrorCallback(e);
      }
    });
  }

  // --- Track Loading and Playback Controls ---

  async playTrack(track, options = {}) {
    if (!track || !track.url) return;
    const { startTime = 0, withCrossfade = false } = options;

    const currentSession = ++this.sessionId;
    this.sessionEndedTriggered = false;
    this.currentTrack = track;

    this._stopFades();

    // Crossfade requested and applicable
    if (withCrossfade && this.crossfadeEnabled && this.isPlaying) {
      await this._crossfadeTo(track, startTime, currentSession);
      return;
    }

    // Direct playback on active audio element
    this.isTransitioning = false;

    // If standbyAudio already has this track buffered, swap directly!
    if (this.standbyAudio.src === track.url && this.standbyAudio.readyState >= 2) {
      const outgoing = this.activeAudio;
      const incoming = this.standbyAudio;

      outgoing.pause();
      outgoing.currentTime = 0;
      outgoing.volume = 0;

      incoming.volume = this.targetVolume;
      incoming.playbackRate = this.playbackRate;
      incoming.currentTime = startTime;

      this.activeAudio = incoming;
      this.standbyAudio = outgoing;

      try {
        await incoming.play();
        if (this.sessionId !== currentSession) return;
        this.isPlaying = true;
        this.currentTime = incoming.currentTime;
        this.duration = incoming.duration || 0;
        this._notifyState();
        this._notifyTime();
        return;
      } catch (err) {
        if (err.name !== 'AbortError') {
          console.warn('Standby swap play failed, falling back to direct load:', err);
        }
      }
    }

    // Standard load & play on activeAudio
    const outgoing = this.standbyAudio;
    outgoing.pause();
    outgoing.currentTime = 0;
    outgoing.volume = 0;

    if (this.activeAudio.src !== track.url) {
      this.activeAudio.src = track.url;
      this.activeAudio.load();
    }

    this.activeAudio.currentTime = startTime;
    this.activeAudio.volume = this.targetVolume;
    this.activeAudio.playbackRate = this.playbackRate;

    try {
      await this.activeAudio.play();
      if (this.sessionId !== currentSession) return;
      this.isPlaying = true;
      this.currentTime = this.activeAudio.currentTime;
      this.duration = this.activeAudio.duration || 0;
      this._notifyState();
      this._notifyTime();
    } catch (err) {
      if (err.name !== 'AbortError') {
        console.warn('Play interrupted or failed:', err);
      }
      if (this.sessionId === currentSession) {
        this.isPlaying = false;
        this._notifyState();
      }
    }
  }

  async resume() {
    if (this.activeAudio.src) {
      try {
        await this.activeAudio.play();
        this.isPlaying = true;
        this._notifyState();
      } catch (err) {
        console.warn('Resume failed:', err);
      }
    }
  }

  pause() {
    this._stopFades();
    this.isTransitioning = false;
    this.activeAudio.pause();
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
    if (Number.isFinite(time) && this.activeAudio) {
      this.activeAudio.currentTime = Math.max(0, Math.min(time, this.duration || time));
      this.currentTime = this.activeAudio.currentTime;
      this._notifyTime();
    }
  }

  setVolume(vol) {
    const clamped = Math.max(0, Math.min(1, vol));
    this.targetVolume = clamped;
    if (!this.isTransitioning) {
      this.activeAudio.volume = clamped;
    }
    this._notifyState();
  }

  setPlaybackRate(rate) {
    this.playbackRate = rate;
    this.activeAudio.playbackRate = rate;
    this.standbyAudio.playbackRate = rate;
    this._notifyState();
  }

  setCrossfade(enabled, durationSeconds = 2.0) {
    this.crossfadeEnabled = enabled;
    this.crossfadeDuration = durationSeconds;
    this._notifyState();
  }

  // Preload next track onto the standby audio element
  preloadNextTrack(track) {
    this.nextTrack = track;
    if (track && track.url && this.standbyAudio.src !== track.url) {
      try {
        this.standbyAudio.src = track.url;
        this.standbyAudio.preload = 'auto';
        this.standbyAudio.volume = 0;
        this.standbyAudio.currentTime = 0;
        this.standbyAudio.load();
      } catch (err) {
        console.warn('Preload next track warning:', err);
      }
    }
  }

  // --- Gapless Crossfade Logic ---

  async _crossfadeTo(newTrack, startTime = 0, session) {
    this.isTransitioning = true;
    this._stopFades();

    const outgoing = this.activeAudio;
    const incoming = this.standbyAudio;

    // Prepare incoming track
    if (incoming.src !== newTrack.url) {
      incoming.src = newTrack.url;
      incoming.load();
    }
    incoming.currentTime = startTime;
    incoming.volume = 0;
    incoming.playbackRate = this.playbackRate;

    try {
      await incoming.play();
    } catch (e) {
      if (session !== this.sessionId) return;
      console.warn('Crossfade incoming play error, falling back to direct play:', e);
      this.isTransitioning = false;
      this.playTrack(newTrack, { startTime, withCrossfade: false });
      return;
    }

    if (session !== this.sessionId) {
      incoming.pause();
      return;
    }

    // Switch activeAudio to incoming immediately so timeupdate on outgoing is ignored
    this.activeAudio = incoming;
    this.standbyAudio = outgoing;
    this.currentTime = incoming.currentTime;
    this.duration = incoming.duration || 0;

    const durationMs = Math.max(500, this.crossfadeDuration * 1000);
    const steps = 20;
    const intervalMs = durationMs / steps;
    const startVolume = outgoing.volume || this.targetVolume;
    let stepCount = 0;

    this.fadeInterval = setInterval(() => {
      if (session !== this.sessionId) {
        this._stopFades();
        outgoing.pause();
        outgoing.volume = 0;
        return;
      }

      stepCount++;
      const ratio = stepCount / steps;

      outgoing.volume = Math.max(0, startVolume * (1 - ratio));
      incoming.volume = Math.min(this.targetVolume, this.targetVolume * ratio);

      if (stepCount >= steps) {
        this._stopFades();
        outgoing.pause();
        outgoing.currentTime = 0;
        outgoing.volume = 0;

        this.isTransitioning = false;
        this.isPlaying = true;
        this._notifyState();
        this._notifyTime();
      }
    }, intervalMs);
  }

  _startAutoCrossfade() {
    if (!this.nextTrack || this.isTransitioning) return;
    if (this.onEndedCallback) {
      this.onEndedCallback(true);
    }
  }

  _stopFades() {
    if (this.fadeInterval) {
      clearInterval(this.fadeInterval);
      this.fadeInterval = null;
    }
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
    this._stopFades();
    this.primaryAudio.pause();
    this.secondaryAudio.pause();
    this.timeSubscribers.clear();
    this.stateSubscribers.clear();
  }
}

export const audioEngine = new AudioEngine();
export default audioEngine;
