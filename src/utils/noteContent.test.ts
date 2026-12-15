import { describe, expect, it } from 'vitest';
import { noteHasContent } from './noteContent';

describe('noteHasContent', () => {
  it('treats missing and empty editor payloads as empty', () => {
    expect(noteHasContent(undefined)).toBe(false);
    expect(noteHasContent(null)).toBe(false);
    expect(noteHasContent({})).toBe(false);
    expect(noteHasContent({ blocks: [] })).toBe(false);
    expect(noteHasContent({ blocks: [{ type: 'paragraph', data: { text: '  ' } }] })).toBe(false);
  });

  it('treats text, lists, and other blocks as content', () => {
    expect(noteHasContent({ blocks: [{ type: 'paragraph', data: { text: 'Nyeri' } }] })).toBe(true);
    expect(noteHasContent({ blocks: [{ type: 'list', data: { items: ['a'] } }] })).toBe(true);
    expect(noteHasContent({ blocks: [{ type: 'odontogram', data: {} }] })).toBe(true);
  });
});
