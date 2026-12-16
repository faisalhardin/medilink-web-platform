/** Server empty rule + legacy display: null/`{}`/`blocks` []|null are empty; no `blocks` key is content. */
export function noteHasContent(notes: unknown): boolean {
  if (notes == null || typeof notes !== 'object') return false;
  const obj = notes as Record<string, unknown>;
  if (Object.keys(obj).length === 0) return false;
  if (!('blocks' in obj)) return true;
  const blocks = obj.blocks;
  if (blocks == null) return false;
  if (!Array.isArray(blocks)) return true;
  return blocks.length > 0;
}

function blockHasReadableText(raw: unknown): boolean {
  if (!raw || typeof raw !== 'object') return false;
  const block = raw as { type?: string; data?: Record<string, unknown> };
  if (block.type === 'paragraph' || block.type === 'header') {
    return String(block.data?.text ?? '').replace(/<[^>]+>/g, '').trim().length > 0;
  }
  if (block.type === 'list') {
    const items = block.data?.items;
    return Array.isArray(items) && items.length > 0;
  }
  return true;
}

/** True when `blocks` is an array with no readable text. Other shapes are not whitespace-only. */
export function notesAreWhitespaceOnly(notes: unknown): boolean {
  if (notes == null || typeof notes !== 'object') return true;
  const blocks = (notes as { blocks?: unknown }).blocks;
  if (!Array.isArray(blocks)) return false;
  if (blocks.length === 0) return true;
  return !blocks.some(blockHasReadableText);
}

/** Empty and whitespace-only drafts become `{"blocks":[]}` for the server. */
export function normalizeNotesPayload(notes: unknown): Record<string, unknown> {
  if (!noteHasContent(notes) || notesAreWhitespaceOnly(notes)) {
    return { blocks: [] };
  }
  return notes as Record<string, unknown>;
}

/** Escape plain legacy note text for an Editor.js paragraph (nothing trimmed). */
export function escapeNoteHtml(text: string): string {
  return text
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/\n/g, '<br>');
}

export type NotesForEditor =
  | { mode: 'editor'; data: Record<string, unknown> }
  | { mode: 'unsupported'; preview: string };

/**
 * Shape notes for Editor.js. Legacy `{text}` becomes one escaped paragraph.
 * Unknown shapes are unsupported so they never open as an empty editable editor.
 */
export function notesForEditor(notes: unknown): NotesForEditor {
  if (notes == null) {
    return { mode: 'editor', data: { blocks: [] } };
  }
  if (typeof notes !== 'object') {
    return { mode: 'unsupported', preview: JSON.stringify(notes) };
  }
  const obj = notes as Record<string, unknown>;
  if (Object.keys(obj).length === 0) {
    return { mode: 'editor', data: { blocks: [] } };
  }
  const blocks = obj.blocks;
  const hasNonEmptyBlocks = Array.isArray(blocks) && blocks.length > 0;
  const hasText = typeof obj.text === 'string';
  if (hasText && hasNonEmptyBlocks) {
    return { mode: 'unsupported', preview: JSON.stringify(obj, null, 2) };
  }
  if (hasText) {
    return {
      mode: 'editor',
      data: {
        blocks: [{ type: 'paragraph', data: { text: escapeNoteHtml(obj.text as string) } }],
      },
    };
  }
  if (Array.isArray(blocks)) {
    return { mode: 'editor', data: obj };
  }
  if ('blocks' in obj && blocks == null) {
    return { mode: 'editor', data: { blocks: [] } };
  }
  return { mode: 'unsupported', preview: JSON.stringify(obj, null, 2) };
}
