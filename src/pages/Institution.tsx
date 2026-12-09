import { useSearchParams } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import InstitutionProfileComponent from '@components/Institution';
import ProductOrderStatistics from '@components/ProductOrderStatistics';
import RoomsManageTab from '@components/RoomsManageTab';
import FolderTab from '@components/FolderTab';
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
  // Tab lives in the URL (?tab=rooms|satusehat) so a reload keeps the active tab.
  const [searchParams, setSearchParams] = useSearchParams();
  const activeTab = resolveInstitutionTab(
    searchParams,
    showRoomsManage,
    clinicalFeaturesEnabled
  );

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

  return (
    <div className="w-full">
      {canViewStatistics && (
        <div className="px-6 pt-6">
          <ProductOrderStatistics />
        </div>
      )}

      {showRoomsManage && (
        <div className="flex gap-1 px-6 pt-4">
          <FolderTab
            label={t('institution.institutionProfile')}
            isActive={activeTab === 'profile'}
            onClick={() => selectTab('profile')}
          />
          <FolderTab
            label={t('rooms.tab')}
            isActive={activeTab === 'rooms'}
            onClick={() => selectTab('rooms')}
          />
          {clinicalFeaturesEnabled && (
            <FolderTab
              label={t('servicePoint.satusehat_tab')}
              isActive={activeTab === 'satusehat'}
              onClick={() => selectTab('satusehat')}
            />
          )}
        </div>
      )}

      {showRoomsManage && activeTab === 'rooms' ? (
        <div className="px-6 pb-6 pt-2">
          <RoomsManageTab />
        </div>
      ) : showRoomsManage && clinicalFeaturesEnabled && activeTab === 'satusehat' ? (
        <div className="px-6 pb-6 pt-2">
          <p className="rounded-xl border border-dashed border-gray-300 px-6 py-10 text-center text-sm text-gray-600">
            {t('servicePoint.satusehat_stub')}
          </p>
        </div>
      ) : (
        <InstitutionProfileComponent />
      )}
    </div>
  );
};

export default Institution;
