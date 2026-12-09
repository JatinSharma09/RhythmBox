/**
 * RhythmBox Client-Side Algorithmic "For You" Mix Engine
 * Computes personalized Quick Picks and Made-For-You Mixes synchronously in memory
 * from existing PlayerContext pools (favorites, history, playlists, trending songs, homePlaylists)
 * with zero extra network waterfalls.
 */

import { normalizeSong } from "../utils/songUtils";

export const MOOD_FILTERS = [
  { id: "all", label: "All", keywords: [] },
  {
    id: "chill",
    label: "Chill",
    keywords: ["lofi", "chill", "slowed", "reverb", "acoustic", "unplugged", "monsoon", "rain", "sukoon", "soft", "night"],
  },
  {
    id: "energy",
    label: "Workout & Energy",
    keywords: ["party", "dance", "badshah", "rap", "hip hop", "bass", "workout", "remix", "dj", "viral", "high", "bhangra"],
  },
  {
    id: "romance",
    label: "Romance",
    keywords: ["love", "ishq", "pyaar", "mohabbat", "dil", "romance", "romantic", "arijit", "tum", "tera", "mere"],
  },
  {
    id: "focus",
    label: "Focus",
    keywords: ["instrumental", "piano", "flute", "ambient", "classical", "study", "peace", "meditation"],
  },
  {
    id: "devotional",
    label: "Devotional",
    keywords: ["bhakti", "chalisa", "aarti", "mantra", "bhajan", "shiva", "hanuman", "ram", "krishna", "mata"],
  },
];

function isAlreadyNormalizedSong(item) {
  return (
    item &&
    typeof item === "object" &&
    typeof item.id === "string" &&
    typeof item.title === "string" &&
    typeof item.artist === "string" &&
    typeof item.album === "string" &&
    typeof item.image === "string" &&
    typeof item.url === "string" &&
    typeof item.downloadUrl === "string" &&
    typeof item.duration === "number" &&
    !item.name &&
    !Array.isArray(item.artists?.primary)
  );
}

function dedupeSongs(rawList) {
  const seen = new Map();
  for (const item of rawList || []) {
    const norm = isAlreadyNormalizedSong(item) ? item : normalizeSong(item);
    if (norm && norm.id && norm.url && !norm.url.includes("jiosaavn.com/song")) {
      const existing = seen.get(norm.id);
      if (!existing) {
        seen.set(norm.id, norm);
      } else if (
        !(existing.duration > 0) ||
        !existing.artistId ||
        !existing.albumId ||
        !existing.downloadUrl ||
        !existing.album ||
        existing.album === "RhythmBox"
      ) {
        // Enrich missing metadata (duration, artistId, albumId, downloadUrl) from later occurrences
        seen.set(norm.id, {
          ...existing,
          duration: existing.duration > 0 ? existing.duration : norm.duration,
          artistId: existing.artistId || norm.artistId,
          albumId: existing.albumId || norm.albumId,
          downloadUrl: existing.downloadUrl || norm.downloadUrl,
          album:
            existing.album && existing.album !== "RhythmBox"
              ? existing.album
              : norm.album,
        });
      }
    }
  }
  return Array.from(seen.values());
}

function getArtistTokens(artistStr) {
  return String(artistStr || "")
    .split(/,|&|\band\b|\bfeat\.?\b/i)
    .map((s) => s.trim().toLowerCase())
    .filter((s) => s && s !== "unknown artist" && s !== "various artists");
}

function matchesMood(song, moodKeywords, playlistHint = "") {
  if (!moodKeywords || moodKeywords.length === 0) return 0;
  const haystack = `${song.title} ${song.artist} ${song.album} ${playlistHint}`.toLowerCase();
  let hits = 0;
  for (const kw of moodKeywords) {
    if (haystack.includes(kw)) hits++;
  }
  return hits;
}

/**
 * Generates personalized Quick Picks and Algorithmic Daily Mixes
 */
