export type JourneyBoard = {
    id: number;
    name: string;
}

export type Id = number | string;

export type JourneyPoint = {
    id: Id;
    name: string;
    position: number;
    board_id: number;
    is_owned?: boolean;
}

export type CreateJourneyPointRequest = {
    name: string;
    board_id: number;
}

export type ServicePoints = {
    id: Id;
    name: string;
    id_mst_journey_board: number;
    id_mst_institution: number;
}

export type PatientVisitTask = {
    id: Id;
    /** Visit number shown to staff and used in visit links. API calls after the lookup use `id`. */
    visit_serial_number?: number | null;
    columnId: Id;
    notes?: string;
    status?: string;
    /** SATUSEHAT encounter sync state (SH-4). Prefer over status for labels. */
    encounter_sync_status?: string;
    patient_name?: string;
    create_time?: string;
    update_time?: string;
    service_point_name?: string;
    service_point_id?: number;
    sex?: string;
    column_update_time: number;
  };
  

export interface RenameJourneyPointRequest {
    id: number;
    name: string;
}

export interface ArchiveJourneyPointRequest {
    id: number;
}