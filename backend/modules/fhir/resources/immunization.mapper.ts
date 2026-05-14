export type MediloopImmunizationInput = {
  id: string;
  tenantId: string;
  patientFhirId: string;
  vaccineName: string;
  occurrenceDateTime: string;
  lotNumber?: string;
  performerFhirId?: string;
};

export function toFhirImmunization(input: MediloopImmunizationInput) {
  return {
    resourceType: "Immunization" as const,
    status: "completed" as const,
    meta: {
      tag: [
        { system: "https://mediloop.com/fhir/tags/tenant-id", code: input.tenantId },
        { system: "https://mediloop.com/fhir/tags/source", code: "mediloop" },
      ],
    },
    identifier: [
      {
        system: "https://mediloop.com/ids/immunization",
        value: input.id,
      },
    ],
    vaccineCode: {
      text: input.vaccineName,
    },
    patient: {
      reference: `Patient/${input.patientFhirId}`,
    },
    occurrenceDateTime: input.occurrenceDateTime,
    ...(input.lotNumber ? { lotNumber: input.lotNumber } : {}),
    ...(input.performerFhirId
      ? {
          performer: [
            {
              actor: {
                reference: `Practitioner/${input.performerFhirId}`,
              },
            },
          ],
        }
      : {}),
  };
}
