import type { ServicePointLocation } from '@models/servicePoint';

/** i18n keys under servicePoint.sync.* — UI calls t(key). Retry waits on the real SATUSEHAT tab. */
export type RoomSyncBadge = {
  primaryKey: string;
  detailKey?: string;
};

const JOB_KEYS: Record<string, string> = {
  create: 'servicePoint.sync.job.create',
  update: 'servicePoint.sync.job.update',
  inactivate: 'servicePoint.sync.job.inactivate',
};

const FAILURE_KEYS: Record<string, string> = {
  needs_fixing: 'servicePoint.sync.failure.needs_fixing',
  retries_exhausted: 'servicePoint.sync.failure.retries_exhausted',
};

/**
 * Map a Location (or null) to sync badge keys.
 * Non-clinical rooms return null (no badge). Null Location → "Not created".
 * from_clear does not change copy (R4.7 has no from_clear string).
 */
export function getRoomSyncBadge(
  location: ServicePointLocation | null,
  isClinical: boolean
): RoomSyncBadge | null {
  if (!isClinical) return null;
  if (location == null) {
    return { primaryKey: 'servicePoint.sync.null' };
  }

  const { sync_status, last_job_type, failure_kind } = location;

  if (sync_status === 'pending' || sync_status === 'processing') {
    const jobKey = last_job_type ? JOB_KEYS[last_job_type] : undefined;
    return {
      primaryKey: jobKey ?? `servicePoint.sync.${sync_status}`,
    };
  }

  if (sync_status === 'failed') {
    const detailKey =
      failure_kind != null ? FAILURE_KEYS[failure_kind] : undefined;
    return {
      primaryKey: 'servicePoint.sync.failed',
      ...(detailKey ? { detailKey } : {}),
    };
  }

  if (sync_status === 'synced' || sync_status === 'inactive') {
    return { primaryKey: `servicePoint.sync.${sync_status}` };
  }

  // BE maps unknown sync_status to location: null before the wire; keep a safe fallback.
  return { primaryKey: 'servicePoint.sync.null' };
}

/** Off-confirm when a Location exists and is not yet inactive. */
export function needsClinicalOffConfirm(
  location: ServicePointLocation | null
): boolean {
  return location != null && location.sync_status !== 'inactive';
}

/** shortcut: flag off until SH-2 Location worker ships, then default on */
export function isRoomClinicalSwitchEnabled(): boolean {
  return import.meta.env.VITE_ROOM_CLINICAL_SWITCH === 'true';
}
