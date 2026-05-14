/**
 * FHIR R4 `MedicationDispense` mapper.
 *
 * Used by the prescription-side `fhirMedicationDispenseHandler` to
 * mirror each PAID + DISPENSED `pharmacy_order_item` into HAPI FHIR.
 *
 * Backwards compatibility
 * -----------------------
 * The legacy fields `quantityText` and the no-Practitioner shape
 * remain accepted so older callers (and the pre-PR-7 mapper test)
 * keep working. The new PR-7 fields are STRICTLY ADDITIVE:
 *
 *   - `practitionerFhirId`
 *       Optional Practitioner performer. When present, the
 *       performer array becomes `[Organization, Practitioner]`.
 *       Absent -> Organization-only (still valid: performer is
 *       cardinality 1..*).
 *
 *   - `medicationCode: { system, code }`
 *       When supplied, the medicationCodeableConcept gets a
 *       `coding[]` entry. `display` is auto-populated from
 *       `medicationName` so downstream consumers don't have to
 *       cross-reference a code system to render a human-readable
 *       label.
 *
 *   - `quantity` (number) + optional `quantityUnit`
 *       New structured quantity path. The legacy `quantityText`
 *       path (value=1, unit=text) is kept for backwards compat.
 */

export type MediloopMedicationDispenseInput = {
  /**
   * The Mediloop identifier we want to anchor the FHIR resource on.
   * For PR 7 this is `pharmacy_order_item.id` (NOT `pharmacy_order.id`)
   * because we emit one MedicationDispense per dispensed line.
   */
  id: string;
  tenantId: string;
  patientFhirId: string;
  pharmacyOrganizationFhirId: string;
  /** Optional pharmacist Practitioner performer (PR 7). */
  practitionerFhirId?: string;
  /** Optional `authorizingPrescription` link. */
  medicationRequestFhirId?: string;
  medicationName: string;
  /** Optional structured coding (PR 7). When present we emit a
   *  single `coding[0]` entry with `display = medicationName`. */
  medicationCode?: { system: string; code: string };

  // Quantity (PR 7 structured path)
  quantity?: number;
  quantityUnit?: string;
  /** @deprecated Legacy text-only path: emits `value=1, unit=quantityText`.
   *  Prefer the structured `quantity` + optional `quantityUnit`. */
  quantityText?: string;

  whenHandedOver?: string;
};

export function toFhirMedicationDispense(input: MediloopMedicationDispenseInput) {
  const performer: Array<{ actor: { reference: string } }> = [
    {
      actor: {
        reference: `Organization/${input.pharmacyOrganizationFhirId}`,
      },
    },
  ];
  if (input.practitionerFhirId) {
    performer.push({
      actor: {
        reference: `Practitioner/${input.practitionerFhirId}`,
      },
    });
  }

  const medicationCodeableConcept: {
    text: string;
    coding?: Array<{ system: string; code: string; display?: string }>;
  } = { text: input.medicationName };
  if (input.medicationCode) {
    medicationCodeableConcept.coding = [
      {
        system: input.medicationCode.system,
        code: input.medicationCode.code,
        display: input.medicationName,
      },
    ];
  }

  // Quantity resolution. Order of precedence:
  //   1. quantity (+ optional quantityUnit) — new structured path
  //   2. quantityText                       — legacy fallback
  //   3. neither                            — omit `quantity`
  let quantity:
    | { value: number; unit?: string }
    | { value: 1; unit: string }
    | undefined;
  if (typeof input.quantity === "number") {
    quantity = input.quantityUnit
      ? { value: input.quantity, unit: input.quantityUnit }
      : { value: input.quantity };
  } else if (input.quantityText) {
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
