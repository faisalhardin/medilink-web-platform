import { useRouteParams } from '../hooks/useRouteParams';
import { DiagnosisPageComponent } from '@components/DiagnosisPage';
import { VisitLookup } from '@components/VisitLookup';

interface DiagnosisPageProps {
  visitSerialNumber?: string;
}

export default function DiagnosisPage(props: DiagnosisPageProps) {
  const { visitSerialNumber } = useRouteParams(props);

  return (
    <VisitLookup by="serial" value={visitSerialNumber}>
      {(visit) => <DiagnosisPageComponent visit={visit} visitSerialNumber={visitSerialNumber} />}
    </VisitLookup>
  );
}
