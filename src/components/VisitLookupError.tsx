import { useTranslation } from 'react-i18next';

interface VisitLookupErrorProps {
  kind: 'notFound' | 'loadError';
}

/** Shown in place of a visit that was not found or could not be loaded. */
export function VisitLookupError({ kind }: VisitLookupErrorProps) {
  const { t } = useTranslation();

  return (
    <div role="alert" className="flex flex-col items-center justify-center gap-2 px-4 py-24 text-center">
      <p className="text-lg font-semibold text-[#0D1B2A]">
        {kind === 'notFound' ? t('patient.visitNotFound') : t('patient.loadVisitDetailsFailed')}
      </p>
      <p className="max-w-sm text-sm text-[#5C6B80]">
        {kind === 'notFound' ? t('patient.visitNotFoundHint') : t('patient.loadVisitDetailsFailedHint')}
      </p>
    </div>
  );
}
