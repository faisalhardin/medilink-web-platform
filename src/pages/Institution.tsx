import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import InstitutionProfileComponent from '@components/Institution';
import ProductOrderStatistics from '@components/ProductOrderStatistics';
import RoomsManageTab from '@components/RoomsManageTab';
import FolderTab from '@components/FolderTab';
import { getStorageUser } from '@utils/storage';
import { canManageRooms, hasPermission } from '@utils/permissions';
import { PERMISSIONS } from 'constants/permissions';

type InstitutionTab = 'profile' | 'rooms';

const Institution = () => {
  const { t } = useTranslation();
  const user = getStorageUser();
  const canViewStatistics = hasPermission(user, PERMISSIONS.product.statistics);
  const showRoomsManage = canManageRooms(user);
  const [activeTab, setActiveTab] = useState<InstitutionTab>('profile');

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
            onClick={() => setActiveTab('profile')}
          />
          <FolderTab
            label={t('rooms.tab')}
            isActive={activeTab === 'rooms'}
            onClick={() => setActiveTab('rooms')}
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
