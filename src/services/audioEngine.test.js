import { describe, it, expect, beforeEach, vi } from "vitest";
import { audioEngine } from "./audioEngine";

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
});
