import { describe, expect, it } from 'vitest';
import {
  buildColumnNameMap,
  buildRenameBody,
  classifyArchiveError,
  classifyLinkSaveError,
  classifyManageHttpError,
  isDuplicateRoomName,
  LINK_EDITOR_ROOMS_FETCH,
  fetchJourneyPointRoomsForEditor,
  linkEditorCanSave,
  linkEditorOpenFromFetch,
  linkedColumnChips,
  parseRoomQuery,
  reduceRoomManageView,
  resolveInstitutionTab,
  showLocationUpdateHint,
  type RoomManageView,
} from './roomManageView';
import type { ServicePoint } from '@models/servicePoint';

const ARCHIVE_URL = '/v1/journey/service-point/12';

function archiveErr(
  status: number,
  error_name?: string,
  extras?: { count?: number }
) {
  return {
    config: { url: ARCHIVE_URL, skipErrorReport: true },
    response: {
      status,
      data: error_name
        ? {
            error_messages: [
              {
                error_name,
                error_description: error_name,
                ...(extras?.count !== undefined ? { count: extras.count } : {}),
              },
            ],
          }
        : {},
    },
  };
}

const room = (id: number, overrides: Partial<ServicePoint> = {}): ServicePoint => ({
  id,
  name: `Room ${id}`,
  board_id: 1,
  is_clinical: false,
  archived: false,
  journey_point_ids: [],
  location: null,
  ...overrides,
});

describe('linkedColumnChips', () => {
  const nameById = buildColumnNameMap([
    { id: 'aB3x9', name: 'Pemeriksaan', position: 1, board_id: 1 },
    { id: 'Zq7Lm', name: 'Kasir', position: 2, board_id: 1 },
  ]);

  it('maps short_ids to column names in the room order', () => {
    expect(linkedColumnChips(['Zq7Lm', 'aB3x9'], nameById)).toEqual([
      { id: 'Zq7Lm', name: 'Kasir' },
      { id: 'aB3x9', name: 'Pemeriksaan' },
    ]);
  });

  it('leaves out ids with no known column, never showing a raw short_id', () => {
    expect(linkedColumnChips(['aB3x9', 'unknown1'], nameById)).toEqual([
      { id: 'aB3x9', name: 'Pemeriksaan' },
    ]);
    expect(linkedColumnChips(['aB3x9'], new Map())).toEqual([]);
  });
});

describe('resolveInstitutionTab', () => {
  const params = (query: string) => new URLSearchParams(query);

  it('opens Rooms for ?tab=rooms', () => {
    expect(resolveInstitutionTab(params('tab=rooms'), true)).toBe('rooms');
  });

  it('opens SATUSEHAT for ?tab=satusehat when clinical features are on', () => {
    expect(resolveInstitutionTab(params('tab=satusehat'), true, true)).toBe('satusehat');
  });

  it('treats ?tab=satusehat as profile when clinical features are off', () => {
    expect(resolveInstitutionTab(params('tab=satusehat'), true, false)).toBe('profile');
    expect(resolveInstitutionTab(params('tab=satusehat'), true)).toBe('profile');
  });

  it('opens Rooms for a ?room= deep-link without ?tab', () => {
    // Unknown id: the tab still opens, so RoomsManageTab can show "Room not found".
    expect(resolveInstitutionTab(params('room=999'), true)).toBe('rooms');
  });

  it('stays on Profile with no tab params', () => {
    expect(resolveInstitutionTab(params(''), true)).toBe('profile');
    expect(resolveInstitutionTab(params('foo=bar'), true)).toBe('profile');
  });

  it('stays on Profile without manage permission', () => {
    expect(resolveInstitutionTab(params('tab=rooms'), false)).toBe('profile');
    expect(resolveInstitutionTab(params('room=12'), false)).toBe('profile');
    expect(resolveInstitutionTab(params('tab=satusehat'), false)).toBe('profile');
  });
});

