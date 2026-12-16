import { describe, expect, it } from 'vitest';
import { groupNotesByRoom, noteForCurrentRoom, noteForSameStepRoom, noteIdForSave, noteRoomId, otherNotesForTab, resolveRoomName, visitCurrentRoomName } from './noteRoomLabel';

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
  it('prefers the looked-up room name', () => {
    expect(resolveRoomName(4, { 4: 'Poli Umum' }, 9, 'Kasir')).toBe('Poli Umum');
  });

  it('falls back to the current visit room name when ids match', () => {
    expect(resolveRoomName(9, {}, 9, 'Kasir')).toBe('Kasir');
  });

  it('does not reuse the current room name for a different room', () => {
    expect(resolveRoomName(4, {}, 9, 'Kasir')).toBeUndefined();
  });
});

describe('noteForSameStepRoom', () => {
  it('reuses the latest note for the same journey point and service point', () => {
    const notes = [
      { id: 64, journey_point_id: 'finished', service_point_id: 1 },
      { id: 66, journey_point_id: 'finished', service_point_id: 1 },
      { id: 65, journey_point_id: 'finished', service_point_id: 14 },
      { id: 63, journey_point_id: 'registration', service_point_id: 1 },
    ];
    expect(noteForSameStepRoom(notes, 'finished', 1)?.id).toBe(66);
    expect(noteForSameStepRoom(notes, 'finished', 14)?.id).toBe(65);
    expect(noteForSameStepRoom(notes, 'tester', 1)).toBeUndefined();
  });
});

describe('noteIdForSave', () => {
  it('sends no id when the editor has no loaded note, even if a sibling exists', () => {
    const sibling = { id: 66, journey_point_id: 'finished', service_point_id: 1 };
    const draft = { journey_point_id: 'finished', service_point_id: 1, notes: {} };
    expect(noteForSameStepRoom([sibling], 'finished', 1)?.id).toBe(66);
    expect(noteIdForSave(draft)).toBeUndefined();
  });

  it('keeps the note own id on update', () => {
    expect(noteIdForSave({ id: 42 })).toBe(42);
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
