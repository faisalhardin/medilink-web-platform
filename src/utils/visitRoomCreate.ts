import type { InsertPatientVisitPayload } from '@models/patient';
import type { JourneyPointRooms } from '@models/servicePoint';
import { InsertPatientVisit } from '@requests/patient';
import { getJourneyPointRooms } from '@requests/servicePoint';
import {
  getApiErrorStatus,
  parseServicePointError,
} from '@utils/apiErrors';
import type { JourneyPointRoomItem } from '@utils/visitRoomMove';

export type CreateVisitPickerHint =
  | 'create_required'
  | 'room_not_in_column';

export type VisitCreatePickerRequest = {
  rooms: JourneyPointRoomItem[];
  hint: CreateVisitPickerHint;
};

export type VisitCreateHost = {
  onSuccess: () => void;
  onError: () => void;
  onNoRooms: () => void;
  openPicker: (
    request: VisitCreatePickerRequest & {
      onConfirm: (servicePointId: number) => Promise<void>;
      onCancel: () => void;
    }
  ) => void;
};

export type FreshRoomsResult =
  | { kind: 'rooms'; rooms: JourneyPointRoomItem[] }
  | { kind: 'empty' }
  | { kind: 'failed' };

export async function fetchFreshCreateRooms(
  journeyPointId: string
): Promise<FreshRoomsResult> {
  let refreshed: JourneyPointRooms;
  try {
    refreshed = await getJourneyPointRooms(journeyPointId, { fresh: true });
  } catch {
    return { kind: 'failed' };
  }
  if (refreshed.items.length === 0) return { kind: 'empty' };
  return { kind: 'rooms', rooms: refreshed.items };
}

export type CreateVisitRoomError =
  | { kind: 'room_required' }
  | { kind: 'room_not_in_column' }
  | { kind: 'not_found' }
  | { kind: 'other' };

export function classifyCreateVisitRoomError(
  error: unknown
): CreateVisitRoomError {
  if (getApiErrorStatus(error) === 404) return { kind: 'not_found' };
  const parsed = parseServicePointError(error);
  if (parsed?.name === 'room_required') return { kind: 'room_required' };
  if (parsed?.name === 'room_not_in_column') {
    return { kind: 'room_not_in_column' };
  }
  return { kind: 'other' };
}

/**
 * Create a visit with no room id. Backend resolveStepRoom auto-fills, clears,
 * or returns room_required / room_not_in_column — then we open a fresh picker.
 * A sync `submitting` flag blocks overlapping POST /v1/visit calls within one
 * run (double confirm). Cross-submit races use createVisitCreateController.
 */
export async function runVisitCreate(
  payload: InsertPatientVisitPayload,
  host: VisitCreateHost
): Promise<void> {
  // Never send service_point_id: null — omit the field entirely.
  const base: InsertPatientVisitPayload = {
    patient_uuid: payload.patient_uuid,
    journey_point_id: payload.journey_point_id,
    notes: payload.notes,
  };
  const journeyPointId = String(base.journey_point_id);
  let submitting = false;

  const openFreshPicker = async (hint: CreateVisitPickerHint) => {
    const fresh = await fetchFreshCreateRooms(journeyPointId);
    if (fresh.kind === 'failed') {
      host.onError();
      return;
    }
    if (fresh.kind === 'empty') {
      host.onNoRooms();
      return;
    }
    host.openPicker({
      rooms: fresh.rooms,
      hint,
      onCancel: () => {},
      onConfirm: async (servicePointId) => {
        await submit({ ...base, service_point_id: servicePointId });
      },
    });
  };

  const submit = async (body: InsertPatientVisitPayload) => {
    if (submitting) return;
    submitting = true;
    let reopen: CreateVisitPickerHint | null = null;
    try {
      await InsertPatientVisit(body);
      host.onSuccess();
    } catch (error) {
      const kind = classifyCreateVisitRoomError(error).kind;
      if (kind === 'room_required') {
        reopen = 'create_required';
      } else if (kind === 'room_not_in_column' || kind === 'not_found') {
        reopen = 'room_not_in_column';
      } else {
        host.onError();
      }
    } finally {
      // Drop the gate before reopen so confirm can POST.
      submitting = false;
    }
    if (reopen) await openFreshPicker(reopen);
  };

  await submit(base);
}

/**
 * One create session gate across form submits and picker confirms.
 * Survives React isLoading lag so two fast clicks cannot POST twice.
 */
export function createVisitCreateController() {
  let inFlight = false;

  async function withGate(fn: () => Promise<void>): Promise<boolean> {
    if (inFlight) return false;
    inFlight = true;
    try {
      await fn();
      return true;
    } finally {
      inFlight = false;
    }
  }

  return {
    run(payload: InsertPatientVisitPayload, host: VisitCreateHost) {
      return withGate(() => runVisitCreate(payload, host));
    },
    /** After run returns with the picker open; blocks overlapping run(). */
    confirm(doConfirm: () => Promise<void>) {
      return withGate(doConfirm);
    },
  };
}