describe('showLocationUpdateHint', () => {
  const location = (
    sync_status: NonNullable<ServicePoint['location']>['sync_status']
  ): NonNullable<ServicePoint['location']> => ({
    sync_status,
    last_job_type: 'update',
    failure_kind: null,
    from_clear: false,
  });

  const clinicalSynced = () =>
    room(1, { is_clinical: true, location: location('synced') });

  it('shows when the flag is on, the room is clinical, and its Location is synced', () => {
    expect(showLocationUpdateHint(clinicalSynced(), true)).toBe(true);
  });

  it('hides when the clinical switch flag is off', () => {
    expect(showLocationUpdateHint(clinicalSynced(), false)).toBe(false);
  });

  it('hides when the room is not clinical', () => {
    expect(
      showLocationUpdateHint(
        room(1, { is_clinical: false, location: location('synced') }),
        true
      )
    ).toBe(false);
  });

  it('hides when a clinical room has no location', () => {
    expect(
      showLocationUpdateHint(room(1, { is_clinical: true, location: null }), true)
    ).toBe(false);
  });

  it.each(['pending', 'failed', 'inactive', 'processing'] as const)(
    'hides when a clinical Location is %s',
    (sync_status) => {
      expect(
        showLocationUpdateHint(
          room(1, { is_clinical: true, location: location(sync_status) }),
          true
        )
      ).toBe(false);
    }
  );
});

describe('buildRenameBody', () => {
  it('keeps is_clinical: true when renaming a clinical room', () => {
    expect(buildRenameBody(room(1, { is_clinical: true }), '  Poli Gigi ')).toEqual({
      name: 'Poli Gigi',
      is_clinical: true,
    });
  });

  it('keeps is_clinical: false when renaming a non-clinical room', () => {
    expect(buildRenameBody(room(1), 'Lab')).toEqual({ name: 'Lab', is_clinical: false });
  });
});

describe('isDuplicateRoomName', () => {
  const rooms = [
    room(1, { name: 'Poli Umum' }),
    room(2, { name: 'Dental' }),
    room(3, { name: 'Old Room', archived: true }),
  ];

  it('matches ignoring case', () => {
    expect(isDuplicateRoomName('poli umum', rooms)).toBe(true);
    expect(isDuplicateRoomName('POLI UMUM', rooms)).toBe(true);
  });

  it('matches ignoring surrounding whitespace', () => {
    expect(isDuplicateRoomName('  Dental  ', rooms)).toBe(true);
  });

  it('does not match an archived room name (archived names are reusable)', () => {
    expect(isDuplicateRoomName('Old Room', rooms)).toBe(false);
  });

  it('does not treat a room\'s own name as a duplicate', () => {
    expect(isDuplicateRoomName('Poli Umum', rooms, 1)).toBe(false);
    // but still catches a different active room
    expect(isDuplicateRoomName('Dental', rooms, 1)).toBe(true);
  });

  it('treats empty/whitespace as not-a-duplicate', () => {
    expect(isDuplicateRoomName('', rooms)).toBe(false);
    expect(isDuplicateRoomName('   ', rooms)).toBe(false);
  });
});

describe('classifyManageHttpError', () => {
  it('maps 403 to access_lost', () => {
    expect(classifyManageHttpError({ response: { status: 403 } })).toBe('access_lost');
  });

  it('maps 404 to room_not_found', () => {
    expect(classifyManageHttpError({ response: { status: 404 } })).toBe('room_not_found');
  });

  it('maps other statuses to other', () => {
    expect(classifyManageHttpError({ response: { status: 500 } })).toBe('other');
    expect(classifyManageHttpError(null)).toBe('other');
  });
});

