/**
 * Frontend PR 4 — safe, user-facing translations of the prescription
 * service's stable error codes.
 *
 * Why this lives in its own module
 * ----------------------------------------------------------------------
 * The backend's `PrescriptionServiceError.code` is a stable contract:
 * tests on both sides assert against it. The UI must NEVER show raw
 * error strings or stack frames to the user — only this dictionary,
 * keyed by code.
 *
 * If a new code shows up that isn't mapped here, `messageForCode`
 * returns a generic "Something went wrong" sentence instead of the
 * raw `error` field from the API response (which can leak SQL state,
 * field names, etc.).
 *
 * Keep the wording short, decluttered, and supportive — these are
 * surfaced inline below form fields and at the top of the page, so
 * paragraphs are unwelcome.
 */

import { PrescriptionsApiError } from "@/services/prescriptionsApi";

/** Field-scoped error mapping — for inline form messages. */
export type PrescriptionErrorField =
  | "countryCode"
  | "patientId"
  | "animalId"
  | "prescriptionType"
  | "recurrenceType"
  | "clinicalContext"
  | "cancellationReason"
  | "expiresAt"
  | "medicationCode"
  | "medicationCodeSystem"
  | "medicationName"
  | "prescribedQuantity"
  | "unit"
  | "pharmacyTenantId"
  | "_form";

interface PrescriptionErrorEntry {
  message: string;
  /**
   * Which form field this code most naturally belongs to. `"_form"`
   * means it's a top-level / page-level error (auth, status,
   * tenant, etc.).
   */
  field: PrescriptionErrorField;
}

const ERROR_MESSAGES: Record<string, PrescriptionErrorEntry> = {
  // ---- create-draft validation ----
  role_cannot_prescribe: {
    message: "Your account is not allowed to create prescriptions.",
    field: "_form",
  },
  invalid_country_code: {
    message: "Please choose a valid country code.",
    field: "countryCode",
  },
  invalid_patient_id: {
    message: "Please select a valid patient.",
    field: "patientId",
  },
  invalid_animal_id: {
    message: "Please select a valid animal.",
    field: "animalId",
  },
  vet_requires_animal: {
    message: "Veterinary prescriptions require an animal.",
    field: "animalId",
  },
  non_vet_with_animal: {
    message: "Only veterinarians can prescribe for an animal.",
    field: "animalId",
  },
  invalid_prescription_type: {
    message: "Please choose a prescription type.",
    field: "prescriptionType",
  },
  invalid_recurrence_type: {
    message: "Please choose how this prescription should recur.",
    field: "recurrenceType",
  },
  invalid_clinical_context: {
    message: "Clinical context must be plain text.",
    field: "clinicalContext",
  },

  // ---- patch / cancel validation ----
  invalid_cancellation_reason: {
    message: "Please give a short reason for cancelling this draft.",
    field: "cancellationReason",
  },
  invalid_expires_at: {
    message: "Please enter a valid expiry date.",
    field: "expiresAt",
  },
  invalid_prescription_id: {
    message: "This prescription link is invalid.",
    field: "_form",
  },

  // ---- editable / lifecycle ----
  prescription_not_found: {
    message: "This prescription is no longer available.",
    field: "_form",
  },
  prescription_not_editable: {
    message:
      "This prescription has already moved past the draft stage and can no longer be edited.",
    field: "_form",
  },
  invalid_status_transition: {
    message:
      "This prescription has already moved past the draft stage and can no longer be edited.",
    field: "_form",
  },
  concurrent_status_change: {
    message:
      "Someone else has just updated this prescription. Please reload to see the latest version.",
    field: "_form",
  },

  // ---- auth / tenant / workspace ----
  missing_actor: {
    message: "Please sign in again to continue.",
    field: "_form",
  },
  missing_active_context: {
    message:
      "Please pick the workspace you want to prescribe from before continuing.",
    field: "_form",
  },
  tenant_mismatch: {
    message:
      "This prescription belongs to a different workspace. Switch workspaces to continue.",
    field: "_form",
  },
  not_prescriber: {
    message:
      "Only the originating prescriber can edit this draft.",
    field: "_form",
  },

  // ---- add-item validation ----
  invalid_body: {
    message: "Some required fields are missing.",
    field: "_form",
  },
  invalid_json: {
    message: "Something went wrong sending this request. Please try again.",
    field: "_form",
  },
  invalid_medication_code: {
    message: "Please provide a medication code.",
    field: "medicationCode",
  },
  invalid_medication_code_system: {
    message: "Please choose a medication coding system.",
    field: "medicationCodeSystem",
  },
  invalid_medication_name: {
    message: "Please provide the medication name.",
    field: "medicationName",
  },
  invalid_prescribed_quantity: {
    message: "Quantity must be a number greater than zero.",
    field: "prescribedQuantity",
  },
  invalid_unit: {
    message: "Please choose a unit (for example tablet, ml).",
    field: "unit",
  },

  // ---- validate / sign transitions ----
  no_items_to_validate: {
    message: "Please add at least one medication before validating.",
    field: "_form",
  },
  no_items_to_sign: {
    message:
      "This prescription has no medications to sign. Please add at least one before signing.",
    field: "_form",
  },

  // ---- route-to-pharmacy ----
  invalid_pharmacy_tenant_id: {
    message: "Please choose a valid pharmacy.",
    field: "pharmacyTenantId",
  },
  no_pharmacy_selected: {
    message:
      "Please choose a pharmacy. You haven't set a default pharmacy yet.",
    field: "pharmacyTenantId",
  },
  invalid_target_pharmacy: {
    message:
      "That pharmacy is not available right now. Please choose another one.",
    field: "pharmacyTenantId",
  },
  already_routed_to_pharmacy: {
    message: "This prescription has already been sent to that pharmacy.",
    field: "_form",
  },
  already_accepted_elsewhere: {
    message:
      "This prescription has already been accepted by another pharmacy and can no longer be re-routed.",
    field: "_form",
  },
  prescription_not_signed: {
    message:
      "This prescription must be signed by the doctor before it can be sent to a pharmacy.",
    field: "_form",
  },
  role_cannot_route: {
    message: "Only the patient on the prescription can send it to a pharmacy.",
    field: "_form",
  },
  not_patient_of_prescription: {
    message: "Only the patient on the prescription can send it to a pharmacy.",
    field: "_form",
  },

  // ---- forward-compat: codes the service throws elsewhere that
  //      can land on the doctor's screen via shared error rendering ----
  missing_consumption_inputs: {
    message:
      "Some adherence information is missing. Please review the prescription before continuing.",
    field: "_form",
  },
};

