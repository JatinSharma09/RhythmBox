/**
 * RhythmBox High-Performance Dual-Element Audio Engine
 * Features:
 * - Dual HTMLAudioElement architecture for true gapless playback
 * - Smooth Web Audio / programmatic crossfading without gaps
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

    // Active state
    this.currentTrack = null;
    this.nextTrack = null;
    this.isPlaying = false;
    this.isCrossfading = false;
    this.duration = 0;
    this.currentTime = 0;

    // Event listeners
    this.timeSubscribers = new Set();
    this.stateSubscribers = new Set();
    this.onEndedCallback = null;
    this.onErrorCallback = null;

    this.crossfadeTimer = null;
    this.fadeInterval = null;

    this._setupAudioListeners(this.primaryAudio);
    this._setupAudioListeners(this.secondaryAudio);
  }

  _setupAudioListeners(audio) {
    audio.preload = 'auto';

    audio.addEventListener('timeupdate', () => {
      if (audio === this.activeAudio) {
        this.currentTime = audio.currentTime;
        this.duration = audio.duration || this.duration;
        this._notifyTime();

        // Check if we should trigger gapless auto-crossfade before end of track
        if (
          this.crossfadeEnabled &&
          !this.isCrossfading &&
          this.nextTrack &&
          audio.duration > 0 &&
          audio.currentTime >= audio.duration - this.crossfadeDuration &&
          audio.duration - audio.currentTime <= this.crossfadeDuration
        ) {
          this._startAutoCrossfade();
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
      if (audio === this.activeAudio && !this.isCrossfading) {
        if (this.onEndedCallback) {
          this.onEndedCallback();
        }
      }
    });

    audio.addEventListener('error', (e) => {
      if (audio === this.activeAudio) {
        console.warn('Audio playback error:', e);
        if (this.onErrorCallback) {
          this.onErrorCallback(e);
        }
      }
    });
  }

  // --- Track Loading and Playback Controls ---

  async playTrack(track, options = {}) {
    if (!track || !track.url) return;
    const { startTime = 0, withCrossfade = false } = options;

    this.currentTrack = track;

    if (withCrossfade && this.crossfadeEnabled && this.isPlaying) {
      await this._crossfadeTo(track, startTime);
      return;
    }

    // Direct playback on active audio element
    this._stopFades();
    this.activeAudio.src = track.url;
    this.activeAudio.currentTime = startTime;
    this.activeAudio.volume = this.targetVolume;
    this.activeAudio.playbackRate = this.playbackRate;

    try {
      await this.activeAudio.play();
      this.isPlaying = true;
      this._notifyState();
    } catch (err) {
      console.warn('Play interrupted or failed:', err);
      this.isPlaying = false;
      this._notifyState();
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
    if (!this.isCrossfading) {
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
      this.standbyAudio.src = track.url;
      this.standbyAudio.preload = 'auto';
      this.standbyAudio.volume = 0;
      this.standbyAudio.currentTime = 0;
      this.standbyAudio.load();
    }
  }

  // --- Gapless Crossfade Logic ---

  async _crossfadeTo(newTrack, startTime = 0) {
    this.isCrossfading = true;
    this._stopFades();

    const outgoing = this.activeAudio;
    const incoming = this.standbyAudio;

    // Prepare incoming track
    if (incoming.src !== newTrack.url) {
      incoming.src = newTrack.url;
    }
    incoming.currentTime = startTime;
    incoming.volume = 0;
    incoming.playbackRate = this.playbackRate;

    try {
      await incoming.play();
    } catch (e) {
      console.warn('Crossfade incoming play error:', e);
    }

    const durationMs = Math.max(500, this.crossfadeDuration * 1000);
    const steps = 30;
    const intervalMs = durationMs / steps;
    const startVolume = outgoing.volume;
    let stepCount = 0;

    this.fadeInterval = setInterval(() => {
      stepCount++;
      const ratio = stepCount / steps;

      outgoing.volume = Math.max(0, startVolume * (1 - ratio));
      incoming.volume = Math.min(this.targetVolume, this.targetVolume * ratio);

      if (stepCount >= steps) {
        this._stopFades();
        outgoing.pause();
        outgoing.currentTime = 0;

        // Swap roles
        this.activeAudio = incoming;
        this.standbyAudio = outgoing;
        this.isCrossfading = false;
        this.isPlaying = true;
        this.currentTrack = newTrack;
        this._notifyState();
      }
    }, intervalMs);
  }

  _startAutoCrossfade() {
    if (!this.nextTrack || this.isCrossfading) return;
    if (this.onEndedCallback) {
      // Trigger next song transition via callback with crossfade
      this.onEndedCallback(true);
    }
  }

  _stopFades() {
    if (this.fadeInterval) {
      clearInterval(this.fadeInterval);
      this.fadeInterval = null;
    }
    if (this.crossfadeTimer) {
      clearTimeout(this.crossfadeTimer);
      this.crossfadeTimer = null;
    }
    this.isCrossfading = false;
  }

  // --- Subscriptions for React & DOM (Zero-Rerender Audio Progress) ---

  subscribeTime(callback) {
    this.timeSubscribers.add(callback);
    // Initial emit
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
