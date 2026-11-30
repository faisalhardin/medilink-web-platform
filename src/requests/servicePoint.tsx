import authedClient from '@utils/apiClient';
import { JOURNEY_URL_PATH } from 'constants/constants';
import { PERMISSIONS } from 'constants/permissions';
import type {
  ArchiveServicePointResult,
  ColumnServicePoints,
  JourneyPointRooms,
  RoomJourneyPoints,
  ServicePoint,
} from '@models/servicePoint';
import { hasExplicitPermission } from '@utils/permissions';
import { getStorageUser } from '@utils/storage';

function data<T>(response: { data: { data: T } }): T {
  return response.data.data;
}

export type ListServicePointsParams = {
  board_id?: number;
  include_archived?: boolean;
  id?: number[];
  name?: string[];
};

export async function listServicePoints(
  params?: ListServicePointsParams
): Promise<ServicePoint[]> {
  const query: Record<string, unknown> = {};
  if (params?.board_id !== undefined) query.board_id = params.board_id;
  if (params?.id !== undefined) query.id = params.id;
  if (params?.name !== undefined) query.name = params.name;
  if (
    params?.include_archived === true &&
    hasExplicitPermission(getStorageUser(), PERMISSIONS.servicePoint.manage)
  ) {
    query.include_archived = true;
  }

  const response = await authedClient.get(`${JOURNEY_URL_PATH}/service-point`, {
    withCredentials: true,
    params: query,
  });
  return data(response);
}

export async function getServicePoint(id: number): Promise<ServicePoint> {
  const response = await authedClient.get(`${JOURNEY_URL_PATH}/service-point/${id}`, {
    withCredentials: true,
  });
  return data(response);
}

export async function createServicePoint(body: {
  name: string;
  board_id: number;
  is_clinical?: boolean;
}): Promise<ServicePoint> {
  const response = await authedClient.post(`${JOURNEY_URL_PATH}/service-point`, body, {
    withCredentials: true,
  });
  return data(response);
}

export async function patchServicePoint(
  id: number,
  body: { name?: string; is_clinical?: boolean }
): Promise<ServicePoint> {
  const response = await authedClient.patch(
    `${JOURNEY_URL_PATH}/service-point/${id}`,
    body,
    { withCredentials: true }
  );
  return data(response);
}

export async function archiveServicePoint(id: number): Promise<ArchiveServicePointResult> {
  const response = await authedClient.delete(`${JOURNEY_URL_PATH}/service-point/${id}`, {
    withCredentials: true,
  });
  return data(response);
}

export async function getRoomJourneyPoints(id: number): Promise<RoomJourneyPoints> {
  const response = await authedClient.get(
    `${JOURNEY_URL_PATH}/service-point/${id}/journey-points`,
    { withCredentials: true }
  );
  return data(response);
}

export async function putRoomJourneyPoints(
  id: number,
  journey_point_ids: string[]
): Promise<RoomJourneyPoints> {
  const response = await authedClient.put(
    `${JOURNEY_URL_PATH}/service-point/${id}/journey-points`,
    { journey_point_ids },
    { withCredentials: true }
  );
  return data(response);
}

export async function putJourneyPointRooms(
  pointShortId: string,
  service_point_ids: number[]
): Promise<ColumnServicePoints> {
  const response = await authedClient.put(
    `${JOURNEY_URL_PATH}/point/${pointShortId}/service-points`,
    { service_point_ids },
    { withCredentials: true }
  );
  return data(response);
}

export async function getJourneyPointRooms(
  pointShortId: string
): Promise<JourneyPointRooms> {
  const response = await authedClient.get(
    `${JOURNEY_URL_PATH}/point/${pointShortId}/service-points`,
    { withCredentials: true }
  );
  return data(response);
}
