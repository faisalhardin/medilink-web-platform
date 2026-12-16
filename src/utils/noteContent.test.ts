import { describe, expect, it } from 'vitest';
import { noteHasContent, normalizeNotesPayload, notesAreWhitespaceOnly } from './noteContent';

describe('noteHasContent', () => {
  it('treats null, empty object, and empty/null blocks as empty', () => {
    expect(noteHasContent(undefined)).toBe(false);
    expect(noteHasContent(null)).toBe(false);
    expect(noteHasContent({})).toBe(false);
    expect(noteHasContent({ blocks: [] })).toBe(false);
    expect(noteHasContent({ blocks: null })).toBe(false);
  });

  it('treats legacy payloads without blocks as content', () => {
    expect(noteHasContent({ text: 'Nyeri gigi' })).toBe(true);
  });

  it('treats any non-empty blocks array as content (server rule)', () => {
    expect(noteHasContent({ blocks: [{ type: 'paragraph', data: { text: '  ' } }] })).toBe(true);
    expect(noteHasContent({ blocks: [{ type: 'paragraph', data: { text: 'Nyeri' } }] })).toBe(true);
    expect(noteHasContent({ blocks: [{ type: 'odontogram', data: {} }] })).toBe(true);
  });
});

describe('normalizeNotesPayload', () => {
  it('sends empty and whitespace-only drafts as {"blocks":[]}', () => {
    expect(normalizeNotesPayload(undefined)).toEqual({ blocks: [] });
    expect(normalizeNotesPayload({})).toEqual({ blocks: [] });
    expect(normalizeNotesPayload({ blocks: [{ type: 'paragraph', data: { text: '  ' } }] })).toEqual({ blocks: [] });
  });

  it('keeps real content', () => {
    const notes = { blocks: [{ type: 'paragraph', data: { text: 'Nyeri' } }] };
    expect(normalizeNotesPayload(notes)).toEqual(notes);
    expect(notesAreWhitespaceOnly(notes)).toBe(false);
  });

  it('passes legacy and non-array shapes through unchanged', () => {
    const legacy = { text: 'Nyeri gigi' };
    const nonArrayBlocks = { blocks: 'x' };
    expect(normalizeNotesPayload(legacy)).toEqual(legacy);
    expect(normalizeNotesPayload(nonArrayBlocks)).toEqual(nonArrayBlocks);
    expect(normalizeNotesPayload(null)).toEqual({ blocks: [] });
    expect(normalizeNotesPayload({ blocks: null })).toEqual({ blocks: [] });
  });
});
