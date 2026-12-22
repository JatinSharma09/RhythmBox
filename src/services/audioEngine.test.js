import { describe, it, expect, beforeEach, vi } from "vitest";
import { audioEngine, isAudioOutputSelectionSupported } from "./audioEngine";

describe("audioEngine dual-deck & crossfade", () => {
  beforeEach(() => {
    audioEngine.destroy();
    audioEngine.activeDeckIndex = 0;
    audioEngine.setCrossfade(false, 0);
    audioEngine.isPlaying = false;
  });

  it("preloads next track onto the standby deck without affecting active deck", async () => {
    const activeDeck = audioEngine.decks[0];
    const standbyDeck = audioEngine.decks[1];
    activeDeck.src = "https://cdn.example.com/song1.mp4";

    await audioEngine.preloadNextTrack({
      id: "song-2",
      url: "https://cdn.example.com/song2.mp4",
    });

    expect(standbyDeck.src).toBe("https://cdn.example.com/song2.mp4");
    expect(standbyDeck._preloadedTrackId).toBe("song-2");
    expect(audioEngine.activeDeckIndex).toBe(0);
  });

  it("restores saved playback position without starting playback", async () => {
    const track = {
      id: "song-restored",
      title: "Restored Track",
      url: "https://cdn.example.com/restored.mp4",
      duration: 240,
    };

    await audioEngine.restoreTrackPosition(track, 95.5);

    expect(audioEngine.currentTrack.id).toBe("song-restored");
    expect(audioEngine.currentTime).toBe(95.5);
    expect(audioEngine.isPlaying).toBe(false);
    expect(audioEngine.audio.src).toBe("https://cdn.example.com/restored.mp4");
  });

  it("switches active deck and starts crossfade when enabled during playback", async () => {
    vi.useFakeTimers();
    try {
      audioEngine.setCrossfade(true, 4);
      audioEngine.isPlaying = true;
      audioEngine.decks[0].src = "https://cdn.example.com/current.mp4";

      await audioEngine.playTrack(
        {
          id: "next-xfade",
          title: "Next Crossfade",
          url: "https://cdn.example.com/next.mp4",
          duration: 200,
        },
        { useCrossfade: true }
      );

      expect(audioEngine.activeDeckIndex).toBe(1);
      expect(audioEngine.decks[1].src).toBe("https://cdn.example.com/next.mp4");

      vi.advanceTimersByTime(4500);
      expect(audioEngine.crossfadeInProgress).toBe(false);
    } finally {
      vi.useRealTimers();
    }
  });

  it("never lets concurrent preloadNextTrack overwrite the active deck when skipping next", async () => {
    const song1 = { id: "s1", title: "Tu Mil Jaaye", url: "https://cdn.example.com/s1.mp4", duration: 200 };
    const song2 = { id: "s2", title: "Dilruba", url: "https://cdn.example.com/s2.mp4", duration: 210 };
    const song3 = { id: "s3", title: "Mangal Rang", url: "https://cdn.example.com/s3.mp4", duration: 220 };

    await audioEngine.playTrack(song1);
    await audioEngine.preloadNextTrack(song2);

    // Simulate clicking Next: playTrack(song2) followed immediately by effect calling preloadNextTrack(song3)
    const playPromise = audioEngine.playTrack(song2);
    const preloadPromise = audioEngine.preloadNextTrack(song3);
    await Promise.all([playPromise, preloadPromise]);

    expect(audioEngine.currentTrack.id).toBe("s2");
    expect(audioEngine.audio.src).toBe("https://cdn.example.com/s2.mp4");
    expect(audioEngine.audio._sessionId).toBe(audioEngine.sessionId);

    const standby = audioEngine.decks[1 - audioEngine.activeDeckIndex];
    expect(standby.src).toBe("https://cdn.example.com/s3.mp4");
    expect(standby._preloadedTrackId).toBe("s3");
  });

  it("detects audio output selection support safely", () => {
    expect(isAudioOutputSelectionSupported()).toBe(false);

    const prevWindow = globalThis.window;
    const prevNavigator = globalThis.navigator;
    const prevHtmlMedia = globalThis.HTMLMediaElement;

    try {
      class MockMediaElement {}
      MockMediaElement.prototype.setSinkId = vi.fn(async () => {});
      Object.defineProperty(globalThis, "window", { value: {}, configurable: true, writable: true });
      Object.defineProperty(globalThis, "HTMLMediaElement", {
        value: MockMediaElement,
        configurable: true,
        writable: true,
      });
      Object.defineProperty(globalThis, "navigator", {
        value: {
          mediaDevices: {
            enumerateDevices: vi.fn(async () => []),
          },
        },
        configurable: true,
        writable: true,
      });

      expect(isAudioOutputSelectionSupported()).toBe(true);
    } finally {
      Object.defineProperty(globalThis, "window", { value: prevWindow, configurable: true, writable: true });
      Object.defineProperty(globalThis, "HTMLMediaElement", { value: prevHtmlMedia, configurable: true, writable: true });
      Object.defineProperty(globalThis, "navigator", { value: prevNavigator, configurable: true, writable: true });
    }
  });

  it("switches output device and falls back to default on NotFoundError", async () => {
    const prevWindow = globalThis.window;
    const prevNavigator = globalThis.navigator;
    const prevHtmlMedia = globalThis.HTMLMediaElement;
    const prevSetSink0 = audioEngine.decks[0].setSinkId;
    const prevSetSink1 = audioEngine.decks[1].setSinkId;
    const prevCallback = audioEngine.onOutputChangeCallback;

    try {
      class MockMediaElement {}
      MockMediaElement.prototype.setSinkId = vi.fn(async () => {});
      Object.defineProperty(globalThis, "window", { value: {}, configurable: true, writable: true });
      Object.defineProperty(globalThis, "HTMLMediaElement", {
        value: MockMediaElement,
        configurable: true,
        writable: true,
      });
      Object.defineProperty(globalThis, "navigator", {
        value: {
          mediaDevices: {
            enumerateDevices: vi.fn(async () => []),
          },
        },
        configurable: true,
        writable: true,
      });

      const sink0 = vi.fn(async (id) => {
        if (id === "missing-device") {
          const err = new Error("Device not found");
          err.name = "NotFoundError";
          throw err;
        }
      });
      const sink1 = vi.fn(async () => {});
      audioEngine.decks[0].setSinkId = sink0;
      audioEngine.decks[1].setSinkId = sink1;

      const cb = vi.fn();
      audioEngine.onOutputChangeCallback = cb;

      const ok = await audioEngine.setAudioOutputDevice("headphones-1");
      expect(ok).toBe(true);
      expect(audioEngine.audioOutputDeviceId).toBe("headphones-1");
      expect(sink0).toHaveBeenCalledWith("headphones-1");
      expect(sink1).toHaveBeenCalledWith("headphones-1");
      expect(cb).toHaveBeenCalledWith({ deviceId: "headphones-1", fellBack: false });

      const failed = await audioEngine.setAudioOutputDevice("missing-device");
      expect(failed).toBe(false);
      expect(audioEngine.audioOutputDeviceId).toBe("default");
      expect(cb).toHaveBeenCalledWith({
        deviceId: "default",
        fellBack: true,
        reason: "NotFoundError",
      });
    } finally {
      audioEngine.decks[0].setSinkId = prevSetSink0;
      audioEngine.decks[1].setSinkId = prevSetSink1;
      audioEngine.onOutputChangeCallback = prevCallback;
      Object.defineProperty(globalThis, "window", { value: prevWindow, configurable: true, writable: true });
      Object.defineProperty(globalThis, "HTMLMediaElement", { value: prevHtmlMedia, configurable: true, writable: true });
      Object.defineProperty(globalThis, "navigator", { value: prevNavigator, configurable: true, writable: true });
    }
  });

  it("unlocks Bluetooth/external outputs via getUserMedia and stops tracks immediately", async () => {
    const prevWindow = globalThis.window;
    const prevNavigator = globalThis.navigator;
    const prevHtmlMedia = globalThis.HTMLMediaElement;

    try {
      class MockMediaElement {}
      MockMediaElement.prototype.setSinkId = vi.fn(async () => {});
      const stopTrack = vi.fn();
      const getUserMedia = vi.fn(async () => ({
        getTracks: () => [{ stop: stopTrack }],
      }));
      let unlocked = false;
      const enumerateDevices = vi.fn(async () =>
        unlocked
          ? [
              { kind: "audiooutput", deviceId: "default", label: "Default" },
              { kind: "audiooutput", deviceId: "bt-1", label: "Sony WH-1000XM5" },
            ]
          : [{ kind: "audiooutput", deviceId: "", label: "" }]
      );

      getUserMedia.mockImplementation(async () => {
        unlocked = true;
        return { getTracks: () => [{ stop: stopTrack }] };
      });

      Object.defineProperty(globalThis, "window", { value: {}, configurable: true, writable: true });
      Object.defineProperty(globalThis, "HTMLMediaElement", {
        value: MockMediaElement,
        configurable: true,
        writable: true,
      });
      Object.defineProperty(globalThis, "navigator", {
        value: { mediaDevices: { enumerateDevices, getUserMedia } },
        configurable: true,
        writable: true,
      });

      const before = await audioEngine.getAudioOutputDevices();
      expect(before).toEqual([]);

      const res = await audioEngine.promptSelectAudioOutput();
      expect(getUserMedia).toHaveBeenCalledWith({ audio: true });
      expect(stopTrack).toHaveBeenCalledTimes(1);
      expect(res.status).toBe("detected");
      expect(res.devices).toEqual([{ deviceId: "bt-1", label: "Sony WH-1000XM5" }]);

      const deniedErr = new Error("Permission denied");
      deniedErr.name = "NotAllowedError";
      getUserMedia.mockRejectedValueOnce(deniedErr);
      const denied = await audioEngine.promptSelectAudioOutput();
      expect(denied.status).toBe("permission-denied");
    } finally {
      Object.defineProperty(globalThis, "window", { value: prevWindow, configurable: true, writable: true });
      Object.defineProperty(globalThis, "HTMLMediaElement", { value: prevHtmlMedia, configurable: true, writable: true });
      Object.defineProperty(globalThis, "navigator", { value: prevNavigator, configurable: true, writable: true });
    }
  });
});
