import type { UpdatePatientVisitPayload } from '@models/patient';
import type { JourneyPointRooms } from '@models/servicePoint';
import { UpdatePatientVisit } from '@requests/patient';
import { getJourneyPointRooms } from '@requests/servicePoint';
import {
  getApiErrorStatus,
  parseServicePointError,
} from '@utils/apiErrors';
import { decideRoomMove } from '@utils/roomMoveDecision';

export type JourneyPointRoomItem = JourneyPointRooms['items'][number];

export type VisitRoomPickerRequest = {
  rooms: JourneyPointRoomItem[];
  hint?: 'picker_required' | 'room_not_in_column';
};

export type VisitRoomMoveHost = {
  onRestore: () => void;
  onCleared: () => void;
  onSuccess: () => void;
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

async function handleMoveFailure(
  error: unknown,
  journeyPointId: string,
  host: VisitRoomMoveHost,
  retry: (servicePointId: number) => Promise<void>
): Promise<void> {
  if (getApiErrorStatus(error) === 404) {
    host.onRestore();
    return;
  }

  const parsed = parseServicePointError(error);
  if (parsed?.name === 'room_required') {
    const refreshed = await getJourneyPointRooms(journeyPointId);
    host.openPicker({
      rooms: refreshed.items,
      hint: 'picker_required',
      onCancel: host.onRestore,
      onConfirm: retry,
    });
    return;
  }

  if (parsed?.name === 'room_not_in_column') {
    const refreshed = await getJourneyPointRooms(journeyPointId, { fresh: true });
    host.openPicker({
      rooms: refreshed.items,
      hint: 'room_not_in_column',
      onCancel: host.onRestore,
      onConfirm: retry,
    });
    return;
  }

  host.onRestore();
}

/** Load column rooms, apply 0/1/>1 rules, PATCH or delegate to picker. */
export async function runVisitRoomMove(
  input: {
    visitId: number;
    journeyPointId: string;
    boardId?: number;
  },
  host: VisitRoomMoveHost
): Promise<void> {
  const pointId = input.journeyPointId;

  const submit = async (servicePointId?: number, trackCleared = false) => {
    try {
      await patchVisitMove({
        visitId: input.visitId,
        journeyPointId: pointId,
        boardId: input.boardId,
        servicePointId,
      });
      if (trackCleared) host.onCleared();
      host.onSuccess();
    } catch (error) {
      await handleMoveFailure(error, pointId, host, (id) => submit(id));
    }
  };

  try {
    const columnRooms = await getJourneyPointRooms(pointId);
    const decision = decideRoomMove(columnRooms);

    if (decision.kind === 'cleared') {
      await submit(undefined, true);
      return;
    }
    if (decision.kind === 'auto') {
      await submit(decision.servicePointId);
      return;
    }

    host.openPicker({
      rooms: decision.rooms,
      hint: 'picker_required',
      onCancel: host.onRestore,
      onConfirm: (servicePointId) => submit(servicePointId),
    });
  } catch {
    host.onRestore();
  }
}