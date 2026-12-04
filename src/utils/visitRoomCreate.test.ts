import { beforeEach, describe, expect, it, vi } from 'vitest';
import {
  classifyCreateVisitRoomError,
  fetchFreshCreateRooms,
} from './visitRoomCreate';

const getJourneyPointRooms = vi.fn();

vi.mock('@requests/servicePoint', () => ({
  getJourneyPointRooms: (...args: unknown[]) => getJourneyPointRooms(...args),
}));

function rooms(items: { id: number; name: string; is_clinical: boolean }[]) {
  return { picker_required: items.length > 1, items };
}

function err(name: string, status = 400, url = '/v1/visit') {
  return {
    config: { url, method: 'post' },
    response: {
      status,
      data: {
        error_messages: [{ error_name: name, error_description: 'x' }],
      },
    },
  };
}

describe('classifyCreateVisitRoomError', () => {
  it('detects room_required and room_not_in_column', () => {
    expect(classifyCreateVisitRoomError(err('room_required')).kind).toBe(
      'room_required'
    );
    expect(classifyCreateVisitRoomError(err('room_not_in_column')).kind).toBe(
      'room_not_in_column'
    );
  });

  it('treats 404 as not_found', () => {
    expect(classifyCreateVisitRoomError(err('anything', 404)).kind).toBe(
      'not_found'
    );
  });
});

describe('fetchFreshCreateRooms', () => {
  beforeEach(() => {
    getJourneyPointRooms.mockReset();
  });

  it('returns rooms for a non-empty fresh list', async () => {
    getJourneyPointRooms.mockResolvedValueOnce(
      rooms([{ id: 1, name: 'Poli A', is_clinical: false }])
    );
    await expect(fetchFreshCreateRooms('HRgQB27x')).resolves.toEqual({
      kind: 'rooms',
      rooms: [{ id: 1, name: 'Poli A', is_clinical: false }],
    });
    expect(getJourneyPointRooms).toHaveBeenCalledWith('HRgQB27x', {
      fresh: true,
    });
  });

  it('returns empty when the refreshed list has no rooms', async () => {
    getJourneyPointRooms.mockResolvedValueOnce(rooms([]));
    await expect(fetchFreshCreateRooms('diKfk1QQ')).resolves.toEqual({
      kind: 'empty',
    });
  });

  it('returns failed when the rooms GET throws', async () => {
    getJourneyPointRooms.mockRejectedValueOnce(new Error('network'));
    await expect(fetchFreshCreateRooms('x')).resolves.toEqual({
      kind: 'failed',
    });
  });
});
