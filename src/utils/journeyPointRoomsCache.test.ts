import { afterEach, describe, expect, it, vi } from 'vitest';
import {
  getCachedJourneyPointRooms,
  invalidateJourneyPointRoomsCache,
  notifyRoomLinksChanged,
  setCachedJourneyPointRooms,
  subscribeRoomLinksChanged,
} from './journeyPointRoomsCache';

afterEach(() => {
  invalidateJourneyPointRoomsCache();
});

describe('journeyPointRoomsCache', () => {
  it('stores and invalidates by short id', () => {
    setCachedJourneyPointRooms('abc', {
      picker_required: false,
      items: [{ id: 1, name: 'Poli', is_clinical: false }],
    });
    expect(getCachedJourneyPointRooms('abc')?.items).toHaveLength(1);
    invalidateJourneyPointRoomsCache('abc');
    expect(getCachedJourneyPointRooms('abc')).toBeUndefined();
  });

  it('notifyRoomLinksChanged clears cache and notifies subscribers', () => {
    setCachedJourneyPointRooms('x', { picker_required: false, items: [] });
    const cb = vi.fn();
    const unsub = subscribeRoomLinksChanged(cb);
    notifyRoomLinksChanged('x');
    expect(getCachedJourneyPointRooms('x')).toBeUndefined();
    expect(cb).toHaveBeenCalledTimes(1);
    unsub();
    notifyRoomLinksChanged();
    expect(cb).toHaveBeenCalledTimes(1);
  });
});
