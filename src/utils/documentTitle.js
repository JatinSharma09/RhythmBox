const STATIC_ROUTE_TITLES = {
  "/": "Home",
  "/explore": "Explore",
  "/playlists": "Playlists",
  "/favorites": "Liked Songs",
  "/history": "History",
  "/downloads": "Offline Downloads",
  "/settings": "Settings",
};

export function getDocumentTitle({ isPlaying, currentSong, cleanTitle, pathname }) {
  if (isPlaying && currentSong?.title) {
    const title = cleanTitle ? cleanTitle(currentSong.title) : currentSong.title;
    const artist = currentSong.artist
      ? cleanTitle
        ? cleanTitle(currentSong.artist)
        : currentSong.artist
      : "";
    if (title) {
      return artist ? `${title} - ${artist} • RhythmBox` : `${title} • RhythmBox`;
    }
  }

  const staticName = STATIC_ROUTE_TITLES[pathname];
  if (staticName) {
    return `${staticName} • RhythmBox`;
  }

  if (pathname?.startsWith("/playlist/")) return "Playlist • RhythmBox";
  if (pathname?.startsWith("/artist/")) return "Artist • RhythmBox";
  if (pathname?.startsWith("/album/")) return "Album • RhythmBox";

  return "RhythmBox - Modern Music Player";
}
