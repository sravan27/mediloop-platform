export type MediloopDocumentReferenceInput = {
  id: string;
  tenantId: string;
  patientFhirId: string;
  authorPractitionerFhirId?: string;
  title: string;
  contentType: string;
  fileUrl: string;
  documentTypeText: string;
};

export function toFhirDocumentReference(input: MediloopDocumentReferenceInput) {
  return {
    resourceType: "DocumentReference" as const,
    status: "current" as const,
    docStatus: "final" as const,
    meta: {
      tag: [
        { system: "https://mediloop.com/fhir/tags/tenant-id", code: input.tenantId },
        { system: "https://mediloop.com/fhir/tags/source", code: "mediloop" },
      ],
    },
    identifier: [
      {
        system: "https://mediloop.com/ids/document",
        value: input.id,
      },
    ],
    type: {
      text: input.documentTypeText,
    },
    subject: {
      reference: `Patient/${input.patientFhirId}`,
    },
    ...(input.authorPractitionerFhirId
      ? { author: [{ reference: `Practitioner/${input.authorPractitionerFhirId}` }] }
      : {}),
    date: new Date().toISOString(),
    content: [
      {
        attachment: {
          contentType: input.contentType,
          url: input.fileUrl,
          title: input.title,
        },
      },
    ],
  };
}
