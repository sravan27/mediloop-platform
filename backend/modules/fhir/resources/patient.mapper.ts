export type MediloopPatientInput = {
  id: string;
  tenantId?: string;
  firstName: string;
  lastName: string;
  birthDate?: string;
  gender?: "male" | "female" | "other" | "unknown";
  email?: string;
  phone?: string;
};

export function toFhirPatient(input: MediloopPatientInput) {
  return {
    resourceType: "Patient" as const,
    active: true,
    meta: {
      tag: [
        ...(input.tenantId
          ? [{ system: "https://mediloop.com/fhir/tags/tenant-id", code: input.tenantId }]
          : []),
        { system: "https://mediloop.com/fhir/tags/source", code: "mediloop" },
      ],
    },
    identifier: [
      {
        system: "https://mediloop.com/ids/patient",
        value: input.id,
      },
    ],
    name: [
      {
        use: "official" as const,
        family: input.lastName,
        given: [input.firstName],
      },
    ],
    ...(input.birthDate ? { birthDate: input.birthDate } : {}),
    ...(input.gender ? { gender: input.gender } : {}),
    telecom: [
      ...(input.email ? [{ system: "email" as const, value: input.email }] : []),
      ...(input.phone ? [{ system: "phone" as const, value: input.phone }] : []),
    ],
  };
}
