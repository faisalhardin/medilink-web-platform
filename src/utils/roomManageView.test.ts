import { describe, expect, it } from 'vitest';
import {
  buildRenameBody,
  classifyManageHttpError,
  isDuplicateRoomName,
  parseRoomQuery,
  reduceRoomManageView,
  type RoomManageView,
} from './roomManageView';
import type { ServicePoint } from '@models/servicePoint';

const room = (id: number, overrides: Partial<ServicePoint> = {}): ServicePoint => ({
  id,
  name: `Room ${id}`,
  board_id: 1,
  is_clinical: false,
  archived: false,
  journey_point_ids: [],
  location: null,
  ...overrides,
});

describe('buildRenameBody', () => {
  it('keeps is_clinical: true when renaming a clinical room', () => {
    expect(buildRenameBody(room(1, { is_clinical: true }), '  Poli Gigi ')).toEqual({
      name: 'Poli Gigi',
      is_clinical: true,
    });
  });

  it('keeps is_clinical: false when renaming a non-clinical room', () => {
    expect(buildRenameBody(room(1), 'Lab')).toEqual({ name: 'Lab', is_clinical: false });
  });
});

describe('isDuplicateRoomName', () => {
  const rooms = [
    room(1, { name: 'Poli Umum' }),
    room(2, { name: 'Dental' }),
    room(3, { name: 'Old Room', archived: true }),
  ];

  it('matches ignoring case', () => {
    expect(isDuplicateRoomName('poli umum', rooms)).toBe(true);
    expect(isDuplicateRoomName('POLI UMUM', rooms)).toBe(true);
  });

  it('matches ignoring surrounding whitespace', () => {
    expect(isDuplicateRoomName('  Dental  ', rooms)).toBe(true);
  });

  it('does not match an archived room name (archived names are reusable)', () => {
    expect(isDuplicateRoomName('Old Room', rooms)).toBe(false);
  });

  it('does not treat a room\'s own name as a duplicate', () => {
    expect(isDuplicateRoomName('Poli Umum', rooms, 1)).toBe(false);
    // but still catches a different active room
    expect(isDuplicateRoomName('Dental', rooms, 1)).toBe(true);
  });

  it('treats empty/whitespace as not-a-duplicate', () => {
    expect(isDuplicateRoomName('', rooms)).toBe(false);
    expect(isDuplicateRoomName('   ', rooms)).toBe(false);
  });
});

describe('classifyManageHttpError', () => {
  it('maps 403 to access_lost', () => {
    expect(classifyManageHttpError({ response: { status: 403 } })).toBe('access_lost');
  });

  it('maps 404 to room_not_found', () => {
    expect(classifyManageHttpError({ response: { status: 404 } })).toBe('room_not_found');
  });

  it('maps other statuses to other', () => {
    expect(classifyManageHttpError({ response: { status: 500 } })).toBe('other');
    expect(classifyManageHttpError(null)).toBe('other');
  });
});

describe('parseRoomQuery', () => {
  it('accepts positive integers only', () => {
    expect(parseRoomQuery('12')).toBe(12);
    expect(parseRoomQuery(null)).toBeNull();
    expect(parseRoomQuery('')).toBeNull();
    expect(parseRoomQuery('0')).toBeNull();
    expect(parseRoomQuery('1.5')).toBeNull();
  });
});

describe('reduceRoomManageView', () => {
  it('replaces body with access_lost on 403', () => {
    const ready: RoomManageView = { status: 'ready', rooms: [room(1)] };
    expect(
      reduceRoomManageView(ready, { type: 'http_error', kind: 'access_lost' })
    ).toEqual({ status: 'access_lost' });
  });

  it('sets roomNotFound and keeps rooms on 404, then preserves notice across refetch', () => {
    const ready: RoomManageView = { status: 'ready', rooms: [room(1)] };
    const after404 = reduceRoomManageView(ready, {
      type: 'http_error',
      kind: 'room_not_found',
      rooms: [room(1)],
    });
    expect(after404).toEqual({
      status: 'ready',
      rooms: [room(1)],
      roomNotFound: true,
    });

    const softStart = reduceRoomManageView(after404, { type: 'fetch_start' });
    expect(softStart).toEqual(after404);

    const afterRefetch = reduceRoomManageView(softStart, {
      type: 'fetch_ok',
      rooms: [room(1), room(2)],
    });
    expect(afterRefetch).toEqual({
      status: 'ready',
      rooms: [room(1), room(2)],
      roomNotFound: true,
    });
  });
});
