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

  return {
    getRequest: () => request,
    isSettled: () => settled,
    isSubmitting: () => submitting,
    isOpen: () => request !== null,

    /** Open or refresh the single picker with new rooms/hint. */
    open(next: DragRoomPickerRequest) {
      settled = false;
      submitting = false;
      request = next;
    },

    /** Move finished (success or restore) — drop the picker. */
    settle() {
      settled = true;
      submitting = false;
      request = null;
    },

    async confirm(servicePointId: number): Promise<boolean> {
      if (settled || submitting || !request) return false;
      const current = request;
      submitting = true;
      try {
        await current.onConfirm(servicePointId);
        return true;
      } finally {
        submitting = false;
      }
    },

    cancel(): boolean {
      if (settled || submitting || !request) return false;
      const onCancel = request.onCancel;
      settled = true;
      request = null;
      onCancel();
      return true;
    },
  };
}

export type DragRoomPickerController = ReturnType<
  typeof createDragRoomPickerController
>;
