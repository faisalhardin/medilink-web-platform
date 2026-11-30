export type ServicePointLocation = {
  sync_status: 'pending' | 'processing' | 'synced' | 'failed' | 'inactive';
  last_job_type: 'create' | 'update' | 'inactivate';
  failure_kind: 'needs_fixing' | 'retries_exhausted' | null;
  from_clear: boolean;
};

export type ServicePoint = {
  id: number;
  name: string;
  board_id: number;
  is_clinical: boolean;
  archived: boolean;
  journey_point_ids: string[];
  location: ServicePointLocation | null;
};

export type JourneyPointRooms = {
  picker_required: boolean;
  items: { id: number; name: string; is_clinical: boolean }[];
};

export type ServicePointErrorName =
  | 'name_required'
  | 'name_taken'
  | 'clearing'
  | 'room_has_open_visits'
  | 'cross_board'
  | 'room_required'
  | 'room_not_in_column'
  | 'insufficient_permissions';

export type RoomJourneyPoints = { journey_point_ids: string[] };
export type ColumnServicePoints = { service_point_ids: number[] };
export type ArchiveServicePointResult = { archived: true };
