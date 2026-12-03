import { useEffect, useId, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import type { JourneyPointRoomItem } from '@utils/visitRoomMove';

export type VisitRoomPickerHint = 'picker_required' | 'room_not_in_column';

type Props = {
  rooms: JourneyPointRoomItem[];
  hint?: VisitRoomPickerHint;
  submitting?: boolean;
  embedded?: boolean;
  onCancel: () => void;
  onConfirm: (servicePointId: number) => void | Promise<void>;
};

function hintMessage(
  hint: VisitRoomPickerHint | undefined,
  t: (key: string) => string
): string | null {
  if (hint === 'room_not_in_column') {
    return t('servicePoint.room_not_in_column');
  }
  if (hint === 'picker_required') {
    return t('servicePoint.picker_required');
  }
  return null;
}

export function VisitRoomPickerModal({
  rooms,
  hint,
  submitting = false,
  embedded = false,
  onCancel,
  onConfirm,
}: Props) {
  const { t } = useTranslation();
  const titleId = useId();
  const dialogRef = useRef<HTMLDivElement>(null);
  const [selectedId, setSelectedId] = useState<number | null>(
    rooms[0]?.id ?? null
  );
  const [busy, setBusy] = useState(false);
  const isSubmitting = submitting || busy;

  useEffect(() => {
    setSelectedId(rooms[0]?.id ?? null);
  }, [rooms]);

  useEffect(() => {
    const root = dialogRef.current;
    if (!root) return;

    const focusables = root.querySelectorAll<HTMLElement>(
      'button, [href], input, select, textarea, [tabindex]:not([tabindex="-1"])'
    );
    focusables[0]?.focus();

    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        event.preventDefault();
        if (!isSubmitting) onCancel();
        return;
      }
      if (event.key !== 'Tab' || focusables.length === 0) return;
      const active = document.activeElement;
      const idx = Array.from(focusables).indexOf(active as HTMLElement);
      if (event.shiftKey && idx <= 0) {
        event.preventDefault();
        focusables[focusables.length - 1]?.focus();
      } else if (!event.shiftKey && idx >= focusables.length - 1) {
        event.preventDefault();
        focusables[0]?.focus();
      }
    };

    root.addEventListener('keydown', onKeyDown);
    return () => root.removeEventListener('keydown', onKeyDown);
  }, [isSubmitting, onCancel, rooms]);

  const helper = hintMessage(hint, t);
  const canConfirm = selectedId !== null && !isSubmitting;

  const body = (
    <div
      ref={dialogRef}
      role="dialog"
      aria-modal={embedded ? undefined : true}
      aria-labelledby={titleId}
      className={
        embedded
          ? 'w-full'
          : 'w-full max-w-md rounded-xl border border-gray-200 bg-white p-6 shadow-lg'
      }
      onClick={(event) => event.stopPropagation()}
    >
      <h2 id={titleId} className="text-base font-semibold text-gray-900">
        {t('servicePoint.picker_title')}
      </h2>
      {helper ? <p className="mt-2 text-sm text-amber-800">{helper}</p> : null}
      <fieldset disabled={isSubmitting} className="mt-4 space-y-2">
        {rooms.map((room) => (
          <label
            key={room.id}
            className="flex cursor-pointer items-center gap-2 rounded-lg border border-gray-200 px-3 py-2 text-sm hover:bg-gray-50 has-[:checked]:border-blue-400 has-[:checked]:bg-blue-50"
          >
            <input
              type="radio"
              name="visit-room-picker"
              className="h-4 w-4 border-gray-300 text-blue-600 focus:ring-2 focus:ring-blue-500"
              checked={selectedId === room.id}
              onChange={() => setSelectedId(room.id)}
            />
            <span className="font-medium text-gray-900">{room.name}</span>
          </label>
        ))}
      </fieldset>
      <div className="mt-5 flex justify-end gap-2">
        <button
          type="button"
          disabled={isSubmitting}
          onClick={onCancel}
          className="rounded-lg border border-gray-300 px-4 py-2 text-sm font-medium text-gray-700 hover:bg-gray-50 disabled:opacity-50"
        >
          {t('servicePoint.cancel')}
        </button>
        <button
          type="button"
          disabled={!canConfirm}
          onClick={() => {
            if (selectedId === null) return;
            void (async () => {
              setBusy(true);
              try {
                await onConfirm(selectedId);
              } finally {
                setBusy(false);
              }
            })();
          }}
          className="rounded-lg bg-blue-600 px-4 py-2 text-sm font-semibold text-white hover:bg-blue-700 disabled:cursor-not-allowed disabled:opacity-50"
        >
          {t('servicePoint.save')}
        </button>
      </div>
    </div>
  );

  if (embedded) return body;

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-gray-900/40 p-4"
      role="presentation"
      onClick={() => {
        if (!isSubmitting) onCancel();
      }}
    >
      {body}
    </div>
  );
}