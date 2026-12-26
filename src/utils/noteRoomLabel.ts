/** Room id stored on a note, or the visit's current room for a note not saved yet. */
export function noteRoomId(
  noteRoomId: number | undefined,
  currentRoomId: number | undefined,
  useCurrentWhenMissing: boolean,
): number | undefined {
  if (typeof noteRoomId === 'number' && noteRoomId > 0) return noteRoomId;
  if (useCurrentWhenMissing && typeof currentRoomId === 'number' && currentRoomId > 0) {
    return currentRoomId;
  }
  return undefined;
}

export function visitCurrentRoomName(visit: {
  service_point_name?: string;
  service_point?: { name?: string } | null;
}): string {
  return visit.service_point_name || visit.service_point?.name || '';
}

export function sameServicePoint(a?: number, b?: number): boolean {
  return (a || 0) === (b || 0);
}

/** Upsert id: only the note's own id. Never borrow a sibling (BE-7). */
export function noteIdForSave(note: { id?: number } | null | undefined): number | undefined {
  return typeof note?.id === 'number' ? note.id : undefined;
}

/** After 409 note_exists: editor gets the existing note; draft stays separate (memory only). */
export function noteAfterExistsConflict<T extends { id?: number; notes?: unknown }>(
  existing: T,
  draftNotes: unknown,
): { editorNote: T; keptDraft: unknown } {
  return { editorNote: { ...existing }, keptDraft: draftNotes };
}

/** Newest first by create_time; id breaks ties. Missing create_time sorts last. */
export function sortNotesNewestFirst<T extends { id?: number; create_time?: string }>(notes: T[]): T[] {
  return notes.slice().sort((a, b) => {
    const ta = a.create_time ? Date.parse(a.create_time) : NaN;
    const tb = b.create_time ? Date.parse(b.create_time) : NaN;
    const aHas = Number.isFinite(ta);
    const bHas = Number.isFinite(tb);
    if (aHas && bHas) {
      if (ta !== tb) return tb - ta;
      return (b.id ?? 0) - (a.id ?? 0);
    }
    if (aHas && !bHas) return -1;
    if (!aHas && bHas) return 1;
    return (b.id ?? 0) - (a.id ?? 0);
  });
}

/** Append draft Editor.js blocks under the existing note (explicit "Copy into note"). */
export function mergeDraftIntoNoteNotes(
  existingNotes: Record<string, unknown> | undefined,
  draftNotes: unknown,
): Record<string, unknown> {
  const existingBlocks = Array.isArray(existingNotes?.blocks) ? existingNotes!.blocks as unknown[] : [];
  const draftBlocks = draftNotes && typeof draftNotes === 'object' && Array.isArray((draftNotes as { blocks?: unknown }).blocks)
    ? (draftNotes as { blocks: unknown[] }).blocks
    : [];
  return { ...(existingNotes ?? {}), blocks: [...existingBlocks, ...draftBlocks] };
}

/** Latest note on this step that belongs to the visit's current room. */
export function noteForCurrentRoom<T extends { id?: number; service_point_id?: number; create_time?: string }>(
  notes: T[],
  currentRoomId?: number,
): T | undefined {
  return sortNotesNewestFirst(
    notes.filter((note) => sameServicePoint(note.service_point_id, currentRoomId)),
  )[0];
}

export function otherNotesForTab<T extends { id?: number; create_time?: string }>(notes: T[], current?: T): T[] {
  return sortNotesNewestFirst(
    notes.filter((note) => (current?.id != null ? note.id !== current.id : note !== current)),
  );
}

export function noteRoomKey(servicePointId?: number): number {
  return typeof servicePointId === 'number' && servicePointId > 0 ? servicePointId : 0;
}

/** Notes grouped by service point. Groups keep the order of first appearance. */
export function groupNotesByRoom<T extends { service_point_id?: number }>(notes: T[]): T[][] {
  const groups: T[][] = [];
  const index = new Map<number, number>();
  for (const note of notes) {
    const roomId = noteRoomKey(note.service_point_id);
    const at = index.get(roomId);
    if (at == null) {
      index.set(roomId, groups.length);
      groups.push([note]);
    } else {
      groups[at].push(note);
    }
  }
  return groups;
}

/**
 * Display name for a note's room: the name stored on the note, then the visit's current
 * room when the ids match, then the room list. A blank name counts as missing, and the
 * result is trimmed. No room id means no name.
 */
export function resolveRoomName(
  noteRoomName: string | undefined | null,
  roomId: number | undefined,
  roomNames: Record<number, string>,
  currentRoomId: number | undefined,
  currentRoomName: string,
): string | undefined {
  if (!roomId) return undefined;
  const fromNote = noteRoomName?.trim();
  if (fromNote) return fromNote;
  if (currentRoomId === roomId) {
    const fromVisit = currentRoomName?.trim();
    if (fromVisit) return fromVisit;
  }
  return roomNames[roomId]?.trim() || undefined;
}
