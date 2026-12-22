import React, { useMemo, useState } from 'react';
import {
  DndContext,
  closestCenter,
  KeyboardSensor,
  PointerSensor,
  TouchSensor,
  useSensor,
  useSensors,
} from '@dnd-kit/core';
import {
  arrayMove,
  SortableContext,
  sortableKeyboardCoordinates,
  verticalListSortingStrategy,
} from '@dnd-kit/sortable';
import { MdDeleteSweep, MdBookmarkBorder } from 'react-icons/md';
import SortableFullScreenQueueItem from '../SortableFullScreenQueueItem';
import { buildQueueItemIds, filterQueueEntries } from './queueUtils';

const FILTER_OPTIONS = [
  { id: 'all', label: 'All' },
  { id: 'familiar', label: 'Familiar' },
  { id: 'favorites', label: 'Favorites' },
  { id: 'discover', label: 'Discover' },
];

const FullScreenQueuePanel = ({
  queue,
  currentSong,
  currentSongIndex,
  favorites,
  history,
  playSong,
  cleanTitle,
  onRemove,
  onReorder,
  onClear,
  onSave,
  showHeader = false,
  className = '',
}) => {
  const [queueFilter, setQueueFilter] = useState('all');

  const sensors = useSensors(
    useSensor(PointerSensor, { activationConstraint: { distance: 8 } }),
    useSensor(TouchSensor, { activationConstraint: { delay: 200, tolerance: 5 } }),
    useSensor(KeyboardSensor, { coordinateGetter: sortableKeyboardCoordinates })
  );

  const itemIds = useMemo(() => buildQueueItemIds(queue), [queue]);
  const entries = useMemo(
    () => filterQueueEntries(queue, queueFilter, favorites, history),
    [queue, queueFilter, favorites, history]
  );

  const handleDragEnd = (event) => {
    const { active, over } = event;
    if (!over || active.id === over.id || !onReorder) return;
    const oldIndex = itemIds.indexOf(active.id);
    const newIndex = itemIds.indexOf(over.id);
    if (oldIndex !== -1 && newIndex !== -1) {
      onReorder(arrayMove(queue, oldIndex, newIndex));
    }
  };

  return (
    <div className={`flex-1 overflow-y-auto custom-scrollbar ${className}`}>
      {showHeader && (
        <div className="pb-3 border-b border-white/10 space-y-3">
          <div className="flex items-center justify-between gap-2">
            <div>
              <p className="text-[11px] uppercase tracking-wider text-white/55 font-semibold">
                Playing from
              </p>
              <p className="text-sm font-bold text-white">
                Queue ({entries.length}
                {queueFilter !== 'all' ? ` of ${queue.length}` : ''} songs)
              </p>
            </div>
            <div className="flex items-center gap-2">
              {queue.length > 0 && onClear && (
                <button
                  type="button"
                  onClick={onClear}
                  className="min-h-[30px] flex items-center gap-1 px-3 py-1.5 rounded-full bg-white/10 hover:bg-red-500/20 text-gray-200 hover:text-red-300 text-xs font-semibold transition-colors cursor-pointer"
                >
                  <MdDeleteSweep size={15} /> Clear
                </button>
              )}
              {queue.length > 0 && onSave && (
                <button
                  type="button"
                  onClick={onSave}
                  className="min-h-[30px] flex items-center gap-1 px-3 py-1.5 rounded-full bg-white/10 hover:bg-white/15 text-white text-xs font-semibold cursor-pointer"
                >
                  <MdBookmarkBorder size={16} /> Save
                </button>
              )}
            </div>
          </div>

          <div className="flex items-center gap-1.5 overflow-x-auto pb-1 no-scrollbar">
            {FILTER_OPTIONS.map((opt) => (
              <button
                key={opt.id}
                type="button"
                aria-pressed={queueFilter === opt.id}
                onClick={() => setQueueFilter(opt.id)}
                className={`min-h-[28px] px-3 py-1 rounded-full text-xs font-semibold whitespace-nowrap transition-colors cursor-pointer ${
                  queueFilter === opt.id
                    ? 'bg-white text-black'
                    : 'bg-white/10 text-gray-300 hover:bg-white/15'
                }`}
              >
                {opt.label}
              </button>
            ))}
          </div>
        </div>
      )}

      {entries.length === 0 ? (
        <div className="text-center py-12 text-white/55 text-sm">
          {queue.length === 0
            ? 'Queue is empty'
            : `No ${queueFilter} tracks in your queue yet`}
        </div>
      ) : (
        <DndContext
          sensors={sensors}
          collisionDetection={closestCenter}
          onDragEnd={handleDragEnd}
        >
          <SortableContext
            items={entries.map((e) => e.sortableId)}
            strategy={verticalListSortingStrategy}
          >
            <div className="space-y-2 pt-3 pb-24">
              {entries.map(({ song, originalIndex, sortableId }) => {
                const isCurrent =
                  currentSong?.id === song.id && currentSongIndex === originalIndex;
                return (
                  <SortableFullScreenQueueItem
                    key={sortableId}
                    sortableId={sortableId}
                    song={song}
                    index={originalIndex}
                    isCurrent={isCurrent}
                    playSong={playSong}
                    cleanTitle={cleanTitle}
                    onRemove={onRemove}
                  />
                );
              })}
            </div>
          </SortableContext>
        </DndContext>
      )}
    </div>
  );
};

export default React.memo(FullScreenQueuePanel);
