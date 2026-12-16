import { useEffect, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import InstitutionProfileComponent from '@components/Institution';
import ProductOrderStatistics from '@components/ProductOrderStatistics';
import RoomsManageTab from '@components/RoomsManageTab';
import ContentCard from '@components/compensation/ContentCard';
import { GetInsitution } from '@requests/institution';
import { Institution as InstitutionModel } from '@models/institution';
import { getStorageUser } from '@utils/storage';
import { canManageRooms, hasPermission } from '@utils/permissions';
import { PERMISSIONS } from 'constants/permissions';
import { resolveInstitutionTab, type InstitutionTab } from '@utils/roomManageView';
import { isRoomClinicalSwitchEnabled } from '@utils/roomSyncBadge';

const Institution = () => {
  const { t } = useTranslation();
  const user = getStorageUser();
  const canViewStatistics = hasPermission(user, PERMISSIONS.product.statistics);
  const showRoomsManage = canManageRooms(user);
  const clinicalFeaturesEnabled = isRoomClinicalSwitchEnabled();
  const [searchParams, setSearchParams] = useSearchParams();
  const activeTab = resolveInstitutionTab(
    searchParams,
    showRoomsManage,
    clinicalFeaturesEnabled
  );
  const [institution, setInstitution] = useState<InstitutionModel | null>(null);
  const [isLoading, setIsLoading] = useState(true);

  useEffect(() => {
    GetInsitution()
      .then((response) => response.data)
      .then((data) => {
        setInstitution(data);
        setIsLoading(false);
      })
      .catch(() => setIsLoading(false));
  }, []);

  const selectTab = (tab: InstitutionTab) => {
    setSearchParams(
      (prev) => {
        const next = new URLSearchParams(prev);
        next.delete('room');
        if (tab === 'rooms') {
          next.set('tab', 'rooms');
        } else if (tab === 'satusehat' && clinicalFeaturesEnabled) {
          next.set('tab', 'satusehat');
        } else {
          next.delete('tab');
        }
        return next;
      },
      { replace: true }
    );
  };

  const tabs: InstitutionTab[] = clinicalFeaturesEnabled
    ? ['profile', 'rooms', 'satusehat']
    : ['profile', 'rooms'];

  const tabLabel = (tab: InstitutionTab) => {
    if (tab === 'profile') return t('institution.institutionProfile');
    if (tab === 'rooms') return t('rooms.tab');
    return t('servicePoint.satusehat_tab');
  };

  return (
    <div className="min-h-screen w-full flex-1 bg-[#F4F8FF] px-5 py-5 sm:px-8">
      <div className="mx-auto max-w-5xl space-y-4">
        <div className="px-1 text-[13px]">
          <p className="text-[#0D1B2A]">{t('navigation.institution')}</p>
        </div>

        {canViewStatistics && (
          <ContentCard>
            <ProductOrderStatistics />
          </ContentCard>
        )}

        <ContentCard>
          <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
            <div className="min-w-0">
              <h1 className="text-2xl font-semibold leading-none tracking-[-0.03em] text-[#0D1B2A]">
                {isLoading ? t('common.loading') : institution?.name || t('navigation.institution')}
              </h1>
              <p className="mt-2 text-[13px] text-[#5C6B80]">
                {institution?.id || '—'}
                <span className="mx-2 text-[#C5D0E0]">/</span>
                {t('institution.staffMeta', {
                  used: institution?.staff_number ?? '—',
                  max: institution?.max_staff ?? '—',
                })}
              </p>
            </div>
          </div>

          {showRoomsManage && (
            <div
              className="mt-5 inline-flex rounded-full bg-[#F4F8FF] p-1"
              role="tablist"
              aria-label={t('institution.tabsLabel')}
            >
              {tabs.map((value) => {
                const active = activeTab === value;
                return (
                  <button
                    key={value}
                    type="button"
                    role="tab"
                    aria-selected={active}
                    onClick={() => selectTab(value)}
                    className={`h-9 rounded-full px-4 text-sm font-semibold outline-none focus-visible:ring-4 focus-visible:ring-[#0B57D0]/20 ${
                      active
                        ? 'bg-white text-[#0D1B2A] shadow-sm'
                        : 'text-[#5C6B80] hover:text-[#0D1B2A]'
                    }`}
                  >
                    {tabLabel(value)}
                  </button>
                );
              })}
            </div>
          )}

          {showRoomsManage && activeTab === 'rooms' ? (
            <div className="mt-6">
              <RoomsManageTab />
            </div>
          ) : showRoomsManage && clinicalFeaturesEnabled && activeTab === 'satusehat' ? (
            <div className="mt-6 rounded-[28px] border border-dashed border-[#D7E3F4] px-6 py-16 text-center text-[15px] text-[#5C6B80]">
              {t('servicePoint.satusehat_stub')}
            </div>
          ) : (
            <InstitutionProfileComponent institution={institution} isLoading={isLoading} />
          )}
        </ContentCard>
      </div>
    </div>
  );
};

export default Institution;
