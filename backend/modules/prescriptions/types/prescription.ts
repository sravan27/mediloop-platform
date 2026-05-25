import type { StructuredDosage } from "../dosage/structuredDosage.ts";
import type {
  CountryCode,
  Jurisdiction,
  MedicationCodeSystem,
  OfficialSubmissionStatus,
  OfficialSystemStatus,
  PrescriberType,
  PrescriptionItemFulfilmentStatus,
  PrescriptionRecurrenceType,
  PrescriptionSecurityLevel,
  PrescriptionStatus,
  PrescriptionType,
  SecurePrescriptionControlStatus,
} from "./statuses.ts";

/**
 * Mirrors the `prescriptions` table (migration_059_prescriptions.sql).
 *
 * Service-layer return shape — fields use camelCase TypeScript naming, but
 * database column names stay snake_case (the repository layer is responsible
 * for the mapping). All timestamps are ISO-8601 strings on the wire.
 */
export interface Prescription {
  id: string;
  countryCode: CountryCode;
  patientId: string;
  animalId: string | null;
  prescriberUserId: string;
  /**
   * Tenant under which the prescriber acted (Option C
   * `professional_tenant_id`). The corresponding SQL column was renamed
   * from `prescriber_tenant_id` to align with the convention shared by
   * `public.teleconsultations.professional_tenant_id` and the wider
   * Option C attribution model.
   */
  professionalTenantId: string;
  /**
   * Acting membership at row-creation time (Option C
   * `created_by_membership_id`). Nullable so legacy / system-issued
   * inserts that pre-date Phase 2 membership resolution still work.
   */
  createdByMembershipId: string | null;
  prescriberType: PrescriberType;
  prescriptionType: PrescriptionType;
  recurrenceType: PrescriptionRecurrenceType;
  status: PrescriptionStatus;
  secureControlStatus: SecurePrescriptionControlStatus;
  officialSystemStatus: OfficialSystemStatus;
  prescriptionSecurityLevel: PrescriptionSecurityLevel;
  jurisdiction: Jurisdiction;
  officialSubmissionStatus: OfficialSubmissionStatus;
  clinicalContext: string | null;
  officialPrescriptionId: string | null;
  officialPrescriptionQrPayloadRef: string | null;
  signedDocumentFileId: string | null;
  expiresAt: string | null;
  signedAt: string | null;
  cancelledAt: string | null;
  cancellationReason: string | null;
  createdAt: string;
  updatedAt: string;
  /** Populated on read APIs when auth.users.full_name is available. */
  patientDisplayName?: string | null;
  prescriberDisplayName?: string | null;
}

/**
 * Mirrors `prescription_items` (migration_060_prescription_items.sql).
 *
 * Numeric columns come back as JS numbers — Postgres NUMERIC(12,2) values
 * always fit safely in double precision at this scale; we'll switch to
 * decimal.js if/when we hit serialisation issues.
 */
export interface PrescriptionItem {
  id: string;
  prescriptionId: string;
  medicationCode: string;
  medicationCodeSystem: MedicationCodeSystem;
  medicationName: string;
  activeSubstance: string | null;
  dosageForm: string | null;
  strength: string | null;
  prescribedQuantity: number;
  unit: string;
  boxSize: number | null;
  doseAmount: number | null;
  doseUnit: string | null;
  frequencyPerDay: number | null;
  durationDays: number | null;
  route: string | null;
  substitutionAllowed: boolean;
  genericGroupCode: string | null;
  isControlledOrSecured: boolean;
  instructions: string | null;
  structuredDosage: StructuredDosage | null;
  createdAt: string;
}

/**
 * Mirrors `prescription_item_fulfilment_status` (migration_061).
 *
 * Maintained automatically by the pharmacy preparation services in later PRs.
 * The pair (fulfilled_quantity + remaining_quantity) must equal the parent
 * prescription_item.prescribed_quantity at all times.
 */
export interface PrescriptionItemFulfilment {
  id: string;
  prescriptionItemId: string;
  fulfilledQuantity: number;
  remainingQuantity: number;
  status: PrescriptionItemFulfilmentStatus;
  lastOrderId: string | null;
  createdAt: string;
  updatedAt: string;
}

// ---------------------------------------------------------------------------
// Input shapes for service-layer commands (later PRs will use these).
// Keeping them next to the domain types so all prescription consumers can
// import from a single barrel.
// ---------------------------------------------------------------------------

export interface CreatePrescriptionDraftInput {
  countryCode: CountryCode;
  patientId: string;
  animalId?: string | null;
  prescriberUserId: string;
  professionalTenantId: string;
  createdByMembershipId?: string | null;
  prescriberType: PrescriberType;
  prescriptionType: PrescriptionType;
  recurrenceType: PrescriptionRecurrenceType;
  clinicalContext?: string | null;
}

export interface AddPrescriptionItemInput {
  prescriptionId: string;
  medicationCode: string;
  medicationCodeSystem: MedicationCodeSystem;
  medicationName: string;
  activeSubstance?: string | null;
  dosageForm?: string | null;
  strength?: string | null;
  prescribedQuantity: number;
  unit: string;
  boxSize?: number | null;
  doseAmount?: number | null;
  doseUnit?: string | null;
  frequencyPerDay?: number | null;
  durationDays?: number | null;
  route?: string | null;
  substitutionAllowed?: boolean;
  genericGroupCode?: string | null;
  isControlledOrSecured?: boolean;
  instructions?: string | null;
  structuredDosage?: StructuredDosage | null;
}

/** PATCH /api/prescriptions/:prescriptionId/items/:itemId (draft only). */
export interface UpdatePrescriptionItemPatch {
  prescribedQuantity?: number;
  unit?: string;
  instructions?: string | null;
  structuredDosage?: StructuredDosage | null;
  doseAmount?: number | null;
  doseUnit?: string | null;
  frequencyPerDay?: number | null;
  durationDays?: number | null;
  route?: string | null;
}

/**
 * Field-level patch used by `PrescriptionRepository.updateDraft` and the
 * service-layer PATCH route. Every key is optional; only present keys are
 * written. State guards (e.g. "only updatable while in draft status") live
 * in the service, not in the repository.
 */
export interface UpdatePrescriptionDraftPatch {
  clinicalContext?: string | null;
  expiresAt?: string | null;
  prescriptionType?: PrescriptionType;
  recurrenceType?: PrescriptionRecurrenceType;
  cancellationReason?: string | null;
  cancelledAt?: string | null;
  status?: PrescriptionStatus;
}
