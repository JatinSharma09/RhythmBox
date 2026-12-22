import { describe, it, expect } from 'vitest';
import {
  cleanTrackTitle,
  cleanArtistName,
  getPrimaryArtistToken,
  isPlausibleDuration,
} from './cleaner';

describe('cleaner.js Title and Artist Cleaner for Lyrics', () => {
  it('cleans Bollywood and soundtrack titles correctly', () => {
    expect(cleanTrackTitle('Barbaad (From "Saiyaara")')).toBe('Barbaad');
    expect(cleanTrackTitle('Parvati (From "Hanuman Ansh")')).toBe('Parvati');
    expect(cleanTrackTitle('Ji Ji Re Ji (From "Eetha")')).toBe('Ji Ji Re Ji');
    expect(cleanTrackTitle('Nazar Lagi - From "Nazar Lagi"')).toBe('Nazar Lagi');
    expect(cleanTrackTitle('Chaleya (From "Jawan")')).toBe('Chaleya');
    expect(cleanTrackTitle('Satranga (From "ANIMAL")')).toBe('Satranga');
    expect(cleanTrackTitle('Tum Hi Ho (Original Motion Picture Soundtrack)')).toBe('Tum Hi Ho');
    expect(cleanTrackTitle('Hanuman Chalisa by Shankar Mahadevan')).toBe('Hanuman Chalisa');
    expect(cleanTrackTitle('Kesariya - by Arijit Singh')).toBe('Kesariya');
    expect(cleanTrackTitle('Hanuman Chalisa by Hariharan', 'Hariharan')).toBe('Hanuman Chalisa');
  });

  it('preserves legitimate titles containing "by" and duo artist names', () => {
    expect(cleanTrackTitle('Stand by Me')).toBe('Stand by Me');
    expect(cleanTrackTitle('Stand by Me', 'Ben E. King')).toBe('Stand by Me');
    expect(cleanTrackTitle('Side by Side')).toBe('Side by Side');
    expect(cleanTrackTitle('Stand by My Side')).toBe('Stand by My Side');

    expect(cleanArtistName('Vishal & Shekhar')).toBe('Vishal & Shekhar');
    expect(cleanArtistName('Salim & Sulaiman')).toBe('Salim & Sulaiman');
    expect(getPrimaryArtistToken('Vishal & Shekhar')).toBe('Vishal');
  });

  it('cleans HTML entities and quotes', () => {
    expect(cleanTrackTitle('Let&#039;s Nacho &quot;Full Audio&quot;')).toBe("Let's Nacho");
    expect(cleanTrackTitle('&quot;Photograph&quot; (Official Video)')).toBe('Photograph');
  });

  it('strips modifiers like slowed, reverb, lofi, remix, acoustic', () => {
    expect(cleanTrackTitle('Kesariya (Slowed + Reverb)')).toBe('Kesariya');
    expect(cleanTrackTitle('Tu Aake Dekhle (Lo-Fi Mix)')).toBe('Tu Aake Dekhle');
    expect(cleanTrackTitle('Apna Bana Le - Lofi Mix')).toBe('Apna Bana Le');
    expect(cleanTrackTitle('Starboy (Remix)')).toBe('Starboy');
    expect(cleanTrackTitle('Blinding Lights - Official Music Video')).toBe('Blinding Lights');
  });

  it('cleans artist names to primary artist and extracts from title if missing', () => {
    expect(cleanArtistName('The Rish, Jubin Nautiyal, Payal Dev')).toBe('The Rish');
    expect(cleanArtistName('Arijit Singh & Pritam')).toBe('Arijit Singh');
    expect(cleanArtistName('Justin Bieber feat. Ludacris')).toBe('Justin Bieber');
    expect(cleanArtistName('Goldie Sohel / Sachin-Jigar')).toBe('Goldie Sohel');
    expect(cleanArtistName('Sadhu Tiwari; Arijit Singh')).toBe('Sadhu Tiwari');
    expect(cleanArtistName('', 'Hanuman Chalisa by Shankar Mahadevan')).toBe('Shankar Mahadevan');
  });

  it('validates plausible song duration', () => {
    // 3 minute track (180s)
    const validLines = [
      { timeMs: 10000, durationMs: 3000 },
      { timeMs: 60000, durationMs: 3000 },
      { timeMs: 170000, durationMs: 4000 }, // ends at 174s (close to 180s)
    ];
    expect(isPlausibleDuration(validLines, 180)).toBe(true);

    // 10 minute track (600s) with 80s difference (should be valid)
    const longSongLines = [
      { timeMs: 10000, durationMs: 3000 },
      { timeMs: 600000, durationMs: 4000 },
      { timeMs: 680000, durationMs: 4000 }, // ends at 684s (within 600 + 150s = 750s)
    ];
    expect(isPlausibleDuration(longSongLines, 600)).toBe(true);

    // Completely wrong song that ends at 500s for a 120s song
    const tooLongLines = [
      { timeMs: 10000, durationMs: 3000 },
      { timeMs: 60000, durationMs: 3000 },
      { timeMs: 490000, durationMs: 4000 },
    ];
    expect(isPlausibleDuration(tooLongLines, 120)).toBe(false);
  });
});
