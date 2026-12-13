import type { ServicePoint } from '@models/servicePoint';
import type { JourneyPoint } from '@models/journey';
import { getApiErrorStatus, parseServicePointError } from '@utils/apiErrors';

/** HTTP boundary classification for room-manage calls. */
export type RoomManageErrorKind = 'access_lost' | 'room_not_found' | 'other';

export type RoomManageView =
  | { status: 'loading' }
  | { status: 'ready'; rooms: ServicePoint[]; roomNotFound?: boolean }
  | { status: 'access_lost' }
  | { status: 'error' };

export type RoomManageEvent =
  | { type: 'fetch_start' }
  | { type: 'fetch_ok'; rooms: ServicePoint[] }
  | { type: 'http_error'; kind: RoomManageErrorKind; rooms?: ServicePoint[] }
  | { type: 'clear_room_not_found' };

export function classifyManageHttpError(error: unknown): RoomManageErrorKind {
  const status = getApiErrorStatus(error);
  if (status === 403) return 'access_lost';
  if (status === 404) return 'room_not_found';
  return 'other';
}

/** Outcome of a failed archive DELETE for the confirm dialog. */
export type ArchiveErrorOutcome =
  | { kind: 'blocked'; count: number | null }
  | { kind: 'access_lost' }
  | { kind: 'not_found' }
  | { kind: 'generic' };

/**
 * Map an archive call failure to dialog UI. `blocked.count` is null when the
 * 409 item has no numeric count — the dialog still shows the open-visits message.
 */
export function classifyArchiveError(error: unknown): ArchiveErrorOutcome {
  const parsed = parseServicePointError(error);
  if (parsed?.name === 'room_has_open_visits') {
    return {
      kind: 'blocked',
      count: typeof parsed.count === 'number' ? parsed.count : null,
    };
  }
  const http = classifyManageHttpError(error);
  if (http === 'access_lost') return { kind: 'access_lost' };
  if (http === 'room_not_found') return { kind: 'not_found' };
  return { kind: 'generic' };
}

/** Trim + case-fold a room name for comparison. */
export function normalizeRoomName(name: string): string {
  return name.trim().toLowerCase();
}

/**
 * Client-side duplicate guard for create/rename.
 * Matches only ACTIVE rooms (archived names are reusable) and ignores `excludeId`
 * so a room's own current name is never a duplicate of itself. Empty/whitespace
 * is not a duplicate — that is `name_required`, handled separately.
 */
export function isDuplicateRoomName(
  name: string,
  rooms: ServicePoint[],
  excludeId?: number
): boolean {
  const normalized = normalizeRoomName(name);
  if (normalized === '') return false;
  return rooms.some(
    (room) =>
      !room.archived &&
      room.id !== excludeId &&
      normalizeRoomName(room.name) === normalized
  );
}

/**
 * PATCH body for a rename.
 * Always send the current flag: on master a missing value decodes as false;
 * after medilink #81 a missing value keeps the stored one.
 */
export function buildRenameBody(
  room: Pick<ServicePoint, 'is_clinical'>,
  name: string
): { name: string; is_clinical: boolean } {
  return { name: name.trim(), is_clinical: room.is_clinical };
}

/** True only when a rename should warn that the SATUSEHAT Location will update. */
export function showLocationUpdateHint(
  room: Pick<ServicePoint, 'is_clinical' | 'location'>,
  clinicalSwitchEnabled: boolean
): boolean {
  return (
    clinicalSwitchEnabled &&
    room.is_clinical &&
    room.location?.sync_status === 'synced'
  );
}

/** short_id → column name. A journey point's `id` in the API is its short_id. */
export function buildColumnNameMap(points: JourneyPoint[]): Map<string, string> {
  return new Map(points.map((point) => [String(point.id), point.name]));
}

/**
 * Linked columns to show as chips, by name. Ids with no known name are left out,
 * so users never see a raw short_id.
 */
export function linkedColumnChips(
  ids: string[],
  nameById: Map<string, string>
): { id: string; name: string }[] {
  return ids.flatMap((id) => {
    const name = nameById.get(id);
    return name === undefined ? [] : [{ id, name }];
  });
}

export type InstitutionTab = 'profile' | 'rooms' | 'satusehat';

