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
  /** When true, hosts should show journey.moveFailed. Cancel is silent. */
  showError?: boolean;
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

/** Backend stores null on 0-room columns; confirm via a fresh column list after a bare PATCH. */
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
  retry: (servicePointId?: number) => Promise<void>
): Promise<void> {
  let refreshed: JourneyPointRooms;
  try {
    refreshed = await refreshColumnRooms(journeyPointId);
  } catch {
    host.onRestore({ showError: true });
    return;
  }

  if (refreshed.items.length === 0) {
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
  retry: (servicePointId?: number) => Promise<void>
): Promise<void> {
  if (getApiErrorStatus(error) === 404) {
    host.onRestore({ showError: true });
    return;
  }

  const parsed = parseServicePointError(error);
  if (parsed?.name === 'room_required') {
    await openPickerOrResubmitEmpty(journeyPointId, 'picker_required', host, retry);
    return;
  }

  if (parsed?.name === 'room_not_in_column') {
    await openPickerOrResubmitEmpty(journeyPointId, 'room_not_in_column', host, retry);
    return;
  }

  host.onRestore({ showError: true });
}

/**
 * PATCH the move without a room id first. Backend resolveStepRoom decides:
 * 0 rooms → null, 1 room → auto, 2+ → 400 room_required (picker with fresh rooms).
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

  const submit = async (servicePointId?: number) => {
    try {
      await patchVisitMove({
        visitId: input.visitId,
        journeyPointId: pointId,
        boardId: input.boardId,
        servicePointId,
      });
      const roomCleared = await detectRoomCleared(pointId, input.hadRoom, servicePointId);
      host.onSuccess({ roomCleared });
    } catch (error) {
      await handleMoveFailure(error, pointId, host, (id) => submit(id));
    }
  };

  try {
    await submit(undefined);
  } catch {
    host.onRestore({ showError: true });
  }
}
