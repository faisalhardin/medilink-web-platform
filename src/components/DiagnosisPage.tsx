import { useNavigate } from 'react-router-dom';
import { DiagnosisTabContent } from './DiagnosisTabContent';
import { PatientInfoDrawer } from './PatientInfoDrawer';
import { DiagnosisHistoryDrawer } from './DiagnosisHistoryDrawer';
import { useDrawer } from 'hooks/useDrawer';
import { GetPatientVisitDetailedResponse } from '@models/patient';
import { visitDetailPath } from '@utils/visitPaths';

interface DiagnosisPageProps {
  visit: GetPatientVisitDetailedResponse;
  /** The validated serial from the URL. */
  visitSerialNumber: string;
}

export const DiagnosisPageComponent = ({ visit, visitSerialNumber }: DiagnosisPageProps) => {
  const navigate = useNavigate();

  const { patient } = visit;
  const visitPath = visitDetailPath(visitSerialNumber);

  const patientInfoDrawer = useDrawer();
  const historyDrawer = useDrawer();

  return (
    <div className="flex-1 lg:p-6 min-h-screen bg-gray-50">
      <div className="bg-white rounded-lg shadow-sm">
        {/* Header */}
        <div className="flex items-center justify-between px-6 py-4 border-b border-gray-200">
          <div className="flex items-center gap-3">
            <button
              type="button"
              onClick={() => visitPath && navigate(visitPath)}
              className="flex items-center gap-1.5 text-sm text-gray-500 hover:text-gray-700 transition-colors"
            >
              <svg className="h-4 w-4" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M15 19l-7-7 7-7" />
              </svg>
              Kembali
            </button>
            <span className="text-gray-300">|</span>
            <div>
              <h1 className="text-lg font-semibold text-gray-900">Buat Diagnosa Baru</h1>
              {patient.name && (
                <p className="text-sm text-gray-500">{patient.name}</p>
              )}
            </div>
          </div>

          {/* Drawer trigger buttons */}
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={historyDrawer.openDrawer}
              className="flex items-center gap-2 rounded-md border border-gray-300 bg-white px-3 py-1.5 text-sm font-medium text-gray-600 shadow-sm hover:bg-gray-50 focus:outline-none focus:ring-2 focus:ring-blue-500"
            >
              <svg className="h-4 w-4" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                <path
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  strokeWidth={2}
                  d="M9 5H7a2 2 0 00-2 2v12a2 2 0 002 2h10a2 2 0 002-2V7a2 2 0 00-2-2h-2M9 5a2 2 0 002 2h2a2 2 0 002-2M9 5a2 2 0 012-2h2a2 2 0 012 2"
                />
              </svg>
              Riwayat Diagnosa
            </button>

            <button
              type="button"
              onClick={patientInfoDrawer.openDrawer}
              className="flex items-center gap-2 rounded-md border border-blue-600 bg-blue-600 px-3 py-1.5 text-sm font-medium text-white shadow-sm hover:bg-blue-700 focus:outline-none focus:ring-2 focus:ring-blue-500"
            >
              <svg className="h-4 w-4" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                <path
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  strokeWidth={2}
                  d="M16 7a4 4 0 11-8 0 4 4 0 018 0zM12 14a7 7 0 00-7 7h14a7 7 0 00-7-7z"
                />
              </svg>
              Info Pasien
            </button>
          </div>
        </div>

        {/* Form content */}
        <div className="px-6 py-6">
          <DiagnosisTabContent visitId={visit.id} patient={patient} />
        </div>
      </div>

      {/* Right-side drawers */}
      <PatientInfoDrawer
        isOpen={patientInfoDrawer.isOpen}
        onClose={patientInfoDrawer.closeDrawer}
        patient={patient}
      />

      <DiagnosisHistoryDrawer
        isOpen={historyDrawer.isOpen}
        onClose={historyDrawer.closeDrawer}
        patientUuid={patient.uuid ?? ''}
      />
    </div>
  );
};

export default DiagnosisPageComponent;
