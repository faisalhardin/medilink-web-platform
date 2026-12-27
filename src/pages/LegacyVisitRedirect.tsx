import { Navigate, useParams } from 'react-router-dom';
import { VisitLookup } from '@components/VisitLookup';
import { VisitLookupError } from '@components/VisitLookupError';

interface LegacyVisitRedirectProps {
  buildPath: (serial: number | null | undefined) => string | null;
}

/** Sends old `/patient-visit/<internal id>` links to the same visit's serial URL. Never renders the visit. */
export default function LegacyVisitRedirect({ buildPath }: LegacyVisitRedirectProps) {
  const { id } = useParams();

  return (
    <VisitLookup by="id" value={id}>
      {(visit) => {
        const path = buildPath(visit.visit_serial_number);
        return path ? <Navigate to={path} replace /> : <VisitLookupError kind="loadError" />;
      }}
    </VisitLookup>
  );
}
