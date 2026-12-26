import { describe, expect, it } from 'vitest';
import type { PatientVisitDetail } from '@models/patient';
import { groupNotesByRoom, noteForCurrentRoom, noteIdForSave, noteRoomId, otherNotesForTab, resolveRoomName, sortNotesNewestFirst, visitCurrentRoomName } from './noteRoomLabel';

describe('noteRoomId', () => {
  it('uses the room stored on the note', () => {
    expect(noteRoomId(4, 9, true)).toBe(4);
  });

  it('uses the current visit room for a note that is not saved yet', () => {
    expect(noteRoomId(undefined, 9, true)).toBe(9);
    expect(noteRoomId(0, 9, true)).toBe(9);
  });

  it('does not invent a room for a saved note with none recorded', () => {
    expect(noteRoomId(undefined, 9, false)).toBeUndefined();
  });
});

describe('resolveRoomName', () => {
  it('prefers the name stored on the note over the room list', () => {
    expect(resolveRoomName('Poli Gigi', 4, { 4: 'Poli Umum' }, 9, 'Kasir')).toBe('Poli Gigi');
  });

  it('uses the note name even when the room list does not hold that id (archived room, non-admin)', () => {
    expect(resolveRoomName('Poli Lama', 4, {}, 9, 'Kasir')).toBe('Poli Lama');
  });

  it('trims the resolved name', () => {
    expect(resolveRoomName('  Poli Gigi  ', 4, {}, 9, 'Kasir')).toBe('Poli Gigi');
    expect(resolveRoomName(undefined, 4, { 4: ' Poli Umum ' }, 9, 'Kasir')).toBe('Poli Umum');
  });

  it('falls through to the next source for a missing, empty or whitespace-only note name', () => {
    expect(resolveRoomName(undefined, 4, { 4: 'Poli Umum' }, 9, 'Kasir')).toBe('Poli Umum');
    expect(resolveRoomName(null, 4, { 4: 'Poli Umum' }, 9, 'Kasir')).toBe('Poli Umum');
    expect(resolveRoomName('', 4, { 4: 'Poli Umum' }, 9, 'Kasir')).toBe('Poli Umum');
    expect(resolveRoomName('   ', 4, { 4: 'Poli Umum' }, 9, 'Kasir')).toBe('Poli Umum');
  });

  it('falls back to the current visit room name when ids match', () => {
    expect(resolveRoomName(undefined, 9, {}, 9, 'Kasir')).toBe('Kasir');
  });

  it('does not reuse the current room name for a different room', () => {
    expect(resolveRoomName(undefined, 4, {}, 9, 'Kasir')).toBeUndefined();
  });

  it('uses the room list for an id that differs from the current room', () => {
    expect(resolveRoomName(undefined, 4, { 4: 'Poli Umum' }, 9, 'Kasir')).toBe('Poli Umum');
  });

  it('resolves to nothing when no source holds the id', () => {
    expect(resolveRoomName(undefined, 4, { 7: 'Poli Umum' }, 9, 'Kasir')).toBeUndefined();
    expect(resolveRoomName(undefined, 5, { 7: 'Poli Umum' }, 9, 'Kasir')).toBeUndefined();
  });

  it('resolves to nothing for a note with no room id', () => {
    expect(resolveRoomName('Poli Gigi', undefined, { 4: 'Poli Umum' }, 9, 'Kasir')).toBeUndefined();
    expect(resolveRoomName(undefined, noteRoomId(undefined, 9, false), {}, 9, 'Kasir')).toBeUndefined();
  });
});

describe('noteIdForSave', () => {
  it('sends no id when the editor has no loaded note id', () => {
    const draft: PatientVisitDetail = {
      journey_point_id: 'finished',
      service_point_id: 1,
      id_trx_patient_visit: 1,
      notes: {},
    };
    expect(noteIdForSave(draft)).toBeUndefined();
  });

  it('keeps the note own id on update', () => {
    expect(noteIdForSave({ id: 42 })).toBe(42);
  });
});

describe('sortNotesNewestFirst', () => {
  it('sorts by create_time desc with id as tiebreak', () => {
    const notes = [
      { id: 1, create_time: '2024-01-01T08:00:00Z' },
      { id: 5, create_time: '2024-01-01T08:00:00Z' },
      { id: 3, create_time: '2024-02-01T09:00:00Z' },
    ];
    expect(sortNotesNewestFirst(notes).map((n) => n.id)).toEqual([3, 5, 1]);
  });
});

describe('noteForCurrentRoom', () => {
  it('picks the latest note for the current service point', () => {
    const notes = [
      { id: 63, service_point_id: 1 },
      { id: 65, service_point_id: 14 },
      { id: 60, service_point_id: 14 },
    ];
    expect(noteForCurrentRoom(notes, 14)?.id).toBe(65);
  });

  it('treats a missing room as the same service point', () => {
    const notes = [
      { id: 3, service_point_id: 0 },
      { id: 8, service_point_id: undefined },
      { id: 6, service_point_id: 12 },
    ];
    expect(noteForCurrentRoom(notes, undefined)?.id).toBe(8);
  });
});

describe('otherNotesForTab', () => {
  it('keeps notes from other service points, newest first', () => {
    const current = { id: 65, service_point_id: 14 };
    const notes = [
      { id: 63, service_point_id: 1 },
      current,
      { id: 60, service_point_id: 14 },
    ];
    expect(otherNotesForTab(notes, current).map((note) => note.id)).toEqual([63, 60]);
  });
});

describe('groupNotesByRoom', () => {
  it('keeps notes from the same service point together, in first-seen order', () => {
    const notes = [
      { id: 65, service_point_id: 14 },
      { id: 63, service_point_id: 1 },
      { id: 60, service_point_id: 14 },
      { id: 58, service_point_id: 0 },
    ];
    expect(groupNotesByRoom(notes).map((group) => group.map((note) => note.id))).toEqual([
      [65, 60],
      [63],
      [58],
    ]);
  });
});

describe('visitCurrentRoomName', () => {
  it('reads the nested service point name from visit detail', () => {
    expect(visitCurrentRoomName({ service_point: { name: 'Poli Gigi' } })).toBe('Poli Gigi');
  });

  it('prefers a flattened service_point_name when present', () => {
    expect(visitCurrentRoomName({ service_point_name: 'Kasir', service_point: { name: 'Other' } })).toBe('Kasir');
  });
});
