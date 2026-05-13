export type MediloopOrganizationInput = {
  id: string;
  designation: string;
  type: "pharmacy" | "clinic" | "cabinet" | "hospital" | "laboratory" | "other";
  phone?: string;
  email?: string;
};

export function toFhirOrganization(input: MediloopOrganizationInput) {
  return {
    resourceType: "Organization" as const,
    active: true,
    identifier: [
      {
        system: "https://mediloop.com/ids/organization",
        value: input.id,
      },
    ],
    type: [
      {
        text: input.type,
      },
    ],
    name: input.designation,
    telecom: [
      ...(input.email ? [{ system: "email" as const, value: input.email }] : []),
      ...(input.phone ? [{ system: "phone" as const, value: input.phone }] : []),
    ],
  };
}
