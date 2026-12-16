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

/** Latest note for this journey point and service point. */
export function noteForSameStepRoom<T extends { id?: number; journey_point_id?: string; service_point_id?: number }>(
  notes: T[],
  journeyPointId: string | number,
  roomId?: number,
): T | undefined {
  return notes
    .filter((note) => String(note.journey_point_id) === String(journeyPointId) && (note.service_point_id || 0) === (roomId || 0))
    .sort((a, b) => (b.id ?? 0) - (a.id ?? 0))[0];
}

/** Upsert id: only the note's own id. Never borrow a sibling (BE-7). */
export function noteIdForSave(note: { id?: number }): number | undefined {
  return typeof note.id === 'number' ? note.id : undefined;
}

/** Latest note on this step that belongs to the visit's current room. */
export function noteForCurrentRoom<T extends { id?: number; service_point_id?: number }>(
  notes: T[],
  currentRoomId?: number,
): T | undefined {
  return notes
    .filter((note) => sameServicePoint(note.service_point_id, currentRoomId))
    .sort((a, b) => (b.id ?? 0) - (a.id ?? 0))[0];
}

export function otherNotesForTab<T extends { id?: number }>(notes: T[], current?: T): T[] {
  return notes
    .filter((note) => (current?.id != null ? note.id !== current.id : note !== current))
    .slice()
    .sort((a, b) => (b.id ?? 0) - (a.id ?? 0));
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

export function resolveRoomName(
  roomId: number | undefined,
  roomNames: Record<number, string>,
  currentRoomId: number | undefined,
  currentRoomName: string,
): string | undefined {
  if (!roomId) return undefined;
  if (roomNames[roomId]) return roomNames[roomId];
  if (currentRoomId === roomId && currentRoomName) return currentRoomName;
  return undefined;
}
