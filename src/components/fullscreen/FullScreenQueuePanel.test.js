import { describe, it, expect } from 'vitest';
import { buildQueueItemIds, filterQueueEntries } from './queueUtils';

describe('FullScreenQueuePanel helpers', () => {
  const sampleQueue = [
    { id: 's1', title: 'Track 1' },
    { id: 's2', title: 'Track 2' },
    { id: 's1', title: 'Track 1 (duplicate)' },
    { id: 's3', title: 'Track 3' },
  ];

  it('generates collision-free sortable IDs for duplicate tracks in the queue', () => {
    const ids = buildQueueItemIds(sampleQueue);
    expect(ids).toEqual(['s1-0', 's2-1', 's1-2', 's3-3']);
    expect(new Set(ids).size).toBe(sampleQueue.length);
  });

  it('filters queue entries by all, familiar, favorites, and discover while keeping original indices', () => {
    const favorites = [{ id: 's2' }];
    const history = [{ id: 's1' }];

    expect(filterQueueEntries(sampleQueue, 'all', favorites, history)).toHaveLength(4);

    const favEntries = filterQueueEntries(sampleQueue, 'favorites', favorites, history);
    expect(favEntries.map((e) => e.sortableId)).toEqual(['s2-1']);
    expect(favEntries[0].originalIndex).toBe(1);

    const familiarEntries = filterQueueEntries(sampleQueue, 'familiar', favorites, history);
    expect(familiarEntries.map((e) => e.sortableId)).toEqual(['s1-0', 's2-1', 's1-2']);

    const discoverEntries = filterQueueEntries(sampleQueue, 'discover', favorites, history);
    expect(discoverEntries.map((e) => e.sortableId)).toEqual(['s3-3']);
    expect(discoverEntries[0].originalIndex).toBe(3);
  });
});
