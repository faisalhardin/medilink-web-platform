import type { JourneyPointRoomItem } from '@utils/visitRoomMove';

export type CreateRoomDecision =
  | { kind: 'none' }
  | { kind: 'auto'; id: number }
  | { kind: 'pick'; rooms: JourneyPointRoomItem[] };

/** FE-6 0 / 1 / >1 rule for visit create. Column list never includes orphans. */
export function decideCreateRoom(
  items: JourneyPointRoomItem[]
): CreateRoomDecision {
  if (items.length === 0) return { kind: 'none' };
  if (items.length === 1) return { kind: 'auto', id: items[0].id };
  return { kind: 'pick', rooms: items };
}
