export function buildQueueItemIds(queue) {
  return (queue || []).map((item, idx) => `${item?.id ?? 'track'}-${idx}`);
}

export function filterQueueEntries(queue, filter = 'all', favorites = [], history = []) {
  const safeQueue = Array.isArray(queue) ? queue : [];
  const favIds = new Set((favorites || []).map((item) => String(item.id)));
  const historyIds = new Set((history || []).map((item) => String(item.id)));

  return safeQueue
    .map((song, originalIndex) => ({
      song,
      originalIndex,
      sortableId: `${song?.id ?? 'track'}-${originalIndex}`,
    }))
    .filter(({ song }) => {
      const id = String(song?.id ?? '');
      if (filter === 'favorites') return favIds.has(id);
      if (filter === 'familiar') return favIds.has(id) || historyIds.has(id);
      if (filter === 'discover') return !favIds.has(id) && !historyIds.has(id);
      return true;
    });
}
