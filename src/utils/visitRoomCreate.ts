import type { JourneyPointRooms } from '@models/servicePoint';
import { getJourneyPointRooms } from '@requests/servicePoint';
import {
  getApiErrorStatus,
  parseServicePointError,
} from '@utils/apiErrors';
import type { JourneyPointRoomItem } from '@utils/visitRoomMove';

export type FreshRoomsResult =
  | { kind: 'rooms'; rooms: JourneyPointRoomItem[] }
  | { kind: 'empty' }
  | { kind: 'failed' };

/** Fresh column rooms after room_required / room_not_in_column. */
export async function fetchFreshCreateRooms(
  journeyPointId: string
): Promise<FreshRoomsResult> {
  let refreshed: JourneyPointRooms;
  try {
    refreshed = await getJourneyPointRooms(journeyPointId, { fresh: true });
  } catch {
    return { kind: 'failed' };
  }
  if (refreshed.items.length === 0) return { kind: 'empty' };
  return { kind: 'rooms', rooms: refreshed.items };
}

export type CreateVisitRoomError =
  | { kind: 'room_required' }
  | { kind: 'room_not_in_column' }
  | { kind: 'not_found' }
  | { kind: 'other' };

export function classifyCreateVisitRoomError(
  error: unknown
): CreateVisitRoomError {
  if (getApiErrorStatus(error) === 404) return { kind: 'not_found' };
  const parsed = parseServicePointError(error);
  if (parsed?.name === 'room_required') return { kind: 'room_required' };
  if (parsed?.name === 'room_not_in_column') {
    return { kind: 'room_not_in_column' };
  }
  return { kind: 'other' };
}
