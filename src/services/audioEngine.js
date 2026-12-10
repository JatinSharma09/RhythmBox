/**
 * RhythmBox High-Performance Dual-Deck Audio Engine
 * Features:
 * - Dual HTMLAudioElement decks for zero-gap preloading and equal-power crossfade transitions
 * - Monotonic session counter + event validation to eliminate duplicate/cascading skips
 * - Seamless shared Web Audio EQ & compressor routing across both decks
 * - Immediate time & duration synchronization + reload position hydration
 */

import offlineDownloads from './offlineDownloads';
import { settingsManager } from './settingsManager';
import { equalizerEngine } from './equalizer';

function createDeckElement() {
  if (typeof Audio === 'undefined') {
    return {
      addEventListener: () => {},
      removeEventListener: () => {},
      play: async () => {},
      pause: () => {},
      load: () => {},
      src: '',
      currentTime: 0,
      duration: 0,
      volume: 1,
      playbackRate: 1,
    };
  }
  const el = new Audio();
  el.preload = 'auto';
  el.crossOrigin = 'anonymous';
  return el;
}

class AudioEngine {
  constructor() {
    this.decks = [createDeckElement(), createDeckElement()];
    this.activeDeckIndex = 0;

    // Playback settings
    this.targetVolume = 1.0;
    this.playbackRate = 1.0;
    const initialSettings = settingsManager.getSettings();
    this.crossfadeDuration = Number(initialSettings.crossfadeDuration) || 0;
    this.crossfadeEnabled = this.crossfadeDuration > 0;

    // Crossfade orchestration state
    this.fadeTimer = null;
    this.crossfadeInProgress = false;
    this.preloadToken = 0;

    // Monotonic playback session counter: discards stale events from previous tracks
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
    this.onCrossfadeNextCallback = null;
    this.onErrorCallback = null;

    this._corsRetriedSession = -1;
    this._setupDeckListeners(0);
    this._setupDeckListeners(1);
    this._setupDspSync();
  }

  // Backward compatibility getters for active <audio> deck
  get audio() {
    return this.decks[this.activeDeckIndex];
  }

  get activeAudio() {
    return this.decks[this.activeDeckIndex];
  }

  _setupDspSync() {
    this._applyCurrentDsp();
    settingsManager.subscribe((settings) => {
      const nextCrossfade = Number(settings.crossfadeDuration) || 0;
      this.crossfadeDuration = nextCrossfade;
      this.crossfadeEnabled = nextCrossfade > 0;

      equalizerEngine.applySettings(this.audio, settings);
      if (this.isPlaying) {
        equalizerEngine.resumeContext();
      }
    });
  }

  _applyCurrentDsp(targetDeck = this.audio) {
    const settings = settingsManager.getSettings();
    equalizerEngine.applySettings(targetDeck, settings);
  }

