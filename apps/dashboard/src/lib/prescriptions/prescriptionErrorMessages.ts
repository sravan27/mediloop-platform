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
  | "items"
  | "stockItemId"
  | "fulfilmentKind"
  | "patientChoice"
  | "quantity"
  | "rejectionReason"
  | "doseAction"
  | "doseNote"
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
  patient_not_accessible: {
    message:
      "This patient is not in your authorized panel. Search and select a linked patient.",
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
      "No default pharmacy is on file. Choose a pharmacy or set a default in Settings.",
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
    message:
      "Only the patient or the prescribing clinician can send this prescription to a pharmacy.",
    field: "_form",
  },
  not_patient_of_prescription: {
    message: "Only the patient on the prescription can send it to a pharmacy.",
    field: "_form",
  },
  not_prescriber_of_prescription: {
    message:
      "You can only send prescriptions that belong to your professional workspace.",
    field: "_form",
  },

  // ---------------------------------------------------------------
  // Frontend PR 6 — pharmacy operational write actions
  // ---------------------------------------------------------------
  //
  // The backend re-uses `invalid_inbox_status` for any "wrong state"
  // transition (accept / start-preparation / assemble / lock). We
  // surface a single safe message here; callers can override on a
  // per-action basis if they want clearer context.
  invalid_inbox_status: {
    message:
      "This prescription is not in a state that allows this action. Please reload and try again.",
    field: "_form",
  },
  inbox_not_found: {
    message: "This pharmacy inbox item could not be found.",
    field: "_form",
  },
  // `concurrent_status_change` is shared with the doctor-side draft
  // flow — the alias above (line 126) keeps the same friendly copy
  // for both audiences.
  prescription_not_in_signed_state: {
    message:
      "The prescription is no longer signed and cannot be accepted by this pharmacy.",
    field: "_form",
  },
  invalid_reason: {
    message: "Please write a short reason before rejecting.",
    field: "rejectionReason",
  },
  reason_too_long: {
    message:
      "The reason is too long — please shorten it to under 1,000 characters.",
    field: "rejectionReason",
  },

  // ---- FE-side aliases the spec mentions explicitly ----
  // The backend never emits these strings, but if a future refactor
  // ever does, the FE renders them with friendly, action-aware copy
  // rather than the generic `invalid_inbox_status` fallback.
  prescription_already_accepted: {
    message:
      "This prescription has already been accepted. Reload to see its current status.",
    field: "_form",
  },
  prescription_not_accepted: {
    message:
      "Please accept this prescription before starting preparation.",
    field: "_form",
  },
  prescription_not_in_preparing_state: {
    message:
      "Preparation must be in progress before assembling the basket or requesting payment.",
    field: "_form",
  },
  invalid_generic_substitution: {
    message:
      "The selected generic substitution is not valid for this prescription line.",
    field: "stockItemId",
  },

  // ---- Assemble-order validation ----
  // (`invalid_body` is shared with add-item — see above.)
  missing_prescription_items: {
    message:
      "Please make a fulfilment decision for every prescription item before assembling.",
    field: "items",
  },
  invalid_prescription_item_id: {
    message: "One of the prescription items is invalid. Please reload.",
    field: "items",
  },
  duplicate_prescription_item: {
    message: "Each prescription item can only appear once in the basket.",
    field: "items",
  },
  unknown_prescription_item: {
    message:
      "One of the basket lines refers to a prescription item that no longer exists. Please reload.",
    field: "items",
  },
  invalid_fulfilment_kind: {
    message:
      "Please choose how this item is being fulfilled (exact, generic, unavailable, or deferred).",
    field: "fulfilmentKind",
  },
  invalid_patient_choice: {
    message: "Please pick a valid patient option.",
    field: "patientChoice",
  },
  invalid_patient_choice_for_kind: {
    message:
      "The selected patient option is not valid for this fulfilment kind.",
    field: "patientChoice",
  },
  patient_choice_requires_partial_quantity: {
    message:
      "This patient option only applies to partial fulfilment (quantity below the prescribed amount).",
    field: "patientChoice",
  },
  invalid_quantity: {
    message: "Please enter a valid quantity (> 0 for exact / generic items).",
    field: "quantity",
  },
  quantity_exceeds_prescribed: {
    message: "The dispensed quantity cannot exceed the prescribed quantity.",
    field: "quantity",
  },
  stock_item_required_for_generic: {
    message: "Please pick a generic stock item to substitute with.",
    field: "stockItemId",
  },
  stock_item_not_in_pharmacy: {
    message:
      "The selected stock item does not belong to this pharmacy. Please reload.",
    field: "stockItemId",
  },
  stock_item_wrong_generic_group: {
    message:
      "The selected stock item is not in the same generic group as the prescribed medication.",
    field: "stockItemId",
  },
  no_generic_group_on_prescription_item: {
    message:
      "Generic substitution is not allowed for this prescription line.",
    field: "stockItemId",
  },
  stock_item_not_allowed: {
    message:
      "A stock item should not be supplied for this fulfilment kind.",
    field: "stockItemId",
  },
  dispensed_code_mismatch_for_exact: {
    message:
      "The dispensed medication code must match the prescribed code for exact fulfilment.",
    field: "_form",
  },
  invalid_money_field: {
    message: "Please enter a valid non-negative amount.",
    field: "_form",
  },
  order_locked_for_assembly: {
    message:
      "This basket has already been locked for payment and can no longer be re-assembled.",
    field: "_form",
  },
  concurrent_assembly: {
    message:
      "Another pharmacist started a basket for this prescription. Please reload.",
    field: "_form",
  },

  // ---- Lock-for-payment ----
  order_not_found: {
    message: "No assembled basket exists for this prescription yet.",
    field: "_form",
  },
  payment_session_missing: {
    message:
      "This order is awaiting payment but has no open session. Please ask the patient to request a new payment link.",
    field: "_form",
  },
  invalid_order_status: {
    message:
      "This order cannot be locked for payment in its current state. Please reload.",
    field: "_form",
  },
  no_priced_lines: {
    message:
      "This basket has no priced lines — nothing to charge. Please review the items.",
    field: "_form",
  },
  missing_price: {
    message:
      "At least one item has no price. Please set a unit price during assembly before requesting payment.",
    field: "_form",
  },
  invalid_total: {
    message:
      "The basket total is invalid. Please review item prices and reimbursement rates.",
    field: "_form",
  },
  concurrent_payment_request: {
    message:
      "A payment session is already in progress for this order. Please reload.",
    field: "_form",
  },
  insufficient_stock: {
    message:
      "Stock dropped below the requested quantity between assembly and payment. Please re-assemble the basket.",
    field: "_form",
  },
  no_stock_available: {
    message:
      "No stock batch can satisfy the requested quantity for one of the lines.",
    field: "_form",
  },
  stock_item_not_found: {
    message:
      "A stock item referenced by the basket is no longer available. Please re-assemble.",
    field: "_form",
  },
  prescription_item_missing: {
    message:
      "An order line refers to a prescription item that no longer exists. Please reload.",
    field: "_form",
  },
  payment_provider_error: {
    message:
      "The payment provider could not create a session. Please try again in a moment.",
    field: "_form",
  },

  // ---- Auth / context ----
  role_cannot_access_pharmacy_inbox: {
    message: "Your account is not allowed to access this pharmacy inbox.",
    field: "_form",
  },

  // ---------------------------------------------------------------
  // Frontend PR 7 — pharmacy packaging + delivery scan
  // ---------------------------------------------------------------
  //
  // Create + seal package
  // `order_not_found` / `invalid_order_status` are shared with the
  // PR 6 payment flow — see above for the friendly copy.
  package_already_exists: {
    message:
      "A package already exists for this order. Open the package page to seal or re-seal it.",
    field: "_form",
  },
  invalid_package_id: {
    message: "This package id is invalid. Please reload.",
    field: "_form",
  },
  package_not_found: {
    message: "This package could not be found.",
    field: "_form",
  },
  package_already_sealed: {
    message:
      "This package is already sealed and the current QR is still valid. Re-sealing is only allowed after the QR expires.",
    field: "_form",
  },
  delivery_missing_for_sealed_package: {
    message:
      "This sealed package has no delivery row attached. Please contact support to recover it.",
    field: "_form",
  },
  delivery_in_progress: {
    message:
      "The current delivery is already in progress and cannot be re-sealed. Please wait for it to complete or be returned.",
    field: "_form",
  },
  invalid_package_status: {
    message: "This package is not in a state that allows this action.",
    field: "_form",
  },
  package_vanished: {
    message:
      "This package no longer exists. Please reload and try again.",
    field: "_form",
  },
  invalid_token_ttl: {
    message: "The QR validity period must be a positive whole number of days.",
    field: "_form",
  },
  token_ttl_exceeds_cap: {
    message: "The QR validity period cannot exceed 30 days.",
    field: "_form",
  },
  role_cannot_package: {
    message:
      "Your account is not allowed to manage packages for this pharmacy.",
    field: "_form",
  },

  // ---- Delivery scan (driver-facing) ----
  invalid_provider_key: {
    message:
      "Invalid delivery-provider key. Please double-check the key supplied by your dispatch system.",
    field: "_form",
  },
  invalid_token: {
    message:
      "This QR token is not valid. Please rescan the package or ask the pharmacy to re-issue the QR.",
    field: "_form",
  },
  token_expired: {
    message:
      "This QR token has expired. Please ask the pharmacy to re-seal the package and issue a fresh QR.",
    field: "_form",
  },
  missing_token: {
    message: "Please scan or paste the QR token before submitting.",
    field: "_form",
  },
  missing_intent: {
    message: "Please pick a delivery action (pickup, deliver, or report failure).",
    field: "_form",
  },
  invalid_intent: {
    message: "The chosen delivery action is not recognised by the server.",
    field: "_form",
  },
  missing_failure_reason: {
    message:
      "Please pick a failure reason when reporting a failed delivery.",
    field: "_form",
  },
  // The scan service uses dynamic `delivery_<status>` codes for the
  // "already past pickup / delivered / failed / returned" cases.
  // Each of them is rendered with a clear, action-aware message.
  delivery_picked_up: {
    message:
      "This package has already been picked up. No further pickup scans are needed.",
    field: "_form",
  },
  delivery_in_transit: {
    message:
      "This package is in transit. The next valid scan is `deliver` or `fail`.",
    field: "_form",
  },
  delivery_delivered: {
    message:
      "This package has already been delivered. No further scans are needed.",
    field: "_form",
  },
  delivery_failed: {
    message:
      "This delivery is already marked as failed. Please contact the pharmacy if a new attempt is needed.",
    field: "_form",
  },
  delivery_returned_to_pharmacy: {
    message:
      "This package has been returned to the pharmacy. Please ask them to re-seal before re-attempting.",
    field: "_form",
  },

  // ---------------------------------------------------------------
  // Frontend PR 8 — recurring refill approval + plan lifecycle
  // ---------------------------------------------------------------
  //
  // Refill approve / reject (POST /api/refill-requests/:id/{approve,reject})
  invalid_request_id: {
    message: "This refill request id is invalid. Please reload.",
    field: "_form",
  },
  refill_request_not_found: {
    message:
      "This refill request was not found. It may have been resolved already — please refresh.",
    field: "_form",
  },
  invalid_request_status: {
    message:
      "This refill request is no longer awaiting a decision. Please refresh and try again.",
    field: "_form",
  },
  plan_not_active: {
    message:
      "The recurring plan is not active right now. Resume the plan first if you want to keep refills running.",
    field: "_form",
  },
  plan_refills_exhausted: {
    message:
      "All refills allowed by this plan have already been used.",
    field: "_form",
  },
  open_request_exists: {
    message:
      "You already have a refill request in progress for this plan. We will notify you when your prescriber has reviewed it.",
    field: "_form",
  },
  missing_rejection_reason: {
    message: "Please write a short reason for rejecting this refill.",
    field: "rejectionReason",
  },
  missing_pharmacy_tenant_id: {
    message:
      "No pharmacy is associated with this refill yet. The patient must set a preferred pharmacy or the refill must be routed before it can be approved.",
    field: "_form",
  },
  role_cannot_decide_refill: {
    message: "Only the prescribing doctor or veterinarian can decide refill requests.",
    field: "_form",
  },
  vet_required_for_animal: {
    message: "Only a veterinarian may decide refills for an animal prescription.",
    field: "_form",
  },
  doctor_required_for_human: {
    message: "Only a doctor may decide refills for a human prescription.",
    field: "_form",
  },
  plan_state_changed: {
    message:
      "The recurring plan changed state while approving the refill. Please refresh and try again.",
    field: "_form",
  },
  inbox_row_exists: {
    message:
      "This refill has already been forwarded to the pharmacy. No further approval is needed.",
    field: "_form",
  },

  // Plan lifecycle (pause / resume / end / cancel)
  invalid_plan_id: {
    message: "This plan id is invalid. Please reload.",
    field: "_form",
  },
  plan_not_found: {
    message:
      "This recurring plan was not found. It may have been removed — please refresh.",
    field: "_form",
  },
  invalid_plan_status: {
    message:
      "The plan can't make that transition from its current status. Please refresh and pick a valid action.",
    field: "_form",
  },
  role_cannot_recur: {
    message: "Only doctors and veterinarians can manage recurring plans.",
    field: "_form",
  },

  // ---- forward-compat: codes the service throws elsewhere that
  //      can land on the doctor's screen via shared error rendering ----
  missing_consumption_inputs: {
    message:
      "Some adherence information is missing. Please review the prescription before continuing.",
    field: "_form",
  },

  // ---------------------------------------------------------------
  // Frontend / Backend PR 9 — dose confirmation scaffold
  // ---------------------------------------------------------------
  //
  // Wording stays explicitly supportive: a dose log is patient
  // self-reported context, not a compliance audit. We never use
  // "non-compliant", "missed", "failed", or similar accusatory
  // framing here.
  role_cannot_log_dose: {
    message:
      "Only the patient can log how a dose went. Doctors and pharmacists view this as read-only.",
    field: "_form",
  },
  missing_plan_id: {
    message:
      "We couldn't tell which plan this log belongs to. Please reload and try again.",
    field: "_form",
  },
  invalid_action: {
    message: "Please pick how this dose went before saving.",
    field: "doseAction",
  },
  invalid_note: {
    message:
      "Your note can't be empty. Add a few words or leave the note field blank.",
    field: "doseNote",
  },
  invalid_scheduled_at: {
    message:
      "We couldn't read the scheduled time for this dose. Please reload and try again.",
    field: "_form",
  },
  invalid_confirmed_at: {
    message:
      "We couldn't read the confirmation time for this dose. Please reload and try again.",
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
    items: undefined,
    stockItemId: undefined,
    fulfilmentKind: undefined,
    patientChoice: undefined,
    quantity: undefined,
    rejectionReason: undefined,
    doseAction: undefined,
    doseNote: undefined,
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
