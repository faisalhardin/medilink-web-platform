import type { ServicePointErrorName } from '@models/servicePoint';

export interface ApiErrorItem {
  error_name: string;
  error_description: string;
  count?: number;
  note_id?: number;
}

interface AxiosErrorLike {
  config?: {
    url?: string;
    baseURL?: string;
    method?: string;
    skipErrorReport?: boolean;
  };
  response?: {
    status?: number;
    data?: {
      error_messages?: ApiErrorItem[] | { error_list?: ApiErrorItem[] };
    };
  };
}

const STAFF_ERROR_MESSAGES: Record<string, string> = {
  email_exists: 'An active staff member with this email already exists.',
  last_administrator: 'Cannot remove the last administrator in this institution.',
  cannot_deactivate_self: 'You cannot deactivate your own account.',
  email_exists_other_institution: 'An active account with this email exists in another institution. Contact support.',
  staff_not_found: 'Staff not found.',
  role_not_found: 'One or more selected roles are invalid.',
  insufficient_permissions: 'You do not have permission to perform this action.',
  'api call is unauthorized': 'Unauthorized. Please log in again.',
};

const SERVICE_POINT_ERROR_MESSAGES: Record<string, string> = {
  name_required: 'Room name is required.',
  name_taken: 'A room with this name already exists.',
  clearing: 'This room is being cleared. Try again shortly.',
  room_has_open_visits: 'This room still has open visits.',
  cross_board: 'Room and column must belong to the same board.',
  room_required: 'A room is required.',
  room_not_in_column: 'This room is not assigned to the column.',
};

export const SERVICE_POINT_ERROR_NAMES = new Set<ServicePointErrorName>([
  'name_required',
  'name_taken',
  'clearing',
  'room_has_open_visits',
  'cross_board',
  'room_required',
  'room_not_in_column',
]);

function resolveItemMessage(item: ApiErrorItem): string {
  const friendly =
    STAFF_ERROR_MESSAGES[item.error_name] ??
    SERVICE_POINT_ERROR_MESSAGES[item.error_name];
  if (friendly) return friendly;
  return item.error_description || item.error_name || 'Something went wrong.';
}

export function getApiErrorItems(error: unknown): ApiErrorItem[] {
  if (!error || typeof error !== 'object') return [];

  const data = (error as AxiosErrorLike).response?.data?.error_messages;
  if (!data) return [];

  if (Array.isArray(data)) {
    return data.filter(
      (item): item is ApiErrorItem =>
        !!item && typeof item === 'object' && typeof item.error_name === 'string'
    );
  }

  // Legacy nested shape fallback
  if (Array.isArray(data.error_list)) {
    return data.error_list;
  }

  return [];
}

export function parseServicePointError(
  error: unknown
): { name: ServicePointErrorName; count?: number } | null {
  const items = getApiErrorItems(error);
  for (const item of items) {
    if (!SERVICE_POINT_ERROR_NAMES.has(item.error_name as ServicePointErrorName)) {
      continue;
    }
    const name = item.error_name as ServicePointErrorName;
    if (typeof item.count === 'number') {
      return { name, count: item.count };
    }
    return { name };
  }
  return null;
}

/** Room client paths only — do not suppress shared names (e.g. insufficient_permissions) app-wide. */
function isServicePointRequestUrl(error: unknown): boolean {
  if (!error || typeof error !== 'object') return false;
  const cfg = (error as AxiosErrorLike).config;
  const raw = `${cfg?.baseURL ?? ''}${cfg?.url ?? ''}`;
  const path = raw.replace(/^https?:\/\/[^/]+/i, '');
  return (
    /\/v1\/journey\/service-point(?:\/|$|\?)/.test(path) ||
    /\/v1\/journey\/point\/[^/]+\/service-points(?:\/|$|\?)/.test(path)
  );
}

export function shouldSkipServicePointErrorReport(error: unknown): boolean {
  return isServicePointRequestUrl(error) && parseServicePointError(error) !== null;
}

function isPatientVisitPatchUrl(error: unknown): boolean {
  if (!error || typeof error !== 'object') return false;
  const cfg = (error as AxiosErrorLike).config;
  const raw = `${cfg?.baseURL ?? ''}${cfg?.url ?? ''}`;
  const path = raw.replace(/^https?:\/\/[^/]+/i, '');
  return /\/v1\/visit\/\d+(?:\/|$|\?)/.test(path);
}

/** POST /v1/visit (create) — no numeric id segment. */
function isPatientVisitCreateUrl(error: unknown): boolean {
  if (!error || typeof error !== 'object') return false;
  const cfg = (error as AxiosErrorLike).config;
  const raw = `${cfg?.baseURL ?? ''}${cfg?.url ?? ''}`;
  const path = raw.replace(/^https?:\/\/[^/]+/i, '');
  return /\/v1\/visit\/?$/.test(path) || /\/v1\/visit\/?\?/.test(path);
}

/**
 * Room errors on visit PATCH (move) or POST (create) are shown in the picker
 * or handled locally — skip the global toast for those two names only.
 */
export function shouldSkipVisitRoomMoveErrorReport(error: unknown): boolean {
  if (!isPatientVisitPatchUrl(error) && !isPatientVisitCreateUrl(error)) {
    return false;
  }
  const parsed = parseServicePointError(error);
  return (
    parsed?.name === 'room_required' || parsed?.name === 'room_not_in_column'
  );
}

/**
 * The caller set `skipErrorReport` and handles 403/404 in its own UI (access-lost
 * panel, not-found notice), so the global toast would be a duplicate. Every other
 * status still toasts.
 */
export function isCallerHandledError(error: unknown): boolean {
  if (!error || typeof error !== 'object') return false;
  const { config, response } = error as AxiosErrorLike;
  if (config?.skipErrorReport !== true) return false;
  return response?.status === 403 || response?.status === 404;
}

export function getApiErrorMessage(error: unknown): string {
  const items = getApiErrorItems(error);
  if (items.length === 0) return 'Something went wrong.';

  return items.map(resolveItemMessage).join('\n');
}

export function getApiErrorStatus(error: unknown): number | undefined {
  if (!error || typeof error !== 'object') return undefined;
  return (error as AxiosErrorLike).response?.status;
}

/** 409 note_exists from POST /v1/visit-detail — caller reloads note_id; no silent retry. */
export function parseNoteExistsError(error: unknown): { noteId: number } | null {
  if (getApiErrorStatus(error) !== 409) return null;
  for (const item of getApiErrorItems(error)) {
    if (item.error_name !== 'note_exists') continue;
    if (typeof item.note_id === 'number' && item.note_id > 0) {
      return { noteId: item.note_id };
    }
  }
  return null;
}

function isVisitDetailPostUrl(error: unknown): boolean {
  if (!error || typeof error !== 'object') return false;
  const cfg = (error as AxiosErrorLike).config;
  const method = (cfg?.method ?? '').toLowerCase();
  if (method && method !== 'post') return false;
  const raw = `${cfg?.baseURL ?? ''}${cfg?.url ?? ''}`;
  const path = raw.replace(/^https?:\/\/[^/]+/i, '');
  return /\/v1\/visit-detail\/?$/.test(path) || /\/v1\/visit-detail\/?\?/.test(path);
}

export function shouldSkipNoteExistsErrorReport(error: unknown): boolean {
  return isVisitDetailPostUrl(error) && parseNoteExistsError(error) !== null;
}

export function isClientErrorStatus(status: number | undefined): boolean {
  return typeof status === 'number' && status >= 400 && status < 500;
}