  _setupDeckListeners(deckIndex) {
    const deck = this.decks[deckIndex];

    deck.addEventListener('timeupdate', () => {
      if (deckIndex !== this.activeDeckIndex || deck._sessionId !== this.sessionId) return;
      this.currentTime = deck.currentTime || 0;
      if (deck.duration && Number.isFinite(deck.duration)) {
        this.duration = deck.duration;
      }
      this._notifyTime();
      this._maybeTriggerCrossfade();
    });

    deck.addEventListener('loadedmetadata', () => {
      if (deckIndex !== this.activeDeckIndex || deck._sessionId !== this.sessionId) return;
      if (deck.duration && Number.isFinite(deck.duration)) {
        this.duration = deck.duration;
      }
      if (deck._pendingStartTime > 0) {
        const clamped = Math.min(deck._pendingStartTime, this.duration || deck._pendingStartTime);
        deck._pendingStartTime = 0;
        try {
          deck.currentTime = clamped;
          this.currentTime = clamped;
        } catch {
          // Ignore seek errors
        }
      }
      this._notifyTime();
    });

    deck.addEventListener('playing', () => {
      if (deckIndex === this.activeDeckIndex && deck._sessionId === this.sessionId) {
        this.isPlaying = true;
        this._notifyState();
      }
    });

    deck.addEventListener('pause', () => {
      if (
        deckIndex === this.activeDeckIndex &&
        deck._sessionId === this.sessionId &&
        !deck.ended &&
        !deck._fadingOut
      ) {
        this.isPlaying = false;
        this._notifyState();
      }
    });

    deck.addEventListener('ended', () => {
      if (
        deckIndex !== this.activeDeckIndex ||
        deck._sessionId !== this.sessionId ||
        this.sessionEndedTriggered
      ) {
        return;
      }
      this.sessionEndedTriggered = true;
      this.crossfadeInProgress = false;
      if (this.onEndedCallback) {
        this.onEndedCallback();
      }
    });

    deck.addEventListener('error', (e) => {
      if (!deck.src || deckIndex !== this.activeDeckIndex || deck._sessionId !== this.sessionId) {
        return;
      }
      if (deck.error && deck.error.code === 1) return;

      // Safety fallback if CDN stream rejects CORS when Web Audio is not attached
      if (
        deck.crossOrigin &&
        !equalizerEngine.ctx &&
        this._corsRetriedSession !== this.sessionId &&
        typeof deck.src === 'string' &&
        !deck.src.startsWith('blob:')
      ) {
        this._corsRetriedSession = this.sessionId;
        const retryUrl = deck.src;
        deck.crossOrigin = null;
        deck.removeAttribute?.('crossorigin');
        deck.src = retryUrl;
        deck.play().catch(() => {});
        return;
      }

      const now = Date.now();
      if (now - this.lastErrorTime < 4000) return;
      this.lastErrorTime = now;

      console.warn('[AudioEngine] Playback error:', deck.error || e);
      if (this.onErrorCallback) {
        this.onErrorCallback(e);
      }
    });
  }

  _maybeTriggerCrossfade() {
    if (
      this.crossfadeDuration <= 0 ||
      this.crossfadeInProgress ||
      !this.isPlaying ||
      !this.onCrossfadeNextCallback
    ) {
      return;
    }
    if (
      this.duration > this.crossfadeDuration + 2 &&
      this.duration - this.currentTime <= this.crossfadeDuration
    ) {
      this.crossfadeInProgress = true;
      this.onCrossfadeNextCallback();
    }
  }

  _cancelCrossfade() {
    if (this.fadeTimer !== null) {
      clearInterval(this.fadeTimer);
      this.fadeTimer = null;
    }
    this.crossfadeInProgress = false;
    const standby = this.decks[1 - this.activeDeckIndex];
    if (standby) {
      standby._fadingOut = false;
      try {
        standby.pause();
      } catch {
        // Ignore pause error
      }
      standby.volume = this.targetVolume;
    }
  }

  _startCrossfadeRamp(oldDeck, newDeck, durationSec) {
    if (this.fadeTimer !== null) {
      clearInterval(this.fadeTimer);
      this.fadeTimer = null;
    }

    const totalMs = Math.max(400, durationSec * 1000);
    const startAt = Date.now();
    const targetVol = this.targetVolume;

    this.fadeTimer = setInterval(() => {
      const elapsed = Date.now() - startAt;
      const p = Math.min(1, elapsed / totalMs);

      // Equal-power crossfade curve avoids mid-transition loudness dip
      const outGain = Math.cos(p * (Math.PI / 2));
      const inGain = Math.sin(p * (Math.PI / 2));

      try {
        oldDeck.volume = Math.max(0, Math.min(1, targetVol * outGain));
        newDeck.volume = Math.max(0, Math.min(1, targetVol * inGain));
      } catch {
        // Ignore volume clamping error
      }

      if (p >= 1) {
        clearInterval(this.fadeTimer);
        this.fadeTimer = null;
        this.crossfadeInProgress = false;
        oldDeck._fadingOut = false;
        try {
          oldDeck.pause();
          oldDeck.volume = targetVol;
        } catch {
          // Ignore cleanup error
        }
      }
    }, 50);
  }

  _resolveEffectiveUrlSync(track) {
    if (!track || !track.url) return '';
    if (!offlineDownloads.isDownloaded(track.id)) {
      return track.url;
    }
    const cachedBlobUrl = offlineDownloads.objectUrlCache.get(String(track.id));
    return cachedBlobUrl || null;
  }

  async _resolveEffectiveUrl(track) {
    if (!track || !track.url) return '';
    const syncUrl = this._resolveEffectiveUrlSync(track);
    if (syncUrl) return syncUrl;
    const resolvedOfflineUrl = await offlineDownloads.getOfflineAudioUrl(track);
    return resolvedOfflineUrl || track.url;
  }

