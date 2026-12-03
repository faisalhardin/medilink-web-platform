import { useEffect, useId, useState } from 'react';
import { useTranslation } from 'react-i18next';

export type LinkSetOption = { id: string | number; label: string };

type Props = {
  open: boolean;
  title: string;
  options: LinkSetOption[];
  initialSelected: Array<string | number>;
  submitting: boolean;
  /** When true, Save is disabled (e.g. load failed — avoid empty replace-set). */
  saveDisabled?: boolean;
  error: string | null;
  onClose: () => void;
  onSave: (selected: Array<string | number>) => void;
};

function sameId(a: string | number, b: string | number): boolean {
  return String(a) === String(b);
}

/**
 * Checkbox multi-select for room↔column replace-set PUTs.
 * Tab moves focus, Space toggles, Esc closes.
 */
export default function LinkSetDialog({
  open,
  title,
  options,
  initialSelected,
  submitting,
  saveDisabled = false,
  error,
  onClose,
  onSave,
}: Props) {
  const { t } = useTranslation();
  const titleId = useId();
  const [selected, setSelected] = useState<Array<string | number>>(initialSelected);
  const cannotSave = submitting || saveDisabled;

  useEffect(() => {
    if (open) setSelected(initialSelected);
  }, [open, initialSelected]);

  useEffect(() => {
    if (!open) return;
    const onKey = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        event.preventDefault();
        if (!submitting) onClose();
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open, submitting, onClose]);

  if (!open) return null;

  const toggle = (id: string | number) => {
    setSelected((prev) =>
      prev.some((x) => sameId(x, id))
        ? prev.filter((x) => !sameId(x, id))
        : [...prev, id]
    );
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-gray-900/40 p-4"
      role="presentation"
      onClick={() => {
        if (!submitting) onClose();
      }}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby={titleId}
        className="w-full max-w-md rounded-xl border border-gray-200 bg-white p-6 shadow-lg"
        onClick={(event) => event.stopPropagation()}
      >
        <h2 id={titleId} className="text-lg font-semibold text-gray-900">
          {title}
        </h2>
        <fieldset
          disabled={cannotSave}
          className="mt-4 max-h-64 overflow-y-auto rounded-md border border-gray-200 p-2 disabled:opacity-60"
        >
          <legend className="sr-only">{title}</legend>
          {options.length === 0 ? (
            !saveDisabled && (
              <p className="px-2 py-1.5 text-sm text-gray-500">{t('servicePoint.linkEmpty')}</p>
            )
          ) : (
            <ul className="list-none space-y-1">
              {options.map((option) => {
                const checked = selected.some((x) => sameId(x, option.id));
                return (
                  <li key={String(option.id)}>
                    <label className="flex cursor-pointer items-center gap-2 rounded px-2 py-1.5 text-sm text-gray-900 hover:bg-gray-50 focus-within:bg-gray-50">
                      <input
                        type="checkbox"
                        className="h-4 w-4 rounded border-gray-300 text-blue-600 focus:ring-2 focus:ring-blue-500"
                        checked={checked}
                        onChange={() => toggle(option.id)}
                      />
                      <span>{option.label}</span>
                    </label>
                  </li>
                );
              })}
            </ul>
          )}
        </fieldset>
        {error && <p className="mt-3 text-sm text-red-800">{error}</p>}
        <div className="mt-6 flex justify-end gap-2">
          <button
            type="button"
            disabled={submitting}
            onClick={onClose}
            className="rounded-lg border border-gray-300 px-3 py-1.5 text-sm font-medium text-gray-700 hover:bg-gray-50 disabled:opacity-50"
          >
            {t('servicePoint.cancel')}
          </button>
          <button
            type="button"
            disabled={cannotSave}
            onClick={() => onSave(selected)}
            className="rounded-lg bg-blue-600 px-3 py-1.5 text-sm font-medium text-white hover:bg-blue-700 disabled:opacity-50"
          >
            {t('servicePoint.save')}
          </button>
        </div>
      </div>
    </div>
  );
}
