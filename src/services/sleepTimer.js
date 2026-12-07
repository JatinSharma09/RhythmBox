/**
 * RhythmBox Sleep Timer Service
 * Allows users to set a timer (duration in minutes or 'End of current track')
 * with a smooth audio fade-out to prevent sudden jarring stops.
 */

import audioEngine from "./audioEngine";

class SleepTimerService {
  constructor() {
    this.isActive = false;
    this.mode = null; // 'duration' | 'end-of-song' | null
    this.remainingSeconds = 0;
    this.totalSeconds = 0;
    this.intervalId = null;
    this.originalVolume = 1.0;
    this.subscribers = new Set();
    this.endTrackHandler = null;
  }

  getState() {
    return {
      isActive: this.isActive,
      mode: this.mode,
      remainingSeconds: this.remainingSeconds,
      totalSeconds: this.totalSeconds,
      formattedTime: this.formatTime(this.remainingSeconds),
    };
  }

  formatTime(seconds) {
    if (seconds <= 0) return "00:00";
    const mins = Math.floor(seconds / 60);
    const secs = seconds % 60;
    return `${mins.toString().padStart(2, "0")}:${secs.toString().padStart(2, "0")}`;
  }

  /**
   * Start a countdown timer for a specified duration in minutes
   * @param {number} minutes
   */
  startTimer(minutes) {
    this.cancelTimer();

    const durationSec = Math.max(1, Math.round(minutes * 60));
    this.isActive = true;
    this.mode = "duration";
    this.totalSeconds = durationSec;
    this.remainingSeconds = durationSec;
    this.originalVolume = audioEngine.targetVolume;

    this.notifySubscribers();

    this.intervalId = setInterval(() => {
      this.remainingSeconds -= 1;

      // Smooth 5-second fade-out before ending
      if (this.remainingSeconds <= 5 && this.remainingSeconds > 0) {
        const factor = this.remainingSeconds / 5;
        audioEngine.setVolume(this.originalVolume * factor);
      }

      if (this.remainingSeconds <= 0) {
        this._finishTimer();
      } else {
        this.notifySubscribers();
      }
    }, 1000);
  }

  /**
   * Start timer that pauses playback automatically at the end of the currently playing song
   */
  startEndOfSongTimer() {
    this.cancelTimer();

    this.isActive = true;
    this.mode = "end-of-song";
    this.originalVolume = audioEngine.targetVolume;

    // Estimate remaining seconds based on current audio track
    const current = audioEngine.currentTime || 0;
    const dur = audioEngine.duration || 0;
    this.remainingSeconds = Math.max(0, Math.round(dur - current));
    this.totalSeconds = this.remainingSeconds;

    this.notifySubscribers();

    // Monitor track completion
    this.intervalId = setInterval(() => {
      const c = audioEngine.currentTime || 0;
      const d = audioEngine.duration || 0;
      const left = Math.max(0, Math.round(d - c));
      this.remainingSeconds = left;

      // Soft 3-second fade at very end
      if (left <= 3 && left > 0) {
        const factor = left / 3;
        audioEngine.setVolume(this.originalVolume * factor);
      }

      if (left <= 0 || !audioEngine.isPlaying) {
        this._finishTimer();
      } else {
        this.notifySubscribers();
      }
    }, 1000);
  }

  /**
   * Cancel active timer and restore audio volume
   */
  cancelTimer() {
    if (this.intervalId) {
      clearInterval(this.intervalId);
      this.intervalId = null;
    }

    if (this.isActive) {
      audioEngine.setVolume(this.originalVolume);
    }

    this.isActive = false;
    this.mode = null;
    this.remainingSeconds = 0;
    this.totalSeconds = 0;
    this.notifySubscribers();
  }

  _finishTimer() {
    if (this.intervalId) {
      clearInterval(this.intervalId);
      this.intervalId = null;
    }

    // Pause audio
    try {
      audioEngine.pause();
    } catch {
      // Ignore
    }

    // Restore volume level for future play
    audioEngine.setVolume(this.originalVolume);

    this.isActive = false;
    this.mode = null;
    this.remainingSeconds = 0;
    this.totalSeconds = 0;

    this.notifySubscribers();
  }

  subscribe(callback) {
    this.subscribers.add(callback);
    callback(this.getState());
    return () => this.subscribers.delete(callback);
  }

  notifySubscribers() {
    const state = this.getState();
    for (const sub of this.subscribers) {
      try {
        sub(state);
      } catch (err) {
        console.error("[SleepTimer] Subscriber error:", err);
      }
    }
  }
}

export const sleepTimer = new SleepTimerService();
export default sleepTimer;
