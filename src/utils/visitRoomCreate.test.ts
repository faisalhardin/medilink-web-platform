import { describe, expect, it } from 'vitest';
import { decideCreateRoom } from './visitRoomCreate';

const room = (id: number, name = `Room ${id}`) => ({
  id,
  name,
  is_clinical: true,
});

describe('decideCreateRoom', () => {
  it('0 rooms → none (null service_point_id)', () => {
    expect(decideCreateRoom([])).toEqual({ kind: 'none' });
  });

  it('1 room → auto-fill that id', () => {
    expect(decideCreateRoom([room(7)])).toEqual({ kind: 'auto', id: 7 });
  });

  it('>1 rooms → required picker with the same list', () => {
    const items = [room(1), room(2)];
    expect(decideCreateRoom(items)).toEqual({ kind: 'pick', rooms: items });
  });
});
