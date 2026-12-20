import React, { useMemo, useRef, useEffect, useSyncExternalStore } from "react";
import { AnimatePresence, m } from "framer-motion";
import {
  DndContext,
  closestCenter,
  KeyboardSensor,
  PointerSensor,
  useSensor,
  useSensors,
} from "@dnd-kit/core";
import {
  arrayMove,
  SortableContext,
  sortableKeyboardCoordinates,
  verticalListSortingStrategy,
  useSortable,
} from "@dnd-kit/sortable";
import { CSS } from "@dnd-kit/utilities";
import {
  MdQueueMusic,
  MdDeleteSweep,
  MdClose,
  MdDragHandle,
  MdOfflinePin,
} from "react-icons/md";
import offlineDownloads from "../services/offlineDownloads";
import SafeImage from "./SafeImage";
import LivingEqualizer from "./LivingEqualizer";
import { getInteractiveProps } from "../utils/a11y";
import { rubberBand, EASE_OUT_BEZIER, EASE_DRAWER_BEZIER, EASE_EXIT_BEZIER } from "../utils/motion";

const SortableQueueRow = ({
  item,
  idx,
  active,
  isPlaying,
  isDownloaded,
  cleanTitle,
  onPlay,
  onRemove,
}) => {
  const {
    attributes,
    listeners,
    setNodeRef,
    transform,
    transition,
    isDragging,
  } = useSortable({ id: `${item.id}-${idx}` });

  const combinedTransform = CSS.Transform.toString(transform);
  const style = {
    transform: isDragging
      ? `${combinedTransform ? `${combinedTransform} ` : ""}scale(1.02)`
      : combinedTransform,
    transition: transition || "transform var(--dur-fast) var(--ease-spring)",
    opacity: isDragging ? 0.92 : 1,
    zIndex: isDragging ? 20 : 1,
  };

  const title = cleanTitle(item.title);
  const activatePlay = () => {
    if (!isDragging) onPlay(item, {}, idx);
  };

  return (
    <div
      ref={setNodeRef}
      style={style}
      {...getInteractiveProps(activatePlay, `Play ${title}`)}
      onClick={activatePlay}
      className={`flex items-center gap-2 p-2 rounded-2xl cursor-pointer transition-colors group ${
        active ? "bg-primary/15 text-primary" : "hover:bg-tint text-ink"
      }`}
    >
      <button
        type="button"
        {...attributes}
        {...listeners}
        onClick={(e) => e.stopPropagation()}
        aria-label={`Drag to reorder ${title}`}
        className="min-w-[24px] min-h-[24px] p-1 flex items-center justify-center rounded text-ink-subtle hover:text-ink cursor-grab active:cursor-grabbing touch-none flex-shrink-0"
      >
        <MdDragHandle size={16} />
      </button>

      <div className="relative w-10 h-10 rounded-xl overflow-hidden bg-tint flex-shrink-0">
        <SafeImage
          src={item.image}
          alt={title}
          width="40"
          height="40"
          iconSize={16}
          loading="lazy"
          className="w-full h-full object-cover"
        />
        {active && (
          <div className="absolute inset-0 bg-black/50 flex items-center justify-center text-primary">
            <LivingEqualizer isPlaying={isPlaying} />
          </div>
        )}
      </div>

      <div className="flex-1 min-w-0">
        <p className="text-xs font-semibold truncate">{title}</p>
        <p className="text-[11px] text-ink-muted truncate">{item.artist}</p>
      </div>

      {isDownloaded && (
        <MdOfflinePin
          size={14}
          className="text-primary flex-shrink-0"
          title="Downloaded for offline playback"
          aria-label="Downloaded for offline playback"
        />
      )}

      <button
        type="button"
        onClick={(e) => {
          e.stopPropagation();
          onRemove(idx);
        }}
        aria-label={`Remove ${title} from queue`}
        className="min-w-[24px] min-h-[24px] opacity-0 group-hover:opacity-100 focus:opacity-100 p-1 rounded-lg text-ink-muted hover:text-red-500 transition-opacity cursor-pointer flex items-center justify-center"
      >
        <MdClose size={15} />
      </button>
    </div>
  );
};

