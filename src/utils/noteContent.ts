/** True when Editor.js-style notes have something staff would read as content. */
export function noteHasContent(notes: unknown): boolean {
  if (notes == null || typeof notes !== 'object') return false;
  const blocks = (notes as { blocks?: unknown }).blocks;
  if (!Array.isArray(blocks) || blocks.length === 0) return false;
  return blocks.some((raw) => {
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
  });
}
