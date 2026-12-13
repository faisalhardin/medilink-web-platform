import { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { useNavigate } from 'react-router-dom';
import { Institution as InstitutionModel } from '@models/institution';
import { listServicePoints } from '@requests/servicePoint';
import { canManageRooms } from '@utils/permissions';
import { getStorageUser } from '@utils/storage';
import { BuildingOffice2Icon } from '@heroicons/react/24/outline';

const ghostButton =
  'h-9 shrink-0 rounded-full bg-white px-4 text-sm font-semibold text-[#0B57D0] ring-1 ring-[#D7E3F4] hover:bg-[#E8F1FF] focus-visible:ring-4 focus-visible:ring-[#0B57D0]/20';

const InstitutionProfileComponent = ({
  institution,
  isLoading,
}: {
  institution: InstitutionModel | null;
  isLoading: boolean;
}) => {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const canCountRooms = canManageRooms(getStorageUser());
  const [activeRooms, setActiveRooms] = useState<number | null>(null);

  useEffect(() => {
    if (!canCountRooms) return;
    listServicePoints({ include_archived: false }, { skipErrorReport: true })
      .then((rooms) => setActiveRooms(rooms.filter((room) => !room.archived).length))
      .catch(() => setActiveRooms(null));
  }, [canCountRooms]);

  const handleManageProducts = () => {
    navigate('/inventory');
  };

  const handleEditInstitution = () => {
    console.log('Edit institution profile');
  };

  if (isLoading) {
    return (
      <div className="mt-6 flex items-center justify-center py-16" aria-busy="true">
        <div className="h-8 w-8 animate-spin rounded-full border-2 border-[#0B57D0] border-t-transparent" />
      </div>
    );
  }

  return (
    <div className="mt-6 space-y-6">
      <div className="flex items-start gap-4">
        <div className="flex h-14 w-14 shrink-0 items-center justify-center rounded-2xl bg-[#E8F1FF]">
          <BuildingOffice2Icon className="h-7 w-7 text-[#0B57D0]" aria-hidden="true" />
        </div>
        <div className="min-w-0">
          <h2 className="text-[15px] font-semibold tracking-[-0.01em] text-[#0D1B2A]">
            {t('institution.profileHeading')}
          </h2>
          <p className="mt-1 text-[13px] text-[#5C6B80]">{t('institution.profileLead')}</p>
        </div>
      </div>

      <dl className={`grid grid-cols-2 gap-4 ${canCountRooms ? 'sm:grid-cols-4' : 'sm:grid-cols-3'}`}>
        <div>
          <dt className="text-[13px] text-[#5C6B80]">{t('institution.fieldName')}</dt>
          <dd className="mt-1 text-[15px] font-semibold tabular-nums text-[#0D1B2A]">
            {institution?.name || '—'}
          </dd>
        </div>
        <div>
          <dt className="text-[13px] text-[#5C6B80]">{t('institution.fieldId')}</dt>
          <dd className="mt-1 text-[15px] font-semibold tabular-nums text-[#0D1B2A]">
            {institution?.id || '—'}
          </dd>
        </div>
        <div>
          <dt className="text-[13px] text-[#5C6B80]">{t('institution.fieldStaff')}</dt>
          <dd className="mt-1 text-[15px] font-semibold tabular-nums text-[#0D1B2A]">
            {institution?.staff_number ?? '—'} / {institution?.max_staff ?? '—'}
          </dd>
        </div>
        {canCountRooms && (
          <div>
            <dt className="text-[13px] text-[#5C6B80]">{t('institution.fieldRooms')}</dt>
            <dd className="mt-1 text-[15px] font-semibold tabular-nums text-[#0D1B2A]">
              {activeRooms ?? '—'}
            </dd>
          </div>
        )}
      </dl>

      <div className="flex flex-wrap gap-2">
        <button type="button" onClick={handleEditInstitution} className={ghostButton}>
          {t('institution.editInstitution')}
        </button>
        <button type="button" onClick={handleManageProducts} className={ghostButton}>
          {t('institution.manageProducts')}
        </button>
      </div>
    </div>
  );
};

export default InstitutionProfileComponent;
