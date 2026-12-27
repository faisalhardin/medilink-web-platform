import { PatientVisitComponent } from '@components/PatientVisitDetail';
import { VisitLookup } from '@components/VisitLookup';
import { useRouteParams } from '../hooks/useRouteParams';

interface PatientVisitDetailPageProps {
  visitSerialNumber?: string;
  isModal?: boolean;
}

export default function PatientVisitDetailPage(props: PatientVisitDetailPageProps) {
  const { visitSerialNumber, isModal } = useRouteParams(props);

  return (
    <VisitLookup by="serial" value={visitSerialNumber}>
      {(visit) => <PatientVisitComponent initialVisit={visit} isModal={Boolean(isModal)} />}
    </VisitLookup>
  );
}