describe('link editor open / save', () => {
  it('load failure disables Save (no empty replace-set PUT)', () => {
    const open = linkEditorOpenFromFetch(null);
    expect(open).toEqual({ status: 'load_failed' });
    expect(linkEditorCanSave(open, false)).toBe(false);
  });

  it('ready options allow Save until submitting', () => {
    const open = linkEditorOpenFromFetch({
      options: [{ id: 1, label: 'Room A' }],
      selected: [1],
    });
    expect(open.status).toBe('ready');
    expect(linkEditorCanSave(open, false)).toBe(true);
    expect(linkEditorCanSave(open, true)).toBe(false);
  });

  it('cross_board stays inline', () => {
    expect(
      classifyLinkSaveError({
        config: { url: ARCHIVE_URL },
        response: {
          status: 409,
          data: {
            error_messages: [
              { error_name: 'cross_board', error_description: 'cross_board' },
            ],
          },
        },
      })
    ).toBe('cross_board');
  });

  it('5xx / network maps to generic inline error', () => {
    expect(classifyLinkSaveError({ response: { status: 500 } })).toBe('generic');
    expect(classifyLinkSaveError(new Error('network'))).toBe('generic');
  });

  it('picker open bypasses the chip cache', () => {
    expect(LINK_EDITOR_ROOMS_FETCH).toEqual({ fresh: true });
  });

  it('editor open path calls the fetcher with fresh: true', async () => {
    const calls: Array<[string, { fresh?: boolean } | undefined]> = [];
    await fetchJourneyPointRoomsForEditor('abc', async (id, opts) => {
      calls.push([id, opts]);
      return { items: [] };
    });
    expect(calls).toEqual([['abc', { fresh: true }]]);
  });
});

describe('classifyArchiveError', () => {
  it('blocks with count from room_has_open_visits', () => {
    expect(classifyArchiveError(archiveErr(409, 'room_has_open_visits', { count: 3 }))).toEqual({
      kind: 'blocked',
      count: 3,
    });
  });

  it('blocks with count null when room_has_open_visits has no count', () => {
    expect(classifyArchiveError(archiveErr(409, 'room_has_open_visits'))).toEqual({
      kind: 'blocked',
      count: null,
    });
  });

  it('maps 403 to access_lost', () => {
    expect(classifyArchiveError(archiveErr(403, 'insufficient_permissions'))).toEqual({
      kind: 'access_lost',
    });
  });

  it('maps 404 to not_found', () => {
    expect(classifyArchiveError(archiveErr(404))).toEqual({ kind: 'not_found' });
  });

  it('maps 500 and network failures to generic', () => {
    expect(classifyArchiveError(archiveErr(500))).toEqual({ kind: 'generic' });
    expect(classifyArchiveError(new Error('network'))).toEqual({ kind: 'generic' });
  });
});

describe('parseRoomQuery', () => {
  it('accepts positive integers only', () => {
    expect(parseRoomQuery('12')).toBe(12);
    expect(parseRoomQuery(null)).toBeNull();
    expect(parseRoomQuery('')).toBeNull();
    expect(parseRoomQuery('0')).toBeNull();
    expect(parseRoomQuery('1.5')).toBeNull();
  });
});

describe('reduceRoomManageView', () => {
  it('replaces body with access_lost on 403', () => {
    const ready: RoomManageView = { status: 'ready', rooms: [room(1)] };
    expect(
      reduceRoomManageView(ready, { type: 'http_error', kind: 'access_lost' })
    ).toEqual({ status: 'access_lost' });
  });

  it('sets roomNotFound and keeps rooms on 404, then preserves notice across refetch', () => {
    const ready: RoomManageView = { status: 'ready', rooms: [room(1)] };
    const after404 = reduceRoomManageView(ready, {
      type: 'http_error',
      kind: 'room_not_found',
      rooms: [room(1)],
    });
    expect(after404).toEqual({
      status: 'ready',
      rooms: [room(1)],
      roomNotFound: true,
    });

    const softStart = reduceRoomManageView(after404, { type: 'fetch_start' });
    expect(softStart).toEqual(after404);

    const afterRefetch = reduceRoomManageView(softStart, {
      type: 'fetch_ok',
      rooms: [room(1), room(2)],
    });
    expect(afterRefetch).toEqual({
      status: 'ready',
      rooms: [room(1), room(2)],
      roomNotFound: true,
    });
  });
});
