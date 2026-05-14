export type MedicationRequestStatus =
  | "active"
  | "on-hold"
  | "cancelled"
  | "completed"
  | "entered-in-error"
  | "stopped"
  | "draft"
  | "unknown";

export type MediloopMedicationRequestInput = {
  id: string;
  tenantId: string;
  patientFhirId: string;
  practitionerFhirId: string;
  medicationName: string;
  dosageText: string;
  reasonText?: string;
  authoredOn?: string;
  status?: MedicationRequestStatus;
};

export function toFhirMedicationRequest(input: MediloopMedicationRequestInput) {
  return {
    resourceType: "MedicationRequest" as const,
    status: input.status ?? "active",
    intent: "order" as const,
    meta: {
      tag: [
        { system: "https://mediloop.com/fhir/tags/tenant-id", code: input.tenantId },
        { system: "https://mediloop.com/fhir/tags/source", code: "mediloop" },
      ],
    },
    identifier: [
      {
        system: "https://mediloop.com/ids/prescription",
        value: input.id,
      },
    ],
    medicationCodeableConcept: {
      text: input.medicationName,
    },
    subject: {
      reference: `Patient/${input.patientFhirId}`,
    },
    requester: {
      reference: `Practitioner/${input.practitionerFhirId}`,
    },
    authoredOn: input.authoredOn ?? new Date().toISOString(),
    dosageInstruction: [
      {
        text: input.dosageText,
      },
    ],
    ...(input.reasonText
      ? {
          reasonCode: [
            {
              text: input.reasonText,
            },
          ],
        }
      : {}),
  };
}
