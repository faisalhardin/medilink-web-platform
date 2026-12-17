import { describe, expect, it } from 'vitest';
import { escapeNoteHtml, noteHasContent, normalizeNotesPayload, notesAreWhitespaceOnly, notesForEditor } from './noteContent';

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

  it('treats text next to empty or null blocks as content', () => {
    expect(noteHasContent({ text: 'Nyeri gigi', blocks: [] })).toBe(true);
    expect(noteHasContent({ text: 'Nyeri gigi', blocks: null })).toBe(true);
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

  it('does not collapse text next to empty or null blocks', () => {
    const withEmpty = { text: 'x', blocks: [] as unknown[] };
    const withNull = { text: 'x', blocks: null };
    expect(normalizeNotesPayload(withEmpty)).toEqual(withEmpty);
    expect(normalizeNotesPayload(withNull)).toEqual(withNull);
  });
});

describe('escapeNoteHtml / notesForEditor', () => {
  it('escapes <, &, >, " and keeps trailing space; newlines become <br>', () => {
    const raw = 'a < b & c "d"\nline2 ';
    expect(escapeNoteHtml(raw)).toBe('a &lt; b &amp; c &quot;d&quot;<br>line2 ');
  });

  it('turns legacy {text} into one paragraph block with exact escaped text', () => {
    const raw = 'a < b & c\nline2 ';
    expect(notesForEditor({ text: raw })).toEqual({
      mode: 'editor',
      data: {
        blocks: [{ type: 'paragraph', data: { text: escapeNoteHtml(raw) } }],
      },
    });
  });

  it('passes Editor.js blocks through and treats null/empty as empty blocks', () => {
    const notes = { blocks: [{ type: 'paragraph', data: { text: 'Nyeri' } }] };
    expect(notesForEditor(notes)).toEqual({ mode: 'editor', data: notes });
    expect(notesForEditor(null)).toEqual({ mode: 'editor', data: { blocks: [] } });
    expect(notesForEditor({})).toEqual({ mode: 'editor', data: { blocks: [] } });
    expect(notesForEditor({ blocks: null })).toEqual({ mode: 'editor', data: { blocks: [] } });
  });

  it('prefers text when blocks is missing, null, or empty', () => {
    const expected = {
      mode: 'editor' as const,
      data: {
        blocks: [{ type: 'paragraph', data: { text: escapeNoteHtml('Nyeri gigi') } }],
      },
    };
    expect(notesForEditor({ text: 'Nyeri gigi', blocks: null })).toEqual(expected);
    expect(notesForEditor({ text: 'Nyeri gigi', blocks: [] })).toEqual(expected);
  });

  it('marks unknown shapes as unsupported', () => {
    expect(notesForEditor({ blocks: 'x' }).mode).toBe('unsupported');
    expect(notesForEditor({ time: 1, version: '2.0' }).mode).toBe('unsupported');
    expect(notesForEditor('Nyeri gigi').mode).toBe('unsupported');
    expect(notesForEditor(42).mode).toBe('unsupported');
    expect(notesForEditor({
      text: 'legacy',
      blocks: [{ type: 'paragraph', data: { text: 'blocks' } }],
    }).mode).toBe('unsupported');
    expect(notesForEditor({ text: 'legacy', blocks: 'x' }).mode).toBe('unsupported');
  });
});
