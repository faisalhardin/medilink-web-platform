import { useEffect, useId, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import type { JourneyPointRoomItem } from '@utils/visitRoomMove';

export type VisitRoomPickerHint =
  | 'picker_required'
  | 'create_required'
  | 'room_not_in_column';

type Props = {
  rooms: JourneyPointRoomItem[];
  hint?: VisitRoomPickerHint;
  submitting?: boolean;
  embedded?: boolean;
  onCancel: () => void;
  onConfirm: (servicePointId: number) => void | Promise<void>;
};

const fieldsetClass = 'mt-4 space-y-1';
const roomRowClass =
  'flex cursor-pointer items-center gap-3 border-b border-[#E6EEF8] px-1 py-2.5 text-sm text-[#0D1B2A] hover:bg-[#F7FAFF] has-[:checked]:bg-[#E8F1FF]';
const radioClass =
  'h-4 w-4 border-[#D7E3F4] text-[#0B57D0] focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-[#0B57D0]/25';
const ghostButtonClass =
  'h-11 shrink-0 rounded-full bg-white px-4 text-sm font-semibold text-[#0B57D0] ring-1 ring-[#D7E3F4] hover:bg-[#E8F1FF] focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-[#0B57D0]/20 disabled:opacity-50';
const primaryButtonClass =
  'h-11 shrink-0 rounded-full bg-[#0B57D0] px-4 text-sm font-semibold text-white hover:bg-[#0847B0] focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-[#0B57D0]/25 disabled:cursor-not-allowed disabled:opacity-50';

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
  if (hint === 'create_required') {
    return t('servicePoint.create_required');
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
  const hintId = useId();
  const dialogRef = useRef<HTMLDivElement>(null);
  const [selectedId, setSelectedId] = useState<number | null>(null);
  const [busy, setBusy] = useState(false);
  const isSubmitting = submitting || busy;

  useEffect(() => {
    setSelectedId(null);
  }, [rooms]);

  useEffect(() => {
    const root = dialogRef.current;
    if (!root) return;

    const focusables = root.querySelectorAll<HTMLElement>(
      'button, [href], input, select, textarea, [tabindex]:not([tabindex="-1"])'
    );
    const firstRadio = root.querySelector<HTMLElement>('input[type="radio"]');
    (firstRadio ?? focusables[0])?.focus();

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
  const hintIsError = hint === 'room_not_in_column';

  const body = (
    <div
      ref={dialogRef}
      role="dialog"
      aria-modal={embedded ? undefined : true}
      aria-labelledby={titleId}
      aria-describedby={helper ? hintId : undefined}
      className={embedded ? 'w-full' : 'w-full max-w-md rounded-[28px] bg-white p-6 shadow-[0_24px_60px_rgba(13,27,42,0.16)]'}
      onClick={(event) => event.stopPropagation()}
    >
      <h2
        id={titleId}
        className="text-xl font-semibold tracking-[-0.02em] text-[#0D1B2A]"
      >
        {t('servicePoint.picker_title')}
      </h2>
      {helper ? (
        <p
          id={hintId}
          className={`mt-2 text-[13px] ${
            hintIsError ? 'text-[#9B2C2C]' : 'text-[#5C6B80]'
          }`}
        >
          {helper}
        </p>
      ) : null}
      <fieldset disabled={isSubmitting} className={fieldsetClass}>
        <legend className="sr-only">{t('servicePoint.picker_title')}</legend>
        {rooms.map((room) => (
          <label key={room.id} className={roomRowClass}>
            <input
              type="radio"
              name="visit-room-picker"
              className={radioClass}
              checked={selectedId === room.id}
              onChange={() => setSelectedId(room.id)}
            />
            <span className="text-[15px] font-semibold tracking-[-0.01em]">
              {room.name}
            </span>
          </label>
        ))}
      </fieldset>
      <div className="mt-5 flex justify-end gap-2">
        <button
          type="button"
          disabled={isSubmitting}
          onClick={onCancel}
          className={ghostButtonClass}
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
          className={primaryButtonClass}
        >
          {t('servicePoint.save')}
        </button>
      </div>
    </div>
  );

  if (embedded) return body;

  return (
    <div
      className="fixed inset-0 z-50 flex items-end justify-center bg-[#0D1B2A]/40 p-4 sm:items-center"
      role="presentation"
      onClick={() => {
        if (!isSubmitting) onCancel();
      }}
    >
      {body}
    </div>
  );
}
