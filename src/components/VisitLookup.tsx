import { useEffect, useState, type ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import type { GetPatientVisitDetailedResponse } from '@models/patient';
import { LookUpVisitByID, LookUpVisitBySerial } from '@requests/patient';
import { getApiErrorStatus } from '@utils/apiErrors';
import { isVisitUrlValue } from '@utils/visitPaths';
import { VisitLookupError } from './VisitLookupError';

type LookupState =
  | { status: 'loading' }
  | { status: 'found'; visit: GetPatientVisitDetailedResponse }
  | { status: 'notFound' }
  | { status: 'loadError' };

interface VisitLookupProps {
  /** Whether `value` is a visit serial or an internal visit id. */
  by: 'serial' | 'id';
  /** The raw URL value. */
  value: string | undefined;
  children: (visit: GetPatientVisitDetailedResponse) => ReactNode;
}

/**
 * Finds the visit named by the URL and renders `children` only once it is found.
 * Keyed by the URL value, so nothing from the previous visit survives a URL change.
 */
export function VisitLookup(props: VisitLookupProps) {
  return <KeyedVisitLookup key={`${props.by}:${props.value}`} {...props} />;
}

function KeyedVisitLookup({ by, value, children }: VisitLookupProps) {
  const { t } = useTranslation();
  const [state, setState] = useState<LookupState>(
    isVisitUrlValue(value) ? { status: 'loading' } : { status: 'notFound' },
  );

  useEffect(() => {
    if (!isVisitUrlValue(value)) return;
    let cancelled = false;
    const request = by === 'serial' ? LookUpVisitBySerial(value) : LookUpVisitByID(value);
    request
      .then((visit) => {
        if (cancelled) return;
        setState(visit?.id > 0 ? { status: 'found', visit } : { status: 'loadError' });
      })
      .catch((error) => {
        if (cancelled) return;
        const httpStatus = getApiErrorStatus(error);
        setState({ status: httpStatus === 400 || httpStatus === 404 ? 'notFound' : 'loadError' });
      });
    return () => {
      cancelled = true;
    };
  }, [by, value]);

  if (state.status === 'found') {
    return <>{children(state.visit)}</>;
  }
  if (state.status === 'loading') {
    return (
      <div role="status" className="flex flex-col items-center justify-center gap-3 py-24 text-[#5C6B80]">
        <div className="h-8 w-8 animate-spin rounded-full border-2 border-[#0B57D0] border-t-transparent" />
        <span className="text-sm">{t('patient.loadingVisitDetails')}</span>
      </div>
    );
  }
  return <VisitLookupError kind={state.status} />;
}
