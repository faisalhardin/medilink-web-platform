import type { JourneyPointRooms } from '@models/servicePoint';

export type RoomMoveDecision =
  | { kind: 'cleared' }
  | { kind: 'auto'; servicePointId: number }
  | { kind: 'pick'; rooms: JourneyPointRooms['items'] };

/** Column room list length → how the visit move should set service_point_id. */
export function decideRoomMove(rooms: JourneyPointRooms): RoomMoveDecision {
  const count = rooms.items.length;
  if (count === 0) return { kind: 'cleared' };
  if (count === 1) return { kind: 'auto', servicePointId: rooms.items[0].id };
  return { kind: 'pick', rooms: rooms.items };
}