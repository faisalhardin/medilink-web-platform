import { beforeEach, describe, expect, it, vi } from 'vitest';
import {
  classifyCreateVisitRoomError,
  createVisitCreateController,
  fetchFreshCreateRooms,
  runVisitCreate,
  type VisitCreateHost,
} from './visitRoomCreate';

const InsertPatientVisit = vi.fn();
const getJourneyPointRooms = vi.fn();

vi.mock('@requests/patient', () => ({
  InsertPatientVisit: (...args: unknown[]) => InsertPatientVisit(...args),
}));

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

const basePayload = {
  patient_uuid: 'p1',
  journey_point_id: 'jp',
  notes: {},
};

function hostStub() {
  return {
    onSuccess: vi.fn<VisitCreateHost['onSuccess']>(),
    onError: vi.fn<VisitCreateHost['onError']>(),
    onNoRooms: vi.fn<VisitCreateHost['onNoRooms']>(),
    openPicker: vi.fn<VisitCreateHost['openPicker']>(),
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

describe('runVisitCreate', () => {
  beforeEach(() => {
    InsertPatientVisit.mockReset();
    getJourneyPointRooms.mockReset();
  });

  it('creates with no room id when the insert succeeds', async () => {
    InsertPatientVisit.mockResolvedValueOnce(null);
    const host = hostStub();
    await runVisitCreate(basePayload, host);
    expect(InsertPatientVisit).toHaveBeenCalledTimes(1);
    expect(InsertPatientVisit.mock.calls[0][0]).toEqual(basePayload);
    expect(InsertPatientVisit.mock.calls[0][0]).not.toHaveProperty(
      'service_point_id'
    );
    expect(host.onSuccess).toHaveBeenCalled();
    expect(host.openPicker).not.toHaveBeenCalled();
  });

  it('opens picker on room_required then confirm sends the chosen id', async () => {
    InsertPatientVisit.mockRejectedValueOnce(err('room_required'));
    getJourneyPointRooms.mockResolvedValueOnce(
      rooms([
        { id: 1, name: 'A', is_clinical: false },
        { id: 2, name: 'B', is_clinical: false },
      ])
    );
    InsertPatientVisit.mockResolvedValueOnce(null);
    const host = hostStub();
    host.openPicker.mockImplementation(async (req) => {
      expect(req.hint).toBe('create_required');
      expect(req.rooms).toHaveLength(2);
      await req.onConfirm(2);
    });

    await runVisitCreate(basePayload, host);

    expect(getJourneyPointRooms).toHaveBeenCalledWith('jp', { fresh: true });
    expect(InsertPatientVisit).toHaveBeenCalledTimes(2);
    expect(InsertPatientVisit.mock.calls[1][0]).toEqual({
      ...basePayload,
      service_point_id: 2,
    });
    expect(host.onSuccess).toHaveBeenCalled();
  });

  it('reopens picker with room_not_in_column after a non-empty refresh', async () => {
    InsertPatientVisit.mockRejectedValueOnce(err('room_required'));
    getJourneyPointRooms.mockResolvedValueOnce(
      rooms([{ id: 1, name: 'A', is_clinical: false }])
    );
    InsertPatientVisit.mockRejectedValueOnce(err('room_not_in_column'));
    getJourneyPointRooms.mockResolvedValueOnce(
      rooms([
        { id: 3, name: 'C', is_clinical: false },
        { id: 4, name: 'D', is_clinical: false },
      ])
    );

    const host = hostStub();
    let opens = 0;
    host.openPicker.mockImplementation(async (req) => {
      opens += 1;
      if (opens === 1) {
        expect(req.hint).toBe('create_required');
        await req.onConfirm(1);
        return;
      }
      expect(req.hint).toBe('room_not_in_column');
      expect(req.rooms.map((r) => r.id)).toEqual([3, 4]);
    });

    await runVisitCreate(basePayload, host);
    expect(opens).toBe(2);
    expect(host.onSuccess).not.toHaveBeenCalled();
  });

  it('shows no_rooms and does not create when refresh is empty', async () => {
    InsertPatientVisit.mockRejectedValueOnce(err('room_required'));
    getJourneyPointRooms.mockResolvedValueOnce(rooms([]));
    const host = hostStub();
    await runVisitCreate(basePayload, host);
    expect(host.onNoRooms).toHaveBeenCalled();
    expect(host.openPicker).not.toHaveBeenCalled();
    expect(InsertPatientVisit).toHaveBeenCalledTimes(1);
  });

  it('shows error and does not create when refresh fails', async () => {
    InsertPatientVisit.mockRejectedValueOnce(err('room_required'));
    getJourneyPointRooms.mockRejectedValueOnce(new Error('network'));
    const host = hostStub();
    await runVisitCreate(basePayload, host);
    expect(host.onError).toHaveBeenCalled();
    expect(host.openPicker).not.toHaveBeenCalled();
    expect(InsertPatientVisit).toHaveBeenCalledTimes(1);
  });

  it('double confirm sends exactly one POST', async () => {
    InsertPatientVisit.mockRejectedValueOnce(err('room_required'));
    getJourneyPointRooms.mockResolvedValueOnce(
      rooms([{ id: 1, name: 'A', is_clinical: false }])
    );
    let resolveConfirm!: () => void;
    InsertPatientVisit.mockImplementationOnce(
      () =>
        new Promise((resolve) => {
          resolveConfirm = () => resolve(null);
        })
    );

    const host = hostStub();
    let confirm: ((id: number) => Promise<void>) | undefined;
    host.openPicker.mockImplementation((req) => {
      confirm = req.onConfirm;
    });

    const runDone = runVisitCreate(basePayload, host);
    await vi.waitFor(() => expect(confirm).toBeDefined());

    const c1 = confirm!(1);
    const c2 = confirm!(1);
    expect(InsertPatientVisit).toHaveBeenCalledTimes(2); // create + one confirm
    resolveConfirm();
    await Promise.all([c1, c2, runDone]);
    expect(InsertPatientVisit).toHaveBeenCalledTimes(2);
    expect(host.onSuccess).toHaveBeenCalledTimes(1);
  });
});

describe('createVisitCreateController', () => {
  beforeEach(() => {
    InsertPatientVisit.mockReset();
    getJourneyPointRooms.mockReset();
  });

  it('overlapping run calls send exactly one POST', async () => {
    let resolveFirst!: () => void;
    InsertPatientVisit.mockImplementationOnce(
      () =>
        new Promise((resolve) => {
          resolveFirst = () => resolve(null);
        })
    );
    const ctrl = createVisitCreateController();
    const host = hostStub();
    const p1 = ctrl.run(basePayload, host);
    const p2 = ctrl.run(basePayload, host);
    expect(InsertPatientVisit).toHaveBeenCalledTimes(1);
    expect(await p2).toBe(false);
    resolveFirst();
    expect(await p1).toBe(true);
    expect(InsertPatientVisit).toHaveBeenCalledTimes(1);
    expect(host.onSuccess).toHaveBeenCalledTimes(1);
  });

  it('after a run settles a second run can POST again', async () => {
    InsertPatientVisit.mockResolvedValue(null);
    const ctrl = createVisitCreateController();
    const host = hostStub();
    expect(await ctrl.run(basePayload, host)).toBe(true);
    expect(await ctrl.run(basePayload, host)).toBe(true);
    expect(InsertPatientVisit).toHaveBeenCalledTimes(2);
  });

  it('confirm and a new run racing send exactly one POST', async () => {
    InsertPatientVisit.mockRejectedValueOnce(err('room_required'));
    getJourneyPointRooms.mockResolvedValueOnce(
      rooms([{ id: 1, name: 'A', is_clinical: false }])
    );

    const ctrl = createVisitCreateController();
    const host = hostStub();
    let rawConfirm: ((id: number) => Promise<void>) | undefined;
    host.openPicker.mockImplementation((req) => {
      rawConfirm = req.onConfirm;
    });

    expect(await ctrl.run(basePayload, host)).toBe(true);
    expect(rawConfirm).toBeDefined();
    expect(InsertPatientVisit).toHaveBeenCalledTimes(1);

    let resolvePost!: () => void;
    InsertPatientVisit.mockImplementationOnce(
      () =>
        new Promise((resolve) => {
          resolvePost = () => resolve(null);
        })
    );

    const pConfirm = ctrl.confirm(() => rawConfirm!(1));
    const pRun = ctrl.run(basePayload, host);
    expect(InsertPatientVisit).toHaveBeenCalledTimes(2); // prior create + one winner
    resolvePost();
    const [confirmOk, runOk] = await Promise.all([pConfirm, pRun]);
    expect([confirmOk, runOk].filter(Boolean)).toHaveLength(1);
    expect(InsertPatientVisit).toHaveBeenCalledTimes(2);
  });
});
