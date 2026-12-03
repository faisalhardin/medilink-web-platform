import { describe, expect, it } from 'vitest';
import { decideRoomMove } from './roomMoveDecision';
import type { JourneyPointRooms } from '@models/servicePoint';

function rooms(items: JourneyPointRooms['items']): JourneyPointRooms {
  return { picker_required: items.length > 1, items };
}

describe('decideRoomMove', () => {
  it('returns cleared when column has zero rooms', () => {
    expect(decideRoomMove(rooms([]))).toEqual({ kind: 'cleared' });
  });

  it('returns auto with the sole room id when column has one room', () => {
    const items = [{ id: 42, name: 'Poli', is_clinical: true }];
    expect(decideRoomMove(rooms(items))).toEqual({
      kind: 'auto',
      servicePointId: 42,
    });
  });

  it('returns pick when column has multiple rooms', () => {
    const items = [
      { id: 1, name: 'A', is_clinical: false },
      { id: 2, name: 'B', is_clinical: true },
    ];
    expect(decideRoomMove(rooms(items))).toEqual({ kind: 'pick', rooms: items });
  });
});