/**
 * Institution tab from the URL. `?tab=rooms` or a `?room=` deep-link opens Rooms,
 * `?tab=satusehat` opens the SATUSEHAT stub. Only for users who can manage rooms;
 * everyone else stays on Profile.
 */
export function resolveInstitutionTab(
  params: URLSearchParams,
  canManage: boolean,
  clinicalFeaturesEnabled = false
): InstitutionTab {
  if (!canManage) return 'profile';
  const tab = params.get('tab');
  // Flag-off: treat ?tab=satusehat as profile so SH-2 UI never peeks through.
  if (tab === 'satusehat') {
    return clinicalFeaturesEnabled ? 'satusehat' : 'profile';
  }
  return tab === 'rooms' || params.has('room') ? 'rooms' : 'profile';
}

/** `?room=` deep-link. Non-positive / non-integer values are ignored. */
export function parseRoomQuery(value: string | null): number | null {
  if (value == null || value.trim() === '') return null;
  const id = Number(value);
  if (!Number.isInteger(id) || id <= 0) return null;
  return id;
}

/** Options + selection for the room↔column link dialog after a fetch. */
export type LinkEditorOption = { id: string | number; label: string };

export type LinkEditorOpen =
  | {
      status: 'ready';
      options: LinkEditorOption[];
      selected: Array<string | number>;
    }
  | { status: 'load_failed' };

/**
 * Pass to getJourneyPointRooms when opening the column Rooms editor.
 * Chip display may use the cache; the replace-set picker must not.
 */
export const LINK_EDITOR_ROOMS_FETCH = { fresh: true } as const;

/** Editor open always bypasses the chip cache (replace-set safety). */
export function fetchJourneyPointRoomsForEditor<T>(
  pointShortId: string,
  fetchRooms: (
    id: string,
    options?: { fresh?: boolean }
  ) => Promise<T>
): Promise<T> {
  return fetchRooms(pointShortId, LINK_EDITOR_ROOMS_FETCH);
}

/**
 * Open outcome for Columns / Rooms link editors. A null fetch (network / 5xx)
 * must not become an empty replace-set the user can Save.
 */
export function linkEditorOpenFromFetch(
  loaded: {
    options: LinkEditorOption[];
    selected: Array<string | number>;
  } | null
): LinkEditorOpen {
  if (loaded == null) return { status: 'load_failed' };
  return {
    status: 'ready',
    options: loaded.options,
    selected: loaded.selected,
  };
}

export type LinkSaveErrorKind = 'cross_board' | 'access_lost' | 'generic';

/** Map a failed link PUT to inline dialog UI (or access-lost on the room tab). */
export function classifyLinkSaveError(error: unknown): LinkSaveErrorKind {
  const parsed = parseServicePointError(error);
  if (parsed?.name === 'cross_board') return 'cross_board';
  if (classifyManageHttpError(error) === 'access_lost') return 'access_lost';
  return 'generic';
}

/** Save is only allowed when options loaded and the request is not in flight. */
export function linkEditorCanSave(
  open: LinkEditorOpen,
  submitting: boolean
): boolean {
  return open.status === 'ready' && !submitting;
}

function roomsFrom(state: RoomManageView, fallback: ServicePoint[] = []): ServicePoint[] {
  return state.status === 'ready' ? state.rooms : fallback;
}

export function reduceRoomManageView(
  state: RoomManageView,
  event: RoomManageEvent
): RoomManageView {
  switch (event.type) {
    case 'fetch_start':
      // Keep access_lost sticky until a successful fetch (mid-session revoke UX).
      if (state.status === 'access_lost') return state;
      // Soft refetch: keep list + 404 notice visible while reloading.
      if (state.status === 'ready') return state;
      return { status: 'loading' };
    case 'fetch_ok':
      return {
        status: 'ready',
        rooms: event.rooms,
        // Preserve 404 notice across the required list refetch.
        roomNotFound: state.status === 'ready' ? state.roomNotFound : undefined,
      };
    case 'http_error':
      if (event.kind === 'access_lost') return { status: 'access_lost' };
      if (event.kind === 'room_not_found') {
        return {
          status: 'ready',
          rooms: event.rooms ?? roomsFrom(state),
          roomNotFound: true,
        };
      }
      return { status: 'error' };
    case 'clear_room_not_found':
      if (state.status === 'ready' && state.roomNotFound) {
        return { status: 'ready', rooms: state.rooms };
      }
      return state;
  }
}
