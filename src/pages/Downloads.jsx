import React, { useEffect, useState, useContext, useMemo } from "react";
import { useNavigate } from "react-router-dom";
import { PlayerContext } from "../context/PlayerContext";
import { useToast } from "../context/ToastContext";
import offlineDownloads from "../services/offlineDownloads";
import SongContextMenu from "../components/SongContextMenu";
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
    <div className="min-h-full bg-background pb-36 md:pb-28 px-4 md:px-8 py-6 max-w-6xl mx-auto space-y-6 select-none">
      {/* Header & Storage Banner */}
      <div className="bg-surface/40 backdrop-blur-xl border border-white/5 rounded-3xl p-5 md:p-7 space-y-5">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div>
            <div className="flex items-center gap-2.5">
              <MdOfflinePin size={26} className="text-primary" />
              <h1 className="text-2xl md:text-3xl font-display font-bold text-white tracking-tight">
                Offline Downloads
              </h1>
            </div>
            <p className="text-xs md:text-sm text-gray-400 mt-1">
              {snapshot.count} track{snapshot.count === 1 ? "" : "s"} saved locally •{" "}
              <strong className="text-white">
                {offlineDownloads.formatBytes(snapshot.totalBytes)}
              </strong>{" "}
              used
            </p>
          </div>

          <span
            className={`inline-flex items-center gap-2 self-start sm:self-auto px-3.5 py-1.5 rounded-full text-xs font-semibold border ${
              isOnline
                ? "bg-primary/10 border-primary/25 text-primary"
                : "bg-amber-500/15 border-amber-500/30 text-amber-300"
            }`}
          >
            <span
              className={`w-2 h-2 rounded-full ${
                isOnline ? "bg-primary animate-pulse" : "bg-amber-400"
              }`}
            />
            {isOnline ? "Online • Ready" : "Offline Mode Active"}
          </span>
        </div>

        {/* Action Bar */}
        {snapshot.count > 0 && (
          <div className="flex flex-wrap items-center justify-between gap-3 pt-2 border-t border-white/5">
            <div className="flex flex-wrap items-center gap-2.5">
              <button
                onClick={handlePlayAll}
                className="flex items-center gap-2 bg-primary hover:bg-green-400 text-black px-5 py-2.5 rounded-full text-sm font-bold shadow-lg shadow-primary/20 transition-all cursor-pointer"
              >
                <MdPlayArrow size={20} />
                Play Offline
              </button>
              <button
                onClick={handleShuffleAll}
                className="flex items-center gap-2 bg-white/10 hover:bg-white/20 text-white px-4 py-2.5 rounded-full text-sm font-semibold transition-colors cursor-pointer"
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
                  : "bg-white/5 hover:bg-red-500/15 text-gray-300 hover:text-red-400 border-white/10"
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
        <section className="bg-surface/40 backdrop-blur-xl border border-primary/20 rounded-2xl p-4 md:p-5 space-y-3">
          <h2 className="text-sm font-bold text-primary uppercase tracking-wider">
            Downloading ({snapshot.active.length})
          </h2>
          <div className="space-y-3">
            {snapshot.active.map(({ id, progress, song }) => (
              <div
                key={id}
                className="flex items-center gap-3 p-3 rounded-xl bg-white/[0.03] border border-white/5"
              >
                <img
                  src={song.image}
                  alt={cleanTitle(song.title)}
                  className="w-11 h-11 rounded-lg object-cover flex-shrink-0"
                />
                <div className="flex-1 min-w-0 space-y-1.5">
                  <div className="flex items-center justify-between gap-2">
                    <p className="text-sm font-semibold text-white truncate">
                      {cleanTitle(song.title)}
                    </p>
                    <span className="text-xs font-mono font-bold text-primary">
                      {progress}%
                    </span>
                  </div>
                  <div className="h-1.5 w-full bg-white/10 rounded-full overflow-hidden">
                    <div
                      className="h-full bg-primary transition-all duration-200 rounded-full"
                      style={{ width: `${progress}%` }}
                    />
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => offlineDownloads.cancelDownload(id)}
                  aria-label="Cancel download"
                  className="p-2 rounded-full text-gray-400 hover:text-white hover:bg-white/10 cursor-pointer"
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
              className="absolute left-3.5 top-1/2 -translate-y-1/2 text-gray-400"
            />
            <input
              type="text"
              placeholder="Filter downloaded songs..."
              value={filterQuery}
              onChange={(e) => setFilterQuery(e.target.value)}
              className="w-full bg-surface/60 border border-white/10 rounded-full pl-10 pr-4 py-2 text-sm text-white placeholder-gray-400 focus:outline-none focus:border-primary/50"
            />
          </div>

          <div className="bg-surface/40 backdrop-blur-xl border border-white/5 rounded-2xl divide-y divide-white/5 overflow-hidden">
            {filteredDownloads.map((track, idx) => (
              <div
                key={track.id}
                onClick={() => {
                  setQueue(filteredDownloads);
                  playSong(track, {}, idx);
                }}
                className="flex items-center gap-3 px-3 md:px-5 py-3 hover:bg-white/[0.05] transition-colors cursor-pointer group"
              >
                <div className="relative w-12 h-12 rounded-xl overflow-hidden bg-white/5 flex-shrink-0">
                  <img
                    src={track.image}
                    alt={cleanTitle(track.title)}
                    className="w-full h-full object-cover"
                    loading="lazy"
                  />
                </div>

                <div className="flex-1 min-w-0">
                  <p className="text-sm font-semibold text-white truncate group-hover:text-primary transition-colors">
                    {cleanTitle(track.title)}
                  </p>
                  <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5 text-xs text-gray-400 mt-0.5">
                    <span className="truncate">{track.artist}</span>
                    <span className="text-gray-600">•</span>
                    <span className="px-1.5 py-0.5 rounded bg-white/5 text-[10px] font-mono text-gray-300">
                      {track.quality || "320kbps"}
                    </span>
                    <span className="text-[11px] text-gray-500">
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
                    className="p-2 rounded-full text-gray-400 hover:text-primary hover:bg-primary/10 transition-colors cursor-pointer"
                  >
                    <MdSaveAlt size={19} />
                  </button>
                  <button
                    type="button"
                    onClick={(e) => handleRemoveTrack(e, track)}
                    aria-label={`Delete ${cleanTitle(track.title)} from downloads`}
                    className="p-2 rounded-full text-gray-400 hover:text-red-400 hover:bg-red-500/10 transition-colors cursor-pointer"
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
                    className="p-2 rounded-full text-gray-400 hover:text-white hover:bg-white/10 transition-colors cursor-pointer"
                  >
                    <MdMoreVert size={19} />
                  </button>
                </div>
              </div>
            ))}

            {filteredDownloads.length === 0 && (
              <div className="text-center py-10 text-gray-400 text-sm">
                No downloaded tracks match &ldquo;{filterQuery}&rdquo;.
              </div>
            )}
          </div>
        </div>
      ) : (
        snapshot.active.length === 0 && (
          <div className="flex flex-col items-center justify-center py-16 px-4 text-center bg-surface/30 border border-white/5 rounded-3xl space-y-4">
            <div className="p-4 rounded-full bg-primary/10 text-primary">
              <MdDownloadForOffline size={40} />
            </div>
            <div className="space-y-1 max-w-sm">
              <h2 className="text-lg font-bold text-white">No offline downloads yet</h2>
              <p className="text-xs md:text-sm text-gray-400">
                Tap the download button in the player or choose &ldquo;Download Offline&rdquo; from any song&apos;s menu to listen without internet.
              </p>
            </div>
            <button
              onClick={() => navigate("/explore")}
              className="px-6 py-2.5 rounded-full bg-primary text-black font-bold text-sm hover:bg-green-400 transition-colors cursor-pointer"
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