  // --- Track Loading and Playback Controls ---

  async playTrack(track, options = {}) {
    if (!track || !track.url) return;
    const { startTime = 0, useCrossfade = false } = options;

    const currentSession = ++this.sessionId;
    this.preloadToken++; // Invalidate any in-flight standby preload
    this.sessionEndedTriggered = false;
    this.currentTrack = track;

    this.currentTime = startTime;
    this.duration = Number(track.duration) || 0;
    this._notifyTime();

    let effectiveUrl = this._resolveEffectiveUrlSync(track);
    if (!effectiveUrl) {
      effectiveUrl = await this._resolveEffectiveUrl(track);
    }
    if (this.sessionId !== currentSession || !effectiveUrl) return;

    const canCrossfade = Boolean(
      useCrossfade &&
        this.crossfadeDuration > 0 &&
        this.isPlaying &&
        this.audio.src &&
        startTime === 0
    );

    if (canCrossfade) {
      if (this.fadeTimer !== null) {
        clearInterval(this.fadeTimer);
        this.fadeTimer = null;
      }
      const oldDeck = this.decks[this.activeDeckIndex];
      oldDeck._fadingOut = true;
      oldDeck._sessionId = -1;

      this.activeDeckIndex = 1 - this.activeDeckIndex;
      const newDeck = this.decks[this.activeDeckIndex];
      newDeck._fadingOut = false;
      newDeck._sessionId = currentSession;
      newDeck._pendingStartTime = 0;

      const isPreloaded =
        newDeck._preloadedTrackId === String(track.id) &&
        newDeck._preloadedUrl === effectiveUrl &&
        Boolean(newDeck.src);

      if (!isPreloaded) {
        if (typeof Audio !== 'undefined' && !equalizerEngine.ctx && !newDeck.crossOrigin) {
          newDeck.crossOrigin = 'anonymous';
        }
        newDeck.src = effectiveUrl;
      } else {
        try {
          newDeck.currentTime = 0;
        } catch {
          // Ignore
        }
      }
      newDeck._preloadedTrackId = null;
      newDeck._preloadedUrl = null;
      newDeck.volume = 0;
      newDeck.playbackRate = this.playbackRate;

      this._applyCurrentDsp(newDeck);
      equalizerEngine.resumeContext();

      try {
        const playPromise = newDeck.play();
        if (playPromise !== undefined) {
          await playPromise;
        }
        if (this.sessionId !== currentSession) return;
        this.isPlaying = true;
        this.currentTime = newDeck.currentTime || 0;
        this.duration = newDeck.duration || Number(track.duration) || 0;
        this._notifyState();
        this._notifyTime();
        this._startCrossfadeRamp(oldDeck, newDeck, this.crossfadeDuration);
      } catch (err) {
        this._cancelCrossfade();
        if (err.name !== 'AbortError') {
          console.warn('[AudioEngine] Crossfade play failed:', err);
        }
        if (this.sessionId === currentSession) {
          this.isPlaying = false;
          this._notifyState();
        }
      }
      return;
    }

    // Standard / gapless preloaded cut transition
    this._cancelCrossfade();

    const standby = this.decks[1 - this.activeDeckIndex];
    const hasPreloadedStandby =
      startTime === 0 &&
      standby &&
      standby._preloadedTrackId === String(track.id) &&
      standby._preloadedUrl === effectiveUrl &&
      Boolean(standby.src);

    if (hasPreloadedStandby) {
      const previousDeck = this.audio;
      previousDeck._sessionId = -1;
      try {
        previousDeck.pause();
      } catch {
        // Ignore
      }
      this.activeDeckIndex = 1 - this.activeDeckIndex;
      standby._preloadedTrackId = null;
      standby._preloadedUrl = null;
    }

    const active = this.audio;
    active._fadingOut = false;
    active._sessionId = currentSession;
    active._pendingStartTime = startTime > 0 ? startTime : 0;

    const currentSrc = active.src || '';
    const isSameSrc = currentSrc === effectiveUrl || currentSrc.endsWith(effectiveUrl);

    if (!isSameSrc) {
      if (typeof Audio !== 'undefined' && !equalizerEngine.ctx && !active.crossOrigin) {
        active.crossOrigin = 'anonymous';
      }
      active.src = effectiveUrl;
    } else {
      try {
        active.currentTime = startTime > 0 ? startTime : 0;
      } catch {
        // Ignore
      }
    }

    if (startTime > 0) {
      try {
        active.currentTime = startTime;
      } catch {
        // Will apply once metadata loads via _pendingStartTime
      }
    }

    active.volume = this.targetVolume;
    active.playbackRate = this.playbackRate;

    this._applyCurrentDsp(active);
    equalizerEngine.resumeContext();

    try {
      const playPromise = active.play();
      if (playPromise !== undefined) {
        await playPromise;
      }
      if (this.sessionId !== currentSession) return;
      this.isPlaying = true;
      this.currentTime = active.currentTime || 0;
      this.duration = active.duration || Number(track.duration) || 0;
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

  /**
   * Hydrate track + saved playback position after reload without auto-playing.
   */
  async restoreTrackPosition(track, startTime = 0) {
    if (!track || !track.url) return;
    const session = ++this.sessionId;
    this.sessionEndedTriggered = false;
    this.currentTrack = track;
    this.isPlaying = false;
    this.currentTime = Math.max(0, Number(startTime) || 0);
    this.duration = Number(track.duration) || 0;
    this._notifyTime();
    this._notifyState();

    const effectiveUrl = await this._resolveEffectiveUrl(track);
    if (this.sessionId !== session || !effectiveUrl) return;

    const active = this.audio;
    active._sessionId = session;
    active._pendingStartTime = this.currentTime;
    active.preload = 'metadata';
    if (typeof Audio !== 'undefined' && !equalizerEngine.ctx && !active.crossOrigin) {
      active.crossOrigin = 'anonymous';
    }
    active.src = effectiveUrl;
    if (this.currentTime > 0) {
      try {
        active.currentTime = this.currentTime;
      } catch {
        // Applied on loadedmetadata
      }
    }
  }

  async resume() {
    if (this.audio.src) {
      try {
        this._applyCurrentDsp(this.audio);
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
    this._cancelCrossfade();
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
      this._cancelCrossfade();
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
    if (!this.crossfadeInProgress) {
      this.audio.volume = clamped;
    }
    this._notifyState();
  }

  setPlaybackRate(rate) {
    this.playbackRate = rate;
    this.audio.playbackRate = rate;
    this._notifyState();
  }

  setCrossfade(enabled, durationSeconds = 0) {
    const dur = enabled ? Math.max(0, Number(durationSeconds) || 2) : 0;
    this.crossfadeDuration = dur;
    this.crossfadeEnabled = dur > 0;
  }

  async preloadNextTrack(track) {
    if (!track || !track.url) return;
    const token = ++this.preloadToken;
    const sessionAtCall = this.sessionId;

    let effectiveUrl = this._resolveEffectiveUrlSync(track);
    if (!effectiveUrl) {
      effectiveUrl = await this._resolveEffectiveUrl(track);
    }

    // Abort if track switched, another preload superseded this one, or this track is already active
    if (
      !effectiveUrl ||
      token !== this.preloadToken ||
      sessionAtCall !== this.sessionId ||
      (this.currentTrack && String(this.currentTrack.id) === String(track.id))
    ) {
      return;
    }

    // Resolve standby AFTER any await so we never overwrite the newly activated deck
    const standby = this.decks[1 - this.activeDeckIndex];
    if (!standby || standby === this.audio || standby._fadingOut) return;

    const trackId = String(track.id || track.url);
    if (standby._preloadedTrackId === trackId && standby._preloadedUrl === effectiveUrl) {
      return;
    }

    standby._sessionId = -1;
    standby._preloadedTrackId = trackId;
    standby._preloadedUrl = effectiveUrl;
    standby.preload = 'auto';
    if (typeof Audio !== 'undefined' && !equalizerEngine.ctx && !standby.crossOrigin) {
      standby.crossOrigin = 'anonymous';
    }
    standby.src = effectiveUrl;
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
    this._cancelCrossfade();
    for (const deck of this.decks) {
      try {
        deck.pause();
        deck.src = '';
      } catch {
        // Ignore
      }
    }
    this.timeSubscribers.clear();
    this.stateSubscribers.clear();
  }
}

export const audioEngine = new AudioEngine();
export default audioEngine;
