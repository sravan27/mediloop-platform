export type MediloopObservationInput = {
  id: string;
  tenantId?: string;
  patientFhirId: string;
  codeText: string;
  value?: number;
  unit?: string;
  effectiveDateTime?: string;
  source?: "wearable" | "doctor" | "patient" | "device" | "lab";
};

export function toFhirObservation(input: MediloopObservationInput) {
  return {
    resourceType: "Observation" as const,
    status: "final" as const,
    meta: {
      tag: [
        ...(input.tenantId
          ? [{ system: "https://mediloop.com/fhir/tags/tenant-id", code: input.tenantId }]
          : []),
        { system: "https://mediloop.com/fhir/tags/source", code: input.source ?? "mediloop" },
      ],
    },
    identifier: [
      {
        system: "https://mediloop.com/ids/observation",
        value: input.id,
      },
    ],
    code: {
      text: input.codeText,
    },
    subject: {
      reference: `Patient/${input.patientFhirId}`,
    },
    effectiveDateTime: input.effectiveDateTime ?? new Date().toISOString(),
    ...(typeof input.value === "number"
      ? {
          valueQuantity: {
            value: input.value,
            ...(input.unit ? { unit: input.unit } : {}),
          },
        }
      : {}),
  };
}
