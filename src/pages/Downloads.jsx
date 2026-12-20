import React, { useEffect, useState, useContext, useMemo } from "react";
import { useNavigate } from "react-router-dom";
import { PlayerContext } from "../context/PlayerContext";
import { useToast } from "../context/ToastContext";
import offlineDownloads from "../services/offlineDownloads";
import SongContextMenu from "../components/SongContextMenu";
import SafeImage from "../components/SafeImage";
import { getInteractiveProps } from "../utils/a11y";
import {
  MdPlayArrow,
  MdShuffle,
  MdDeleteOutline,
  MdDeleteSweep,
  MdOfflinePin,
  MdClose,
  MdMoreVert,
  MdSearch,
  MdDownloadForOffline,
  MdSaveAlt,
} from "react-icons/md";

const Downloads = () => {
  const navigate = useNavigate();
  const { addToast } = useToast();
  const { playSong, setQueue, cleanTitle } = useContext(PlayerContext);

  const [snapshot, setSnapshot] = useState(() => offlineDownloads.getSnapshot());
  const [filterQuery, setFilterQuery] = useState("");
  const [confirmClearAll, setConfirmClearAll] = useState(false);
  const [menuState, setMenuState] = useState({ open: false, song: null, rect: null });
  const [isOnline, setIsOnline] = useState(
    typeof navigator !== "undefined" ? navigator.onLine : true
  );

  useEffect(() => {
    const unsub = offlineDownloads.subscribe(setSnapshot);
    const onOnline = () => setIsOnline(true);
    const onOffline = () => setIsOnline(false);
    window.addEventListener("online", onOnline);
    window.addEventListener("offline", onOffline);
    return () => {
      unsub();
      window.removeEventListener("online", onOnline);
      window.removeEventListener("offline", onOffline);
    };
  }, []);

  const filteredDownloads = useMemo(() => {
    const q = filterQuery.trim().toLowerCase();
    if (!q) return snapshot.downloads;
    return snapshot.downloads.filter(
      (t) =>
        (t.title || "").toLowerCase().includes(q) ||
        (t.artist || "").toLowerCase().includes(q) ||
        (t.album || "").toLowerCase().includes(q)
    );
  }, [snapshot.downloads, filterQuery]);

  const handlePlayAll = () => {
    if (filteredDownloads.length === 0) return;
    setQueue(filteredDownloads);
    playSong(filteredDownloads[0], {}, 0);
  };

  const handleShuffleAll = () => {
    if (filteredDownloads.length === 0) return;
    const shuffled = [...filteredDownloads].sort(() => Math.random() - 0.5);
    setQueue(shuffled);
    playSong(shuffled[0], {}, 0);
  };

  const handleRemoveTrack = async (e, track) => {
    e.stopPropagation();
    await offlineDownloads.removeDownload(track.id);
    addToast(`Removed "${cleanTitle(track.title)}" from downloads`, "info");
  };

  const handleSaveToDevice = async (e, track) => {
    e.stopPropagation();
    try {
      const res = await offlineDownloads.saveToDevice(track);
      addToast(`Saved "${res.filename}" to device`, "success");
    } catch (err) {
      addToast(`Could not export file: ${err.message}`, "error");
    }
  };

  const handleClearAll = async () => {
    if (!confirmClearAll) {
      setConfirmClearAll(true);
      setTimeout(() => setConfirmClearAll(false), 4000);
      return;
    }
    await offlineDownloads.clearAllDownloads();
    setConfirmClearAll(false);
    addToast("Cleared all offline downloads", "info");
  };

  return (
    <div className="min-h-full bg-background pb-44 md:pb-28 px-4 md:px-8 py-6 max-w-6xl mx-auto space-y-6 select-none">
      {/* Header & Storage Banner */}
      <div className="rb-panel border rounded-3xl p-5 md:p-7 space-y-5 shadow-sm">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div>
            <div className="flex items-center gap-2.5">
              <MdOfflinePin size={26} className="text-primary" />
              <h1 className="text-2xl md:text-3xl font-display font-bold text-ink tracking-tight">
                Offline Downloads
              </h1>
            </div>
            <p className="text-xs md:text-sm text-ink-muted mt-1">
              {snapshot.count} track{snapshot.count === 1 ? "" : "s"} saved locally •{" "}
              <strong className="text-ink">
                {offlineDownloads.formatBytes(snapshot.totalBytes)}
              </strong>{" "}
              used
            </p>
          </div>

          <span
            className={`inline-flex items-center gap-2 self-start sm:self-auto px-3.5 py-1.5 rounded-full text-xs font-semibold border ${
              isOnline
                ? "bg-primary/10 border-primary/30 text-primary"
                : "bg-amber-500/15 border-amber-500/30 text-amber-500"
            }`}
          >
            <span
              className={`w-2 h-2 rounded-full ${
                isOnline ? "bg-primary animate-pulse" : "bg-amber-500"
              }`}
            />
            {isOnline ? "Online • Ready" : "Offline Mode Active"}
          </span>
        </div>

        {/* Action Bar */}
        {snapshot.count > 0 && (
          <div className="flex flex-wrap items-center justify-between gap-3 pt-2 border-t border-line">
            <div className="flex flex-wrap items-center gap-2.5">
              <button
                onClick={handlePlayAll}
                className="flex items-center gap-2 bg-primary hover:opacity-90 text-on-primary px-5 py-2.5 rounded-full text-sm font-bold shadow-lg shadow-primary/20 transition-[opacity,transform] duration-[var(--dur-fast)] ease-[var(--ease-out)] cursor-pointer"
              >
                <MdPlayArrow size={20} />
                Play Offline
              </button>
              <button
                onClick={handleShuffleAll}
                className="flex items-center gap-2 bg-tint hover:bg-tint-hover border border-line text-ink px-4 py-2.5 rounded-full text-sm font-semibold transition-colors cursor-pointer"
              >
                <MdShuffle size={18} />
                Shuffle
              </button>
            </div>

            <button
              onClick={handleClearAll}
              className={`flex items-center gap-1.5 px-4 py-2 rounded-full text-xs font-semibold border transition-colors cursor-pointer ${
                confirmClearAll
                  ? "bg-red-500 text-white border-red-500"
                  : "bg-tint hover:bg-red-500/15 text-ink-muted hover:text-red-500 border-line"
              }`}
            >
              <MdDeleteSweep size={16} />
              {confirmClearAll ? "Tap again to confirm delete all" : "Delete All"}
            </button>
          </div>
        )}
      </div>

      {/* Active Downloads Queue */}
      {snapshot.active.length > 0 && (
        <section className="rb-panel border border-primary/25 rounded-2xl p-4 md:p-5 space-y-3">
          <h2 className="text-sm font-bold text-primary uppercase tracking-wider">
            Downloading ({snapshot.active.length})
          </h2>
          <div className="space-y-3">
            {snapshot.active.map(({ id, progress, song }) => (
              <div
                key={id}
                className="flex items-center gap-3 p-3 rounded-xl rb-card"
              >
                <SafeImage
                  src={song.image}
                  alt={cleanTitle(song.title)}
                  iconSize={16}
                  className="w-11 h-11 rounded-lg object-cover flex-shrink-0"
                />
                <div className="flex-1 min-w-0 space-y-1.5">
                  <div className="flex items-center justify-between gap-2">
                    <p className="text-sm font-semibold text-ink truncate">
                      {cleanTitle(song.title)}
                    </p>
                    <span className="text-xs font-mono font-bold text-primary tabular-nums">
                      {progress}%
                    </span>
                  </div>
                  <div className="h-1.5 w-full bg-tint-hover rounded-full overflow-hidden">
                    <div
                      className="h-full w-full bg-primary origin-left transition-transform duration-[var(--dur-base)] ease-[var(--ease-snappy)] rounded-full"
                      style={{ transform: `scaleX(${Math.min(1, Math.max(0, progress / 100))})` }}
                    />
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => offlineDownloads.cancelDownload(id)}
                  aria-label="Cancel download"
                  className="p-2 rounded-full text-ink-muted hover:text-ink hover:bg-tint-hover cursor-pointer"
                >
                  <MdClose size={18} />
                </button>
              </div>
            ))}
          </div>
        </section>
      )}

      {/* Search & Tracklist */}
      {snapshot.count > 0 ? (
        <div className="space-y-4">
          <div className="relative max-w-md">
            <MdSearch
              size={18}
              className="absolute left-3.5 top-1/2 -translate-y-1/2 text-ink-muted"
            />
            <input
              type="text"
              placeholder="Filter downloaded songs..."
              value={filterQuery}
              onChange={(e) => setFilterQuery(e.target.value)}
              className="w-full rb-card rounded-full pl-10 pr-4 py-2 text-sm text-ink placeholder-ink-subtle focus:outline-none focus:border-primary/50"
            />
          </div>

          <div className="rb-card rounded-2xl divide-y divide-line overflow-hidden content-auto">
            {filteredDownloads.map((track, idx) => {
              const handlePlayTrack = () => {
                setQueue(filteredDownloads);
                playSong(track, {}, idx);
              };
              return (
              <div
                key={track.id}
                {...getInteractiveProps(handlePlayTrack, `Play downloaded track ${cleanTitle(track.title)}`)}
                onClick={handlePlayTrack}
                className="flex items-center gap-3 px-3 md:px-5 py-3 hover:bg-tint transition-colors cursor-pointer group"
              >
                <div className="relative w-12 h-12 rounded-xl overflow-hidden bg-tint flex-shrink-0">
                  <SafeImage
                    src={track.image}
                    alt={cleanTitle(track.title)}
                    iconSize={18}
                    className="w-full h-full object-cover"
                    loading="lazy"
                  />
                </div>

                <div className="flex-1 min-w-0">
                  <p className="text-sm font-semibold text-ink truncate group-hover:text-primary transition-colors">
                    {cleanTitle(track.title)}
                  </p>
                  <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5 text-xs text-ink-muted mt-0.5">
                    <span className="truncate">{track.artist}</span>
                    <span className="text-ink-subtle">•</span>
                    <span className="px-1.5 py-0.5 rounded bg-tint text-[10px] font-mono text-ink-muted">
                      {track.quality || "320kbps"}
                    </span>
                    <span className="text-[11px] text-ink-subtle tabular-nums">
                      {offlineDownloads.formatBytes(track.sizeBytes)}
                    </span>
                  </div>
                </div>

                <div className="flex items-center gap-1 flex-shrink-0">
                  <button
                    type="button"
                    onClick={(e) => handleSaveToDevice(e, track)}
                    aria-label={`Save ${cleanTitle(track.title)} file to device`}
                    title="Save file to device (.m4a)"
                    className="p-2 rounded-full text-ink-muted hover:text-primary hover:bg-primary/10 transition-colors cursor-pointer"
                  >
                    <MdSaveAlt size={19} />
                  </button>
                  <button
                    type="button"
                    onClick={(e) => handleRemoveTrack(e, track)}
                    aria-label={`Delete ${cleanTitle(track.title)} from downloads`}
                    className="p-2 rounded-full text-ink-muted hover:text-red-500 hover:bg-red-500/10 transition-colors cursor-pointer"
                  >
                    <MdDeleteOutline size={19} />
                  </button>
                  <button
                    type="button"
                    onClick={(e) => {
                      e.stopPropagation();
                      setMenuState({
                        open: true,
                        song: track,
                        rect: e.currentTarget.getBoundingClientRect(),
                      });
                    }}
                    aria-label={`More options for ${cleanTitle(track.title)}`}
                    className="p-2 rounded-full text-ink-muted hover:text-ink hover:bg-tint-hover transition-colors cursor-pointer"
                  >
                    <MdMoreVert size={19} />
                  </button>
                </div>
              </div>
              );
            })}

            {filteredDownloads.length === 0 && (
              <div className="text-center py-10 text-ink-muted text-sm">
                No downloaded tracks match &ldquo;{filterQuery}&rdquo;.
              </div>
            )}
          </div>
        </div>
      ) : (
        snapshot.active.length === 0 && (
          <div className="flex flex-col items-center justify-center py-16 px-4 text-center rb-card rounded-3xl space-y-4">
            <div className="p-4 rounded-full bg-primary/10 text-primary">
              <MdDownloadForOffline size={40} />
            </div>
            <div className="space-y-1 max-w-sm">
              <h2 className="text-lg font-bold text-ink">No offline downloads yet</h2>
              <p className="text-xs md:text-sm text-ink-muted">
                Tap the download button in the player or choose &ldquo;Download Offline&rdquo; from any song&apos;s menu to listen without internet.
              </p>
            </div>
            <button
              onClick={() => navigate("/explore")}
              className="px-6 py-2.5 rounded-full bg-primary text-on-primary font-bold text-sm hover:opacity-90 transition-opacity cursor-pointer"
            >
              Discover Music
            </button>
          </div>
        )
      )}

      <SongContextMenu
        songData={menuState.song}
        isOpen={menuState.open}
        anchorRect={menuState.rect}
        onClose={() => setMenuState({ open: false, song: null, rect: null })}
      />
    </div>
  );
};

export default Downloads;
