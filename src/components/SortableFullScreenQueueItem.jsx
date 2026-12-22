import React from 'react';
import { useSortable } from '@dnd-kit/sortable';
import { CSS } from '@dnd-kit/utilities';
import { MdDragHandle, MdClose } from 'react-icons/md';
import SafeImage from './SafeImage';
import { getInteractiveProps } from '../utils/a11y';

const SortableFullScreenQueueItem = ({
  sortableId,
  song,
  index,
  isCurrent,
  playSong,
  cleanTitle,
  onRemove,
}) => {
  const itemId = sortableId ?? `${song.id}-${index}`;
  const {
    attributes,
    listeners,
    setNodeRef,
    transform,
    transition,
    isDragging,
  } = useSortable({ id: itemId });

  const combinedTransform = CSS.Transform.toString(transform);
  const style = {
    transform: isDragging
      ? `${combinedTransform ? `${combinedTransform} ` : ''}scale(1.02)`
      : combinedTransform,
    transition: transition || 'transform var(--dur-fast) var(--ease-spring)',
    opacity: isDragging ? 0.92 : 1,
    zIndex: isDragging ? 20 : 1,
  };

  const title = cleanTitle
    ? cleanTitle(song?.name || song?.title)
    : song?.name || song?.title;

  const handlePlay = () => {
    if (!isDragging) {
      playSong(
        {
          ...song,
          id: song.id,
          title: song.name || song?.title,
          artist: song.artists?.primary?.[0]?.name || song?.artist,
          album: song.album?.name || song?.album,
          image: song.image?.[2]?.url || song.image?.[0]?.url || song?.image,
          url: song.downloadUrl?.[4]?.url || song?.url,
        },
        {},
        index
      );
    }
  };

  return (
    <div
      ref={setNodeRef}
      style={style}
      className={`flex items-center gap-3 rounded-xl p-2.5 transition-colors ${
        isDragging
          ? 'bg-white/15 shadow-2xl rb-will-change'
          : isCurrent
          ? 'bg-primary/20 border-l-4 border-primary'
          : 'bg-white/5 hover:bg-white/10'
      }`}
    >
      {/* Drag Handle */}
      <button
        type="button"
        {...attributes}
        {...listeners}
        className="min-w-[24px] min-h-[24px] p-1 text-gray-400 hover:text-white cursor-grab active:cursor-grabbing touch-none flex-shrink-0"
        aria-label={`Drag to reorder ${title}`}
      >
        <MdDragHandle size={20} />
      </button>

      {/* Song Info - Clickable */}
      <div
        {...getInteractiveProps(handlePlay, `Play ${title}`)}
        onClick={handlePlay}
        className="flex items-center gap-3 flex-1 min-w-0 cursor-pointer"
      >
        <div className="h-11 w-11 rounded-lg overflow-hidden bg-white/5 flex-shrink-0">
          <SafeImage
            src={song.image?.[1]?.url || song.image?.[0]?.url || song?.image}
            alt={`${title} art`}
            width="44"
            height="44"
            iconSize={18}
            decoding="async"
            className="w-full h-full object-cover"
          />
        </div>
        <div className="flex-1 min-w-0">
          <p className="text-white font-medium truncate text-sm">{title}</p>
          <p className="text-gray-400 text-xs truncate">
            {song.artists?.primary?.[0]?.name || song?.artist || 'Unknown Artist'}
          </p>
        </div>
      </div>

      {/* Remove from Queue */}
      {onRemove && (
        <button
          type="button"
          onClick={(e) => {
            e.stopPropagation();
            onRemove(index);
          }}
          className="min-w-[24px] min-h-[24px] p-1.5 rounded-full text-gray-400 hover:text-white hover:bg-white/10 transition-colors cursor-pointer flex-shrink-0"
          aria-label={`Remove ${title} from queue`}
        >
          <MdClose size={18} />
        </button>
      )}
    </div>
  );
};

export default React.memo(SortableFullScreenQueueItem);
