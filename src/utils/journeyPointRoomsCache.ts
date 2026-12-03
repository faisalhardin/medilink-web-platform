import type { JourneyPointRooms } from '@models/servicePoint';

const cache = new Map<string, JourneyPointRooms>();
const roomListListeners = new Set<() => void>();

export function getCachedJourneyPointRooms(
  pointShortId: string
): JourneyPointRooms | undefined {
  return cache.get(pointShortId);
}

export function setCachedJourneyPointRooms(
  pointShortId: string,
  value: JourneyPointRooms
): void {
  cache.set(pointShortId, value);
}

export function invalidateJourneyPointRoomsCache(pointShortId?: string): void {
  if (pointShortId !== undefined) {
    cache.delete(pointShortId);
    return;
  }
  cache.clear();
}

/** After any room↔column link save: drop picker cache and wake room-list subscribers. */
export function notifyRoomLinksChanged(pointShortId?: string): void {
  invalidateJourneyPointRoomsCache(pointShortId);
  roomListListeners.forEach((cb) => cb());
}

export function subscribeRoomLinksChanged(cb: () => void): () => void {
  roomListListeners.add(cb);
  return () => {
    roomListListeners.delete(cb);
  };
}
