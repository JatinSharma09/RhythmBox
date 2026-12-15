import React, { useMemo, useSyncExternalStore } from "react";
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

  const style = {
    transform: CSS.Transform.toString(transform),
    transition,
    opacity: isDragging ? 0.55 : 1,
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

  return (
    <aside className="hidden md:flex flex-col ml-auto mb-3 w-88 max-h-[58vh] rounded-3xl rb-dock overflow-hidden pointer-events-auto">
      <div className="flex items-center justify-between px-4 py-3 border-b border-line">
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
              className="min-w-[24px] min-h-[24px] p-1.5 rounded-lg text-ink-muted hover:text-red-500 hover:bg-tint transition-colors cursor-pointer"
            >
              <MdDeleteSweep size={17} />
            </button>
          )}
          <button
            type="button"
            onClick={onClose}
            aria-label="Close queue drawer"
            className="min-w-[24px] min-h-[24px] p-1.5 rounded-lg text-ink-muted hover:text-ink hover:bg-tint transition-colors cursor-pointer"
          >
            <MdClose size={17} />
          </button>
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
    </aside>
  );
};

export default PlayerQueueDrawer;
