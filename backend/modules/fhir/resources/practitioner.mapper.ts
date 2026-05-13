export type MediloopPractitionerInput = {
  id: string;
  firstName: string;
  lastName: string;
  email?: string;
  phone?: string;
  profession?: "doctor" | "pharmacist" | "nurse" | "other";
  nationalIdentifier?: string;
};

export function toFhirPractitioner(input: MediloopPractitionerInput) {
  return {
    resourceType: "Practitioner" as const,
    active: true,
    identifier: [
      {
        system: "https://mediloop.com/ids/practitioner",
        value: input.id,
      },
      ...(input.nationalIdentifier
        ? [{ system: "https://mediloop.com/ids/national-practitioner", value: input.nationalIdentifier }]
        : []),
    ],
    name: [
      {
        use: "official" as const,
        family: input.lastName,
        given: [input.firstName],
      },
    ],
    telecom: [
      ...(input.email ? [{ system: "email" as const, value: input.email }] : []),
      ...(input.phone ? [{ system: "phone" as const, value: input.phone }] : []),
    ],
    qualification: input.profession
      ? [
          {
            code: {
              text: input.profession,
            },
          },
        ]
      : [],
  };
}