export function buildForYouRecommendations({
  favorites = [],
  history = [],
  playlists = [],
  trendingSongs = [],
  homePlaylists = [],
  activeMood = "all",
}) {
  const favSongs = dedupeSongs(favorites);
  const historySongs = dedupeSongs(history);
  const userPlaylistSongs = dedupeSongs(
    (playlists || []).flatMap((pl) => pl.songs || [])
  );

  // Tag catalog pool tracks with source playlist name for rich mood inference
  const playlistHintMap = new Map();
  const homePoolRaw = [];
  for (const pl of homePlaylists || []) {
    const plName = pl?.name || "";
    for (const s of pl?.songs || []) {
      const id = String(s?.id || "");
      if (id && !playlistHintMap.has(id)) {
        playlistHintMap.set(id, plName);
      }
      homePoolRaw.push(s);
    }
  }

  const catalogPool = dedupeSongs([...trendingSongs, ...homePoolRaw]);
  const allPool = dedupeSongs([...favSongs, ...historySongs, ...userPlaylistSongs, ...catalogPool]);
  const enrichedById = new Map(allPool.map((s) => [s.id, s]));
  const enrich = (list) => list.map((s) => enrichedById.get(s.id) || s);

  const enrichedFavs = enrich(favSongs);
  const enrichedHistory = enrich(historySongs);

  // Build artist affinity scores from Favorites (3x), Custom Playlists (2x), and History (recency decay)
  const artistAffinity = new Map();
  const addAffinity = (song, weight) => {
    for (const artist of getArtistTokens(song.artist)) {
      artistAffinity.set(artist, (artistAffinity.get(artist) || 0) + weight);
    }
  };

  favSongs.forEach((s) => addAffinity(s, 3.0));
  userPlaylistSongs.forEach((s) => addAffinity(s, 2.0));
  historySongs.forEach((s, idx) => {
    const recencyWeight = Math.max(0.5, 2.2 - idx * 0.05);
    addAffinity(s, recencyWeight);
  });

  // Find user's top affinity artists (preserving display casing)
  const artistDisplayNames = new Map();
  [...favSongs, ...historySongs, ...userPlaylistSongs].forEach((s) => {
    const first = String(s.artist || "").split(",")[0].trim();
    if (first && first !== "Unknown Artist") {
      const key = first.toLowerCase();
      if (!artistDisplayNames.has(key)) artistDisplayNames.set(key, first);
    }
  });

  const sortedArtists = Array.from(artistAffinity.entries()).sort((a, b) => b[1] - a[1]);
  const topArtistKey = sortedArtists[0]?.[0] || "";
  const topArtistLabel = artistDisplayNames.get(topArtistKey) || sortedArtists[0]?.[0] || "";
  const secondArtistKey = sortedArtists[1]?.[0] || "";
  const secondArtistLabel = artistDisplayNames.get(secondArtistKey) || sortedArtists[1]?.[0] || "";

  const favIds = new Set(favSongs.map((s) => s.id));
  const recentIds = new Set(historySongs.slice(0, 15).map((s) => s.id));
  const moodConfig = MOOD_FILTERS.find((m) => m.id === activeMood) || MOOD_FILTERS[0];
  const moodKeywords = moodConfig.keywords;

  // Score every track in the unified pool
  const scoredPool = allPool.map((song, idx) => {
    let score = 0;

    if (favIds.has(song.id)) score += 3.5;
    if (recentIds.has(song.id)) score += 2.0;

    for (const token of getArtistTokens(song.artist)) {
      if (artistAffinity.has(token)) {
        score += Math.min(8, artistAffinity.get(token));
      }
    }

    // Mood boost when a mood chip is selected
    const hint = playlistHintMap.get(song.id) || "";
    const moodHits = matchesMood(song, moodKeywords, hint);
    if (moodKeywords.length > 0) {
      score += moodHits > 0 ? 12 + moodHits * 3 : -4;
    }

    // Slight freshness tie-breaker so Trending songs fill cold-start gracefully
    score += Math.max(0, 1.5 - idx * 0.01);

    return { song, score, moodHits };
  });

  scoredPool.sort((a, b) => b.score - a.score);

  // If mood filter is active, prefer matching mood tracks at the top
  const moodFiltered =
    moodKeywords.length > 0
      ? scoredPool.filter((entry) => entry.moodHits > 0).map((e) => e.song)
      : [];

  // 1. Quick Picks (12 crisp personalized songs)
  const quickPicks = (moodFiltered.length >= 6
    ? moodFiltered
    : scoredPool.map((e) => e.song)
  ).slice(0, 12);

  // Build Algorithmic Mixes (Spotify Daily Mix style)
  const mixes = [];

  // Mix 1: Heavy Rotation / Daily Replay
  const replayCandidates = dedupeSongs([
    ...enrichedFavs,
    ...enrichedHistory,
    ...scoredPool.map((e) => e.song),
  ]);
  if (replayCandidates.length >= 4) {
    mixes.push({
      id: "mix-daily-replay",
      name: favSongs.length > 0 || historySongs.length > 0 ? "Your Heavy Rotation" : "Daily Top Mix",
      description:
        favSongs.length > 0 || historySongs.length > 0
          ? "Tracks you love and return to most"
          : "Today's highest-energy hits curated for you",
      image: replayCandidates[0]?.image,
      collageImages: replayCandidates.slice(0, 4).map((s) => s.image),
      songs: replayCandidates.slice(0, 20),
      songCount: Math.min(20, replayCandidates.length),
      isMix: true,
      accent: "from-emerald-500/30 to-teal-900/40",
    });
  }

  // Mix 2: Artist Spotlight Mix (if user has a clear favorite artist)
  if (topArtistKey) {
    const artistSongs = allPool.filter((s) =>
      getArtistTokens(s.artist).some(
        (tok) => tok === topArtistKey || (secondArtistKey && tok === secondArtistKey)
      )
    );
    const expandedArtistMix = dedupeSongs([
      ...artistSongs,
      ...catalogPool.filter((s) => !recentIds.has(s.id)),
    ]).slice(0, 20);

    if (expandedArtistMix.length >= 4) {
      const subtitleArtists = secondArtistLabel
        ? `${topArtistLabel}, ${secondArtistLabel} & more`
        : `${topArtistLabel} & similar vibes`;
      mixes.push({
        id: "mix-artist-spotlight",
        name: `${topArtistLabel} Mix`,
        description: subtitleArtists,
        image: artistSongs[0]?.image || expandedArtistMix[0]?.image,
        collageImages: expandedArtistMix.slice(0, 4).map((s) => s.image),
        songs: expandedArtistMix,
        songCount: expandedArtistMix.length,
        isMix: true,
        accent: "from-violet-500/30 to-indigo-900/40",
      });
    }
  }

  // Mix 3: Discovery Mix (fresh unheard tracks outside recent history)
  const unheard = scoredPool
    .filter((e) => !recentIds.has(e.song.id) && !favIds.has(e.song.id))
    .map((e) => e.song);
  const discoverySongs = (unheard.length >= 6 ? unheard : catalogPool).slice(0, 20);
  if (discoverySongs.length >= 4) {
    mixes.push({
      id: "mix-discovery",
      name: "Discover Weekly",
      description: "Fresh picks outside your recent rotation",
      image: discoverySongs[0]?.image,
      collageImages: discoverySongs.slice(0, 4).map((s) => s.image),
      songs: discoverySongs,
      songCount: discoverySongs.length,
      isMix: true,
      accent: "from-cyan-500/30 to-blue-900/40",
    });
  }

  // Mix 4: Mood / Chill / Favorites Mix
  const moodMixPool = allPool.filter((s) =>
    matchesMood(s, MOOD_FILTERS[1].keywords, playlistHintMap.get(s.id) || "") > 0
  );
  const chillSongs = dedupeSongs(
    moodMixPool.length >= 6 ? moodMixPool : [...enrichedFavs, ...catalogPool.slice().reverse()]
  ).slice(0, 20);
  if (chillSongs.length >= 4) {
    mixes.push({
      id: "mix-chill-vibes",
      name: moodMixPool.length >= 6 ? "Chill & Unwind Mix" : "Late Night Radio",
      description: "Laid-back tracks tailored for relaxing",
      image: chillSongs[0]?.image,
      collageImages: chillSongs.slice(0, 4).map((s) => s.image),
      songs: chillSongs,
      songCount: chillSongs.length,
      isMix: true,
      accent: "from-amber-500/25 to-rose-900/40",
    });
  }

  return {
    quickPicks,
    mixes,
    topArtist: topArtistLabel,
  };
}
