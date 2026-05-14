export class FhirClientError extends Error {
  constructor(
    message: string,
    public readonly status?: number,
    public readonly details?: unknown,
  ) {
    super(message);
    this.name = "FhirClientError";
  }
}

export class FhirConsentDeniedError extends Error {
  constructor(
    public readonly resourceType: string,
    public readonly purpose: string,
    public readonly patientId: string,
  ) {
    super(
      `FHIR consent denied for ${resourceType} / ${purpose} (patient: ${patientId})`,
    );
    this.name = "FhirConsentDeniedError";
  }
}
