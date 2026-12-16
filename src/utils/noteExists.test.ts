import { describe, expect, it } from 'vitest';
import { parseNoteExistsError, shouldSkipNoteExistsErrorReport } from './apiErrors';
import { noteAfterExistsConflict, noteIdForSave } from './noteRoomLabel';

const DETAIL_URL = '/v1/visit-detail';

function noteExistsErr(noteId?: number) {
  return {
    config: { url: DETAIL_URL, method: 'post' },
    response: {
      status: 409,
      data: {
        error_messages: [
          {
            error_name: 'note_exists',
            error_description: 'a note already exists for this step and room',
            ...(noteId != null ? { note_id: noteId } : {}),
          },
        ],
      },
    },
  };
}

describe('parseNoteExistsError', () => {
  it('reads note_id from a 409 note_exists body', () => {
    expect(parseNoteExistsError(noteExistsErr(11))).toEqual({ noteId: 11 });
  });

  it('returns null without note_id or for other errors', () => {
    expect(parseNoteExistsError(noteExistsErr())).toBeNull();
    expect(parseNoteExistsError({ response: { status: 500 } })).toBeNull();
  });
});

describe('shouldSkipNoteExistsErrorReport', () => {
  it('skips the global toast for visit-detail note_exists', () => {
    expect(shouldSkipNoteExistsErrorReport(noteExistsErr(11))).toBe(true);
  });

  it('does not skip when the method is not POST', () => {
    const err = noteExistsErr(11);
    err.config.method = 'get';
    expect(shouldSkipNoteExistsErrorReport(err)).toBe(false);
  });
});

describe('noteAfterExistsConflict', () => {
  it('loads the existing note into the editor and keeps the draft separately', () => {
    const existing = { id: 11, notes: { blocks: [{ type: 'paragraph', data: { text: 'Kept' } }] } };
    const draft = { blocks: [{ type: 'paragraph', data: { text: 'Mine' } }] };
    const { editorNote, keptDraft } = noteAfterExistsConflict(existing, draft);
    expect(editorNote).toEqual(existing);
    expect(keptDraft).toEqual(draft);
    expect(noteIdForSave(editorNote)).toBe(11);
  });

  it('does not auto-attach the draft onto the existing note for a silent overwrite', () => {
    const existing = { id: 11, notes: { blocks: [] as { type: string; data: { text: string } }[] } };
    const draft = { blocks: [{ type: 'paragraph', data: { text: 'Mine' } }] };
    const { editorNote } = noteAfterExistsConflict(existing, draft);
    expect(editorNote.notes).toEqual(existing.notes);
  });
});
