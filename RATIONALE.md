# FE-6 candidate (gemini) rationale

## Goal
Record room on every kanban/modal move via `service_point_id`, with snap-back and picker recovery. No Encounter sync.

## Shape A (accepted)
`RoomMoveDecision` discriminated union + `decideRoomMove` (Vitest) + `runVisitRoomMove` orchestration. Thin UI in `KanbanBoard`, `MoveVisitJourneyPointModal`, and `VisitRoomPickerModal`.

## Rejected alternatives

1. **`picker_required` from API as decision input** — TRD and architect brief use `items.length`; flag is redundant for move.
2. **Inline picker only in drag path** — Move modal must share the same rules; one orchestrator avoids drift.
3. **React hook `useVisitRoomMove`** — two call sites with different modal wiring; a plain async function is enough.
4. **Let backend autofill for 1 room without sending id** — grounding requires FE to send `service_point_id` when length is 1.
5. **Toast `room_required` / `room_not_in_column` on visit PATCH** — picker + `shouldSkipVisitRoomMoveErrorReport` matches FE-5 skip patterns.

## Error / snap-back
- Any load or PATCH failure → `onRestore` (kanban: `setTasks(localPrevTask)`).
- 404 → restore, no picker.
- `room_required` / `room_not_in_column` → reopen picker (`fresh: true` for not-in-column).
- Picker cancel → kanban restore via modal `onClose`; move modal returns to destination form.

## Verification
`npm test -- roomMoveDecision` in this worktree (Vitest for 0/1/2 decision cases).