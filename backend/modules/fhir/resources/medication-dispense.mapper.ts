/**
 * FHIR R4 `MedicationDispense` mapper.
 *
 * Extended in Phase 2 PR 7 (MedicationDispense mirror) to support:
 *
 *   - numeric `quantity.value` (the legacy `quantityText` field is
 *     kept for backward compat — existing callers/tests still work)
 *   - optional `quantityUnit` to round-trip "30 tablets"
 *   - optional `practitionerFhirId` so the performer list can carry
 *     both Organization (pharmacy) and Practitioner (dispenser)
 *     references when a mapping exists
 *   - optional coded `medicationCodeableConcept.coding[]` so a
 *     receiving FHIR system can pivot on CIP / ATC / internal codes
 *     instead of free-text search
 *
 * The mapper deliberately does NOT reach into the database or read
 * env — it is a pure transformation. The handler (`fhirMedicationDispenseHandler`)
 * owns all the lookups and policy decisions.
 */

export type MediloopMedicationDispenseCodeSystem =
  | "CIS"
  | "CIP"
  | "CIP13"
  | "ATC"
  | "UCD"
  | "LU_NATIONAL"
  | "internal";

/**
 * Mediloop-side code system value mapped to a FHIR `system` URI.
 *
 * Where a canonical OID/URL exists for the registry, we use it
 * (ATC → WHO). For the French CIP / CIS we use a Mediloop-namespaced
 * URI to make the source unambiguous on the receiving end without
 * pretending we own the ANSM OID. A future PR can swap these for
 * the official OIDs once the receiving FHIR server is configured
 * to recognise them.
 */
export const MEDICATION_CODE_SYSTEM_URIS: Record<
  MediloopMedicationDispenseCodeSystem,
  string
> = {
  CIS: "https://mediloop.com/fhir/CodeSystem/fr-cis",
  CIP: "https://mediloop.com/fhir/CodeSystem/fr-cip",
  CIP13: "https://mediloop.com/fhir/CodeSystem/fr-cip13",
  ATC: "http://www.whocc.no/atc",
  UCD: "https://mediloop.com/fhir/CodeSystem/fr-ucd",
  LU_NATIONAL: "https://mediloop.com/fhir/CodeSystem/lu-national",
  internal: "https://mediloop.com/fhir/CodeSystem/internal",
};

export type MediloopMedicationDispenseInput = {
  /** Mediloop-side identifier. PR 7 uses `pharmacy_order_item.id`
   *  so the same outbox replay PUTs the same FHIR resource. */
  id: string;
  tenantId: string;
  patientFhirId: string;
  /** Pharmacy `Organization` FHIR id. Required — a MedicationDispense
   *  without a performer Organization isn't meaningful for clinical
   *  audit. The handler skips the whole event with a warning when
   *  the mapping is missing. */
  pharmacyOrganizationFhirId: string;
  /** Optional dispensing practitioner. When present, added as an
   *  additional `performer` entry alongside the pharmacy Organization. */
  practitionerFhirId?: string;
  /** Optional MedicationRequest link. When the source prescription
   *  has been mirrored already, the handler supplies its FHIR id
   *  here; otherwise the dispense ships without the link and emits
   *  a warning (see PR 7 design doc). */
  medicationRequestFhirId?: string;
  /** Free-text display name. Always present. */
  medicationName: string;
  /** Optional coded representation. When present, `coding[]` is
   *  added to medicationCodeableConcept alongside `text`. */
  medicationCode?: {
    system: MediloopMedicationDispenseCodeSystem;
    code: string;
  };
  /** Preferred numeric quantity (e.g. 30). When set, takes precedence
   *  over `quantityText`. */
  quantity?: number;
  /** Optional unit string paired with `quantity` (e.g. "tablets").
   *  Ignored when `quantity` is absent. */
  quantityUnit?: string;
  /** LEGACY — kept so the original mapper test keeps passing.
   *  When `quantity` is not provided and `quantityText` is, we emit
   *  `{ value: 1, unit: quantityText }` exactly as before. */
  quantityText?: string;
  /** ISO timestamp the medication was handed to the patient. PR 7
   *  passes `pharmacy_order.paid_at`. */
  whenHandedOver?: string;
};

export function toFhirMedicationDispense(
  input: MediloopMedicationDispenseInput,
) {
  const medicationCodeableConcept: {
    text: string;
    coding?: Array<{ system: string; code: string; display?: string }>;
  } = {
    text: input.medicationName,
  };
  if (input.medicationCode) {
    medicationCodeableConcept.coding = [
      {
        system: MEDICATION_CODE_SYSTEM_URIS[input.medicationCode.system],
        code: input.medicationCode.code,
        display: input.medicationName,
      },
    ];
  }

  const performer: Array<{ actor: { reference: string } }> = [
    { actor: { reference: `Organization/${input.pharmacyOrganizationFhirId}` } },
  ];
  if (input.practitionerFhirId) {
    performer.push({
      actor: { reference: `Practitioner/${input.practitionerFhirId}` },
    });
  }

  let quantity: { value: number; unit?: string } | undefined;
  if (typeof input.quantity === "number" && Number.isFinite(input.quantity)) {
    quantity = input.quantityUnit
      ? { value: input.quantity, unit: input.quantityUnit }
      : { value: input.quantity };
  } else if (input.quantityText) {
    // Legacy shape preserved for callers that pre-dated the numeric
    // quantity. The receiving FHIR server gets free-text only.
    quantity = { value: 1, unit: input.quantityText };
  }

  return {
    resourceType: "MedicationDispense" as const,
    status: "completed" as const,
    meta: {
      tag: [
        { system: "https://mediloop.com/fhir/tags/tenant-id", code: input.tenantId },
        { system: "https://mediloop.com/fhir/tags/source", code: "mediloop" },
      ],
    },
    identifier: [
      {
        system: "https://mediloop.com/ids/medication-dispense",
        value: input.id,
      },
    ],
    subject: {
      reference: `Patient/${input.patientFhirId}`,
    },
    performer,
    medicationCodeableConcept,
    ...(input.medicationRequestFhirId
      ? {
        authorizingPrescription: [
          { reference: `MedicationRequest/${input.medicationRequestFhirId}` },
        ],
      }
      : {}),
    ...(quantity ? { quantity } : {}),
    ...(input.whenHandedOver ? { whenHandedOver: input.whenHandedOver } : {}),
  };
}
