import type { UpdatePatientVisitPayload } from '@models/patient';
import type { JourneyPointRooms } from '@models/servicePoint';
import { UpdatePatientVisit } from '@requests/patient';
import { getJourneyPointRooms } from '@requests/servicePoint';
import {
  getApiErrorStatus,
  parseServicePointError,
} from '@utils/apiErrors';

export type JourneyPointRoomItem = JourneyPointRooms['items'][number];

export type VisitRoomPickerRequest = {
  rooms: JourneyPointRoomItem[];
  hint?: 'picker_required' | 'room_not_in_column';
};

export type VisitRoomMoveRestoreOpts = {
  /** When true, hosts should show an error toast. Cancel is silent. */
  showError?: boolean;
  /** Empty column after room_required — hosts show the manager-link copy. */
  reason?: 'no_rooms';
};

export type VisitRoomMoveHost = {
  onRestore: (opts?: VisitRoomMoveRestoreOpts) => void;
  onSuccess: (result: { roomCleared: boolean }) => void;
  openPicker: (
    request: VisitRoomPickerRequest & {
      onConfirm: (servicePointId: number) => Promise<void>;
      onCancel: () => void;
    }
  ) => void;
};

/** True when the visit currently points at a room (numeric id > 0). */
export function visitHadRoom(visit: {
  service_point_id?: number | null;
}): boolean {
  return typeof visit.service_point_id === 'number' && visit.service_point_id > 0;
}

export function buildVisitMovePayload(input: {
  visitId: number;
  journeyPointId: string;
  boardId?: number;
  servicePointId?: number;
}): UpdatePatientVisitPayload {
  const payload: UpdatePatientVisitPayload = {
    id: input.visitId,
    journey_point_id: input.journeyPointId,
  };
  if (input.boardId !== undefined) {
    payload.board_id = input.boardId;
  }
  if (input.servicePointId !== undefined) {
    payload.service_point_id = input.servicePointId;
  }
  return payload;
}

async function patchVisitMove(input: {
  visitId: number;
  journeyPointId: string;
  boardId?: number;
  servicePointId?: number;
}): Promise<void> {
  await UpdatePatientVisit(buildVisitMovePayload(input));
}

async function refreshColumnRooms(journeyPointId: string): Promise<JourneyPointRooms> {
  return getJourneyPointRooms(journeyPointId, { fresh: true });
}

/**
 * PATCH returns only "ok". Infer cleared from a fresh 0-room column list
 * after a bare PATCH when the visit had a room.
 */
async function detectRoomCleared(
  journeyPointId: string,
  hadRoom: boolean,
  sentServicePointId: number | undefined
): Promise<boolean> {
  if (!hadRoom || sentServicePointId !== undefined) return false;
  try {
    const rooms = await refreshColumnRooms(journeyPointId);
    return rooms.items.length === 0;
  } catch {
    return false;
  }
}

async function openPickerOrResubmitEmpty(
  journeyPointId: string,
  hint: VisitRoomPickerRequest['hint'],
  host: VisitRoomMoveHost,
  retry: (servicePointId?: number) => Promise<void>,
  emptyResubmit: { used: boolean }
): Promise<void> {
  let refreshed: JourneyPointRooms;
  try {
    refreshed = await refreshColumnRooms(journeyPointId);
  } catch {
    host.onRestore({ showError: true });
    return;
  }

  if (refreshed.items.length === 0) {
    // room_required + empty: restore — never open an empty picker or loop.
    if (hint === 'picker_required') {
      host.onRestore({ showError: true, reason: 'no_rooms' });
      return;
    }
    // room_not_in_column + empty: one bare clear; a second empty fails closed.
    if (emptyResubmit.used) {
      host.onRestore({ showError: true });
      return;
    }
    emptyResubmit.used = true;
    await retry(undefined);
    return;
  }

  host.openPicker({
    rooms: refreshed.items,
    hint,
    onCancel: () => host.onRestore({ showError: false }),
    onConfirm: (servicePointId) => retry(servicePointId),
  });
}

async function handleMoveFailure(
  error: unknown,
  journeyPointId: string,
  host: VisitRoomMoveHost,
  retry: (servicePointId?: number) => Promise<void>,
  emptyResubmit: { used: boolean }
): Promise<void> {
  if (getApiErrorStatus(error) === 404) {
    host.onRestore({ showError: true });
    return;
  }

  const parsed = parseServicePointError(error);
  if (parsed?.name === 'room_required') {
    await openPickerOrResubmitEmpty(
      journeyPointId,
      'picker_required',
      host,
      retry,
      emptyResubmit
    );
    return;
  }

  if (parsed?.name === 'room_not_in_column') {
    await openPickerOrResubmitEmpty(
      journeyPointId,
      'room_not_in_column',
      host,
      retry,
      emptyResubmit
    );
    return;
  }

  host.onRestore({ showError: true });
}

/**
 * Save the move with no room id. Backend clears, auto-fills one room, or
 * returns room_required / room_not_in_column — then we open a fresh picker.
 */
export async function runVisitRoomMove(
  input: {
    visitId: number;
    journeyPointId: string;
    boardId?: number;
    /** True when the visit already had a room before this move. */
    hadRoom: boolean;
  },
  host: VisitRoomMoveHost
): Promise<void> {
  const pointId = input.journeyPointId;
  const emptyResubmit = { used: false };

  const submit = async (servicePointId?: number) => {
    try {
      await patchVisitMove({
        visitId: input.visitId,
        journeyPointId: pointId,
        boardId: input.boardId,
        servicePointId,
      });
      const roomCleared = await detectRoomCleared(
        pointId,
        input.hadRoom,
        servicePointId
      );
      host.onSuccess({ roomCleared });
    } catch (error) {
      await handleMoveFailure(
        error,
        pointId,
        host,
        (id) => submit(id),
        emptyResubmit
      );
    }
  };

  try {
    await submit(undefined);
  } catch {
    host.onRestore({ showError: true });
  }
}
