import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { JourneyPointRooms } from '@models/servicePoint';
import { runVisitRoomMove, visitHadRoom, type VisitRoomMoveHost } from './visitRoomMove';

const UpdatePatientVisit = vi.fn();
const getJourneyPointRooms = vi.fn();

vi.mock('@requests/patient', () => ({
  UpdatePatientVisit: (...args: unknown[]) => UpdatePatientVisit(...args),
}));

vi.mock('@requests/servicePoint', () => ({
  getJourneyPointRooms: (...args: unknown[]) => getJourneyPointRooms(...args),
}));

function rooms(items: JourneyPointRooms['items']): JourneyPointRooms {
  return { picker_required: items.length > 1, items };
}

function hostStub() {
  return {
    onRestore: vi.fn<VisitRoomMoveHost['onRestore']>(),
    onSuccess: vi.fn<VisitRoomMoveHost['onSuccess']>(),
    openPicker: vi.fn<VisitRoomMoveHost['openPicker']>(),
  };
}

const roomRequired = {
  response: {
    status: 400,
    data: {
      error_messages: [{ error_name: 'room_required', error_description: 'x' }],
    },
  },
};

const roomNotInColumn = {
  response: {
    status: 400,
    data: {
      error_messages: [
        { error_name: 'room_not_in_column', error_description: 'x' },
      ],
    },
  },
};

describe('visitHadRoom', () => {
  it('is true only for a positive service_point_id', () => {
    expect(visitHadRoom({ service_point_id: 3 })).toBe(true);
    expect(visitHadRoom({ service_point_id: 0 })).toBe(false);
    expect(visitHadRoom({})).toBe(false);
  });
});