const GENERIC_FALLBACK = "Something went wrong. Please try again.";

/**
 * Look up the user-facing message for a stable backend code. Always
 * returns *something* — never the raw API error string.
 */
export function messageForCode(code: string | null | undefined): string {
  if (!code) return GENERIC_FALLBACK;
  return ERROR_MESSAGES[code]?.message ?? GENERIC_FALLBACK;
}

export function fieldForCode(
  code: string | null | undefined,
): PrescriptionErrorField {
  if (!code) return "_form";
  return ERROR_MESSAGES[code]?.field ?? "_form";
}

/**
 * Build a `{ field → message }` map from a single API error. The
 * common case is one entry — multi-field server errors are folded
 * under `_form`.
 */
export function fieldErrorsFromApiError(
  err: unknown,
): Record<PrescriptionErrorField, string | undefined> {
  const out: Record<PrescriptionErrorField, string | undefined> = {
    _form: undefined,
    countryCode: undefined,
    patientId: undefined,
    animalId: undefined,
    prescriptionType: undefined,
    recurrenceType: undefined,
    clinicalContext: undefined,
    cancellationReason: undefined,
    expiresAt: undefined,
    medicationCode: undefined,
    medicationCodeSystem: undefined,
    medicationName: undefined,
    prescribedQuantity: undefined,
    unit: undefined,
    pharmacyTenantId: undefined,
  };
  if (err instanceof PrescriptionsApiError) {
    const field = fieldForCode(err.code);
    out[field] = messageForCode(err.code);
    return out;
  }
  out._form = GENERIC_FALLBACK;
  return out;
}

/**
 * Convenience: one-liner top-of-page banner copy. If the error is a
 * mapped `PrescriptionsApiError`, return its mapped message; otherwise
 * fall back to the generic copy.
 */
export function pageErrorMessage(err: unknown): string {
  if (err instanceof PrescriptionsApiError) return messageForCode(err.code);
  return GENERIC_FALLBACK;
}
