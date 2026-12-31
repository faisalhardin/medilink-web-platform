import { AnamnesaData } from "./anamnesa";
import { CommonQueryParams } from "./common";
import { DiagnosisEntry } from "./diagnosis";
import { JourneyPoint } from "./journey";
import { CheckoutProduct } from "./product";
import { ProcedureEntry } from "./procedure";


export interface Patient {
  uuid: string;
  nik: string;
  name: string;
  place_of_birth: string;
  date_of_birth: string;
  address: string;
  sex: string;
  religion: string;
  phone_number: string;
  email: string;
  emergency_contact_name: string;
  emergency_contact_phone: string;
  emergency_contact_relationship: string;
  blood_type: string;
  occupation: string;
}

export interface RegisterPatient {
  name: string;
  nik: string;
  sex: string;
  date_of_birth: string;
  place_of_birth: string;
  religion: string;
  address: string;
  phone_number: string;
  occupation: string;
}

export interface GetPatientParam extends CommonQueryParams {
  patient_ids?: string;
  date_of_birth?: string;
  name?: string;
  phone_number?: string;
  institution_id?: number;
  nik?: string;
}

export interface GetPatientVisitDetailedResponse {
  id: number;
  /** Visit number shown to staff and used in visit links. API calls after the lookup use `id`. */
  visit_serial_number?: number | null;
  action: string;
  status: string;
  notes: string;
  name: string;
  sex: string;
  id_mst_institution: number;
  board_id: number;
  journey_point_id: string;
  create_time: string;
  update_time: string;
  service_point_name: string;
  service_point_id: number;
  service_point?: { id?: number; name?: string };
  column_update_time: number;
  patient_journeypoints: PatientVisitDetail[];
  patient: Patient;
  journey_point: JourneyPoint;
  product_cart: CheckoutProduct[];
  /** Ordered line items when API returns checkout snapshot; prefer over `product_cart` when present. */
  products?: CheckoutProduct[] | null;
  anamnesa?: AnamnesaData | null;
  diagnoses?: DiagnosisEntry[] | null;
  procedures?: ProcedureEntry[] | null;
}

export interface PatientVisit {
  id: number;
  /** Visit number shown to staff and used in visit links. API calls after the lookup use `id`. */
  visit_serial_number?: number | null;
  action: string;
  status: string;
  /** SATUSEHAT encounter sync state (SH-4). Not staff-writable visit.status. */
  encounter_sync_status?: string;
  notes: string;
  name: string;
  sex: string;
  board_id: number;
  id_mst_institution: number;
  journey_point_id: string;
  create_time: string;
  update_time: string;
  service_point_name: string;
  service_point_id?: number;
  service_point?: { id?: number; name?: string };
  column_update_time: number;
  patient: Patient;
  product_cart: CheckoutProduct[];
}

export interface PatientVisitDetailed extends PatientVisit {
  patient_journeypoints: PatientVisitDetail[];
  products: CheckoutProduct[];
}

export interface UpdatePatientVisitRequest {
  id: number;
  action?: string;
  status?: string;
  notes?: string;
  name?: string;
  sex?: string;
  id_mst_journey_board?: number;
  journey_point_id?: number;
  service_point_name?: string;
  service_point_id?: number;
  column_update_time?: number;
  patient?: Patient;
  product_cart?: CheckoutProduct[];
}

export interface PatientVisitDetail {
  id?: number;
  id_trx_patient_visit: number;
  name_mst_journey_point?: string;
  journey_point_id: string;
  notes: Record<string, any>;
  service_point_id?: number;
  /** Room name for this note from the visit detail API (faisalhardin/medilink#91). Stays optional. */
  service_point_name?: string;
  contributors?: string;
  create_time?: string;
}

export interface InsertPatientVisitPayload {
  patient_uuid: string;
  journey_point_id: string;
  notes: Record<string, any>;
  /** Set only after the create room picker confirms. Never send null. */
  service_point_id?: number;
}

export interface UpdatePatientVisitPayload {
  id: number;
  action?: string;
  status?: string;
  notes?: string;
  name?: string;
  sex?: string;
  id_mst_journey_board?: number;
  board_id?: number;
  journey_point_id?: string;
  service_point_id?: number;
  product_cart?: CheckoutProduct[];
}

export interface OrderProductRequest {
  visit_id: number;
  products?: CheckoutProduct[];
}

export interface ListOrderProductRequest {
  visit_product_id?: number;
  visit_id?: number;
}

export interface GetPatientVisitParam extends CommonQueryParams {
  visit_id?: number;
  journey_board_id?: number;
  patient_uuid?: string;
}

export interface PatientDetailComponentProps {
  patient_uuid?: string;
}

export interface PatientVisitsComponentProps extends GetPatientVisitParam {
  patient?: Patient;
  isInDrawer?: boolean;
}

export interface PatientVisitDetailComponentProps {
  initialVisit: GetPatientVisitDetailedResponse;
  isModal?: boolean;
}

export interface UpsertPatientVisitDetailParam {
  id?: number;
  id_trx_patient_visit: number;
  touchpoint_name?: string;
  name_mst_journey_point?: string;
  id_mst_journey_point: string;
  notes?: Record<string, any>;
  service_point_id?: number;
}

export interface PatientPageProps {
  journey_board_id?: number;

}