describe('runVisitRoomMove', () => {
  beforeEach(() => {
    UpdatePatientVisit.mockReset();
    getJourneyPointRooms.mockReset();
  });

  it('PATCHes without a room first; 0-room success finishes once and clears when hadRoom', async () => {
    UpdatePatientVisit.mockResolvedValueOnce(undefined);
    getJourneyPointRooms.mockResolvedValueOnce(rooms([]));
    const host = hostStub();

    await runVisitRoomMove(
      { visitId: 7, journeyPointId: 'jp', hadRoom: true },
      host
    );

    expect(UpdatePatientVisit).toHaveBeenCalledTimes(1);
    expect(UpdatePatientVisit.mock.calls[0][0]).toMatchObject({
      id: 7,
      journey_point_id: 'jp',
    });
    expect(UpdatePatientVisit.mock.calls[0][0].service_point_id).toBeUndefined();
    expect(getJourneyPointRooms).toHaveBeenCalledWith('jp', { fresh: true });
    expect(host.onSuccess).toHaveBeenCalledTimes(1);
    expect(host.onSuccess).toHaveBeenCalledWith({ roomCleared: true });
    expect(host.openPicker).not.toHaveBeenCalled();
    expect(host.onRestore).not.toHaveBeenCalled();
  });

  it('does not flash cleared when the visit had no room', async () => {
    UpdatePatientVisit.mockResolvedValueOnce(undefined);
    const host = hostStub();

    await runVisitRoomMove(
      { visitId: 7, journeyPointId: 'jp', hadRoom: false },
      host
    );

    expect(getJourneyPointRooms).not.toHaveBeenCalled();
    expect(host.onSuccess).toHaveBeenCalledWith({ roomCleared: false });
  });

  it('opens picker only on room_required with a fresh room list', async () => {
    UpdatePatientVisit.mockRejectedValueOnce(roomRequired);
    getJourneyPointRooms.mockResolvedValueOnce(
      rooms([
        { id: 1, name: 'A', is_clinical: false },
        { id: 2, name: 'B', is_clinical: true },
      ])
    );
    const host = hostStub();

    await runVisitRoomMove(
      { visitId: 7, journeyPointId: 'jp', hadRoom: false },
      host
    );

    expect(getJourneyPointRooms).toHaveBeenCalledWith('jp', { fresh: true });
    expect(host.openPicker).toHaveBeenCalledTimes(1);
    expect(host.openPicker.mock.calls[0][0].hint).toBe('picker_required');
    expect(host.openPicker.mock.calls[0][0].rooms).toHaveLength(2);
    expect(host.onSuccess).not.toHaveBeenCalled();
  });

  it('room_required with an empty refresh restores once with no_rooms', async () => {
    UpdatePatientVisit.mockRejectedValue(roomRequired);
    getJourneyPointRooms.mockResolvedValue(rooms([]));
    const host = hostStub();

    await runVisitRoomMove(
      { visitId: 7, journeyPointId: 'jp', hadRoom: false },
      host
    );

    expect(UpdatePatientVisit).toHaveBeenCalledTimes(1);
    expect(host.onRestore).toHaveBeenCalledTimes(1);
    expect(host.onRestore).toHaveBeenCalledWith({
      showError: true,
      reason: 'no_rooms',
    });
    expect(host.openPicker).not.toHaveBeenCalled();
    expect(host.onSuccess).not.toHaveBeenCalled();
  });

  it('room_not_in_column refetches fresh and reopens the picker', async () => {
    UpdatePatientVisit.mockRejectedValueOnce(roomNotInColumn);
    getJourneyPointRooms.mockResolvedValueOnce(
      rooms([{ id: 3, name: 'C', is_clinical: true }])
    );
    const host = hostStub();

    await runVisitRoomMove(
      { visitId: 7, journeyPointId: 'jp', hadRoom: true },
      host
    );

    expect(getJourneyPointRooms).toHaveBeenCalledWith('jp', { fresh: true });
    expect(host.openPicker.mock.calls[0][0].hint).toBe('room_not_in_column');
  });

  it('room_not_in_column with an empty refresh resends without a room id once', async () => {
    UpdatePatientVisit
      .mockRejectedValueOnce(roomNotInColumn)
      .mockResolvedValueOnce(undefined);
    getJourneyPointRooms
      .mockResolvedValueOnce(rooms([]))
      .mockResolvedValueOnce(rooms([]));
    const host = hostStub();

    await runVisitRoomMove(
      { visitId: 7, journeyPointId: 'jp', hadRoom: true },
      host
    );

    expect(UpdatePatientVisit).toHaveBeenCalledTimes(2);
    expect(UpdatePatientVisit.mock.calls[1][0].service_point_id).toBeUndefined();
    expect(host.onSuccess).toHaveBeenCalledWith({ roomCleared: true });
    expect(host.openPicker).not.toHaveBeenCalled();
  });

  it('second empty room_not_in_column after bare resend restores once', async () => {
    UpdatePatientVisit.mockRejectedValue(roomNotInColumn);
    getJourneyPointRooms.mockResolvedValue(rooms([]));
    const host = hostStub();

    await runVisitRoomMove(
      { visitId: 7, journeyPointId: 'jp', hadRoom: true },
      host
    );

    expect(UpdatePatientVisit).toHaveBeenCalledTimes(2);
    expect(host.onRestore).toHaveBeenCalledTimes(1);
    expect(host.onRestore).toHaveBeenCalledWith({ showError: true });
    expect(host.openPicker).not.toHaveBeenCalled();
  });

  it('generic failure after the picker restores once with showError', async () => {
    UpdatePatientVisit.mockRejectedValueOnce(roomRequired);
    getJourneyPointRooms.mockResolvedValueOnce(
      rooms([
        { id: 1, name: 'A', is_clinical: false },
        { id: 2, name: 'B', is_clinical: true },
      ])
    );
    const host = hostStub();

    await runVisitRoomMove(
      { visitId: 7, journeyPointId: 'jp', hadRoom: false },
      host
    );

    const { onConfirm } = host.openPicker.mock.calls[0][0];
    UpdatePatientVisit.mockRejectedValueOnce({
      response: { status: 500, data: {} },
    });
    await onConfirm(1);

    expect(host.onRestore).toHaveBeenCalledTimes(1);
    expect(host.onRestore).toHaveBeenCalledWith({ showError: true });
    expect(host.onSuccess).not.toHaveBeenCalled();
  });

  it('refetch failure restores with showError', async () => {
    UpdatePatientVisit.mockRejectedValueOnce(roomRequired);
    getJourneyPointRooms.mockRejectedValueOnce(new Error('network'));
    const host = hostStub();

    await runVisitRoomMove(
      { visitId: 7, journeyPointId: 'jp', hadRoom: false },
      host
    );

    expect(host.onRestore).toHaveBeenCalledWith({ showError: true });
    expect(host.openPicker).not.toHaveBeenCalled();
  });
});