const PlayerQueueDrawer = ({
  isOpen = true,
  queue,
  currentSongIndex,
  isPlaying,
  cleanTitle,
  playSong,
  removeFromQueue,
  reorderQueue,
  clearQueue,
  onClose,
}) => {
  const downloadedIds = useSyncExternalStore(
    offlineDownloads.subscribeDownloadedIds,
    offlineDownloads.getDownloadedIdsSnapshot
  );

  const sheetRef = useRef(null);
  const swipeRef = useRef(null);

  useEffect(() => {
    if (!isOpen) return undefined;
    const onKey = (e) => {
      if (e.key === "Escape") onClose?.();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [isOpen, onClose]);

  const handleSheetTouchStart = (e) => {
    if (e.touches.length !== 1) return;
    swipeRef.current = { y: e.touches[0].clientY, t: performance.now() };
  };

  const handleSheetTouchMove = (e) => {
    if (!swipeRef.current || e.touches.length !== 1 || !sheetRef.current) return;
    const dy = e.touches[0].clientY - swipeRef.current.y;
    const offset = dy >= 0 ? dy : rubberBand(dy * 0.25, 24);
    sheetRef.current.style.transition = "none";
    sheetRef.current.style.transform = `translate3d(0, ${offset}px, 0)`;
  };

  const handleSheetTouchEnd = (e) => {
    if (!swipeRef.current || e.changedTouches.length !== 1) return;
    const dy = e.changedTouches[0].clientY - swipeRef.current.y;
    const elapsed = Math.max(1, performance.now() - swipeRef.current.t);
    const vy = dy / elapsed;
    swipeRef.current = null;
    if (sheetRef.current) {
      sheetRef.current.style.transition = "transform var(--dur-base) var(--ease-drawer)";
      sheetRef.current.style.transform = "translate3d(0, 0, 0)";
    }
    if (dy > 90 || (vy > 0.15 && dy > 36)) {
      onClose?.();
    }
  };

  const sensors = useSensors(
    useSensor(PointerSensor, { activationConstraint: { distance: 6 } }),
    useSensor(KeyboardSensor, { coordinateGetter: sortableKeyboardCoordinates })
  );

  const itemIds = useMemo(
    () => (queue || []).map((item, idx) => `${item.id}-${idx}`),
    [queue]
  );

  const handleDragEnd = (event) => {
    const { active, over } = event;
    if (over && active.id !== over.id && reorderQueue) {
      const oldIndex = itemIds.indexOf(active.id);
      const newIndex = itemIds.indexOf(over.id);
      if (oldIndex !== -1 && newIndex !== -1) {
        reorderQueue(arrayMove(queue, oldIndex, newIndex));
      }
    }
  };

  const innerContent = (
    <>
      <div
        onTouchStart={handleSheetTouchStart}
        onTouchMove={handleSheetTouchMove}
        onTouchEnd={handleSheetTouchEnd}
        className="flex flex-col border-b border-line touch-none md:touch-auto"
      >
        <div className="w-10 h-1 rounded-full bg-ink-subtle/40 mx-auto mt-2.5 mb-1 md:hidden" />
        <div className="flex items-center justify-between px-4 py-3">
          <div className="flex items-center gap-2">
            <MdQueueMusic size={18} className="text-primary" />
            <span className="text-sm font-bold text-ink">
              Up Next ({queue.length})
            </span>
          </div>
          <div className="flex items-center gap-1">
            {queue.length > 0 && (
              <button
                type="button"
                onClick={clearQueue}
                title="Clear Queue"
                aria-label="Clear Queue"
                className="rb-pressable min-w-[24px] min-h-[24px] p-1.5 rounded-lg text-ink-muted hover:text-red-500 hover:bg-tint transition-colors cursor-pointer"
              >
                <MdDeleteSweep size={17} />
              </button>
            )}
            <button
              type="button"
              onClick={onClose}
              aria-label="Close queue drawer"
              className="rb-pressable min-w-[24px] min-h-[24px] p-1.5 rounded-lg text-ink-muted hover:text-ink hover:bg-tint transition-colors cursor-pointer"
            >
              <MdClose size={17} />
            </button>
          </div>
        </div>
      </div>

      <div className="flex-1 overflow-y-auto p-2 space-y-1">
        {queue.length === 0 ? (
          <div className="py-10 text-center text-xs text-ink-muted">
            Your queue is empty.
          </div>
        ) : (
          <DndContext
            sensors={sensors}
            collisionDetection={closestCenter}
            onDragEnd={handleDragEnd}
          >
            <SortableContext items={itemIds} strategy={verticalListSortingStrategy}>
              {queue.map((item, idx) => (
                <SortableQueueRow
                  key={`${item.id}-${idx}`}
                  item={item}
                  idx={idx}
                  active={idx === currentSongIndex}
                  isPlaying={isPlaying}
                  isDownloaded={downloadedIds.has(String(item.id))}
                  cleanTitle={cleanTitle}
                  onPlay={playSong}
                  onRemove={removeFromQueue}
                />
              ))}
            </SortableContext>
          </DndContext>
        )}
      </div>
    </>
  );

  return (
    <AnimatePresence>
      {isOpen && (
        <>
          {/* Desktop side-docked popover (GPU transform slide) */}
          <m.aside
            initial={{ opacity: 0, transform: "translate3d(24px, 0, 0) scale(0.98)" }}
            animate={{ opacity: 1, transform: "translate3d(0, 0, 0) scale(1)" }}
            exit={{
              opacity: 0,
              transform: "translate3d(20px, 0, 0) scale(0.98)",
              transition: { duration: 0.14, ease: EASE_EXIT_BEZIER },
            }}
            transition={{ duration: 0.24, ease: EASE_OUT_BEZIER }}
            className="hidden md:flex flex-col ml-auto mb-3 w-88 max-h-[58vh] rounded-3xl rb-dock overflow-hidden pointer-events-auto"
          >
            {innerContent}
          </m.aside>

          {/* Mobile slide-up bottom sheet with backdrop fade & swipe-down dismiss */}
          <m.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.16 }}
            onClick={onClose}
            className="md:hidden fixed inset-0 z-[75] bg-black/55 rb-modal-backdrop flex items-end pointer-events-auto"
          >
            <m.aside
              ref={sheetRef}
              initial={{ transform: "translate3d(0, 100%, 0)" }}
              animate={{ transform: "translate3d(0, 0, 0)" }}
              exit={{
                transform: "translate3d(0, 100%, 0)",
                transition: { duration: 0.2, ease: EASE_EXIT_BEZIER },
              }}
              transition={{ duration: 0.28, ease: EASE_DRAWER_BEZIER }}
              onClick={(e) => e.stopPropagation()}
              className="w-full max-h-[75dvh] rounded-t-3xl rb-dock flex flex-col overflow-hidden pb-[max(0.75rem,env(safe-area-inset-bottom))]"
            >
              {innerContent}
            </m.aside>
          </m.div>
        </>
      )}
    </AnimatePresence>
  );
};

export default PlayerQueueDrawer;
