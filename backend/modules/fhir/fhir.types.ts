export type FhirResource = {
  resourceType: string;
  id?: string;
  meta?: {
    tag?: Array<{ system: string; code: string }>;
    versionId?: string;
    lastUpdated?: string;
  };
  [key: string]: unknown;
};

export type FhirBundle<T extends FhirResource = FhirResource> = {
  resourceType: "Bundle";
  type: string;
  total?: number;
  entry?: Array<{ resource: T; fullUrl?: string }>;
};

export type FhirOperationOutcome = {
  resourceType: "OperationOutcome";
  issue: Array<{
    severity: "fatal" | "error" | "warning" | "information";
    code: string;
    diagnostics?: string;
  }>;
};
