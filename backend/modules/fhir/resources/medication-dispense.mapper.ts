export type MediloopMedicationDispenseInput = {
  id: string;
  tenantId: string;
  patientFhirId: string;
  pharmacyOrganizationFhirId: string;
  medicationRequestFhirId?: string;
  medicationName: string;
  quantityText?: string;
  whenHandedOver?: string;
};

export function toFhirMedicationDispense(input: MediloopMedicationDispenseInput) {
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
    performer: [
      {
        actor: {
          reference: `Organization/${input.pharmacyOrganizationFhirId}`,
        },
      },
    ],
    medicationCodeableConcept: {
      text: input.medicationName,
    },
    ...(input.medicationRequestFhirId
      ? { authorizingPrescription: [{ reference: `MedicationRequest/${input.medicationRequestFhirId}` }] }
      : {}),
    ...(input.quantityText ? { quantity: { value: 1, unit: input.quantityText } } : {}),
    ...(input.whenHandedOver ? { whenHandedOver: input.whenHandedOver } : {}),
  };
}
