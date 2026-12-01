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

const Institution = () => {
  const { t } = useTranslation();
  const user = getStorageUser();
  const canViewStatistics = hasPermission(user, PERMISSIONS.product.statistics);
  const showRoomsManage = canManageRooms(user);
  // Tab lives in the URL (?tab=rooms) so a reload keeps the active tab and
  // SATUSEHAT can add its own tab later without new state.
  const [searchParams, setSearchParams] = useSearchParams();
  const activeTab = resolveInstitutionTab(searchParams, showRoomsManage);

  const selectTab = (tab: InstitutionTab) => {
    setSearchParams(
      (prev) => {
        const next = new URLSearchParams(prev);
        if (tab === 'rooms') {
          next.set('tab', 'rooms');
        } else {
          // Drop the deep-link too, or ?room= would pull the user back to Rooms.
          next.delete('tab');
          next.delete('room');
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
        </div>
      )}

      {showRoomsManage && activeTab === 'rooms' ? (
        <div className="px-6 pb-6 pt-2">
          <RoomsManageTab />
        </div>
      ) : (
        <InstitutionProfileComponent />
      )}
    </div>
  );
};

export default Institution;
