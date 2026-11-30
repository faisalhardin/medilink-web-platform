import { useCallback, useEffect, useReducer } from 'react';
import { useSearchParams } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import AccessLostPanel from '@components/AccessLostPanel';
import { getServicePoint, listServicePoints } from '@requests/servicePoint';
import {
  classifyManageHttpError,
  reduceRoomManageView,
  type RoomManageView,
} from '@utils/roomManageView';

const initialView: RoomManageView = { status: 'loading' };

/**
 * Rooms manage shell (FE-2). List + 403/404 handling only — CRUD is FE-3.
 */
export default function RoomsManageTab() {
  const { t } = useTranslation();
  const [searchParams] = useSearchParams();
  const [view, dispatch] = useReducer(reduceRoomManageView, initialView);

  const loadList = useCallback(async () => {
    dispatch({ type: 'fetch_start' });
    try {
      const rooms = await listServicePoints({ include_archived: true });
      dispatch({ type: 'fetch_ok', rooms });
      return rooms;
    } catch (error) {
      dispatch({ type: 'http_error', kind: classifyManageHttpError(error) });
      return null;
    }
  }, []);

  useEffect(() => {
    let cancelled = false;

    (async () => {
      const rooms = await loadList();
      if (cancelled || rooms === null) return;

      const roomParam = searchParams.get('room');
      if (!roomParam) return;
      const roomId = Number(roomParam);
      if (!Number.isFinite(roomId) || roomId <= 0) return;

      try {
        await getServicePoint(roomId);
      } catch (error) {
        if (cancelled) return;
        const kind = classifyManageHttpError(error);
        if (kind === 'room_not_found') {
          dispatch({ type: 'http_error', kind, rooms });
          await loadList();
          return;
        }
        dispatch({ type: 'http_error', kind, rooms });
      }
    })();

    return () => {
      cancelled = true;
    };
  }, [loadList, searchParams]);

  if (view.status === 'loading') {
    return (
      <div className="flex items-center justify-center py-16">
        <div className="h-8 w-8 animate-spin rounded-full border-2 border-blue-600 border-t-transparent" />
      </div>
    );
  }

  if (view.status === 'access_lost') {
    return (
      <AccessLostPanel
        title={t('rooms.accessLostTitle')}
        message={t('rooms.accessLostMessage')}
      />
    );
  }

  if (view.status === 'error') {
    return (
      <div className="rounded-xl border border-red-200 bg-red-50 px-6 py-8 text-center text-sm text-red-800">
        {t('rooms.loadFailed')}
      </div>
    );
  }

  // ready
  return (
    <div className="space-y-4">
      {view.roomNotFound && (
        <div
          role="status"
          className="rounded-lg border border-amber-200 bg-amber-50 px-4 py-3 text-sm text-amber-900"
        >
          {t('rooms.notFound')}
        </div>
      )}
      {view.rooms.length === 0 ? (
        <p className="text-sm text-gray-500">{t('rooms.empty')}</p>
      ) : (
        <ul className="divide-y divide-gray-100 rounded-xl border border-gray-200 bg-white">
          {view.rooms.map((room) => (
            <li
              key={room.id}
              className="flex items-center justify-between gap-3 px-4 py-3 text-sm"
            >
              <span className="font-medium text-gray-900">{room.name}</span>
              <span className="flex items-center gap-2 text-xs text-gray-500">
                {room.archived && (
                  <span className="rounded bg-gray-100 px-2 py-0.5 text-gray-600">
                    {t('rooms.archived')}
                  </span>
                )}
                <span className="font-mono">#{room.id}</span>
              </span>
            </li>
          ))}
        </ul>
      )}
      {/* FE-3: create / rename / archive actions mount here */}
    </div>
  );
}
