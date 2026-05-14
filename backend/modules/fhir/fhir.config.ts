import { FhirClient } from "./fhir.client.ts";

export interface FhirConfig {
  baseUrl: string;
  internalToken?: string;
  enabled: boolean;
  defaultVersion: string;
  auditEnabled: boolean;
  consentRequired: boolean;
}

export function loadFhirConfig(): FhirConfig {
  return {
    baseUrl: Deno.env.get("HAPI_FHIR_BASE_URL") ?? "http://localhost:8080/fhir",
    internalToken: Deno.env.get("HAPI_FHIR_INTERNAL_TOKEN"),
    enabled: Deno.env.get("FHIR_ENABLED") === "true",
    defaultVersion: Deno.env.get("FHIR_DEFAULT_VERSION") ?? "R4",
    auditEnabled: Deno.env.get("FHIR_AUDIT_ENABLED") === "true",
    consentRequired: Deno.env.get("FHIR_CONSENT_REQUIRED") === "true",
  };
}

let _client: FhirClient | null = null;

export function createFhirClient(): FhirClient {
  const config = loadFhirConfig();

  if (!config.enabled) {
    throw new Error("FHIR integration is disabled (FHIR_ENABLED != true)");
  }

  if (!config.baseUrl) {
    throw new Error("HAPI_FHIR_BASE_URL is required when FHIR is enabled");
  }

  if (!_client) {
    _client = new FhirClient(config.baseUrl, config.internalToken);
  }

  return _client;
}

export function resetFhirClient(): void {
  _client = null;
}
