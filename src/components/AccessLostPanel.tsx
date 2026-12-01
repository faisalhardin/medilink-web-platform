import { useTranslation } from 'react-i18next';

type AccessLostPanelProps = {
  title?: string;
  message?: string;
  className?: string;
};

/** Reusable panel when a manage grant was revoked or never present server-side. */
export default function AccessLostPanel({
  title,
  message,
  className = '',
}: AccessLostPanelProps) {
  const { t } = useTranslation();
  const heading = title ?? t('accessLost.title');
  const body = message ?? t('accessLost.message');

  return (
    <div
      role="alert"
      className={`rounded-xl border border-amber-200 bg-amber-50 px-6 py-8 text-center ${className}`}
    >
      <div className="mx-auto mb-3 flex h-12 w-12 items-center justify-center rounded-full bg-amber-100">
        <svg
          className="h-6 w-6 text-amber-700"
          fill="none"
          stroke="currentColor"
          viewBox="0 0 24 24"
          aria-hidden="true"
        >
          <path
            strokeLinecap="round"
            strokeLinejoin="round"
            strokeWidth={2}
            d="M12 15v2m-6 4h12a2 2 0 002-2v-6a2 2 0 00-2-2H6a2 2 0 00-2 2v6a2 2 0 002 2zm10-10V7a4 4 0 00-8 0v4h8z"
          />
        </svg>
      </div>
      <h2 className="text-base font-semibold text-amber-900">{heading}</h2>
      <p className="mt-2 text-sm text-amber-800">{body}</p>
    </div>
  );
}
