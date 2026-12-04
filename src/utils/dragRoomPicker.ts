import type { VisitRoomPickerRequest } from '@utils/visitRoomMove';

export type DragRoomPickerRequest = VisitRoomPickerRequest & {
  onConfirm: (servicePointId: number) => Promise<void>;
  onCancel: () => void;
};

/**
 * One drag-room picker in memory — refresh replaces the request; settle
 * clears it. Guards confirm/cancel so a stale Save cannot PATCH twice.
 */
export function createDragRoomPickerController() {
  let request: DragRoomPickerRequest | null = null;
  let settled = false;
  let submitting = false;
  let submitToken = 0;

  return {
    getRequest: () => request,
    isSettled: () => settled,
    isSubmitting: () => submitting,
    isOpen: () => request !== null,

    /** Open or refresh the single picker with new rooms/hint. */
    open(next: DragRoomPickerRequest) {
      settled = false;
      // Leave submitting alone: an in-flight confirm (e.g. room_not_in_column
      // refresh via onConfirm→open) must keep blocking a second PATCH.
      request = next;
    },

    /** Move finished (success or restore) — drop the picker. */
    settle() {
      settled = true;
      submitting = false;
      submitToken += 1;
      request = null;
    },

    async confirm(servicePointId: number): Promise<boolean> {
      if (settled || submitting || !request) return false;
      const current = request;
      const token = ++submitToken;
      submitting = true;
      try {
        await current.onConfirm(servicePointId);
        return true;
      } finally {
        // Only the active confirm clears the gate — a superseded token
        // (settle mid-flight) must not unlock a later save.
        if (token === submitToken) {
          submitting = false;
        }
      }
    },

    cancel(): boolean {
      if (settled || submitting || !request) return false;
      const onCancel = request.onCancel;
      settled = true;
      submitting = false;
      submitToken += 1;
      request = null;
      onCancel();
      return true;
    },
  };
}

export type DragRoomPickerController = ReturnType<
  typeof createDragRoomPickerController
>;
