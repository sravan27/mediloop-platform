import { assertEquals, assertRejects } from "https://deno.land/std@0.224.0/assert/mod.ts";
import { assertFhirConsent } from "../../../backend/modules/fhir/fhir.consent.ts";

Deno.test("Consent — patient self-access is always allowed", async () => {
  Deno.env.set("FHIR_CONSENT_REQUIRED", "true");
  Deno.env.set("FHIR_ENABLED", "true");
  Deno.env.set("HAPI_FHIR_BASE_URL", "http://localhost:8080/fhir");

  await assertFhirConsent({
    patientId: "patient-uuid-1",
    actorUserId: "patient-uuid-1",
    purpose: "patient_self_access",
    resourceType: "Patient",
  });
});

Deno.test("Consent — emergency access is allowed (with warning)", async () => {
  Deno.env.set("FHIR_CONSENT_REQUIRED", "true");
  Deno.env.set("FHIR_ENABLED", "true");
  Deno.env.set("HAPI_FHIR_BASE_URL", "http://localhost:8080/fhir");

  await assertFhirConsent({
    patientId: "patient-uuid-1",
    actorUserId: "doctor-uuid-1",
    purpose: "emergency_access",
    resourceType: "MedicationRequest",
  });
});

Deno.test("Consent — skipped when FHIR_CONSENT_REQUIRED is false", async () => {
  Deno.env.set("FHIR_CONSENT_REQUIRED", "false");
  Deno.env.set("FHIR_ENABLED", "true");
  Deno.env.set("HAPI_FHIR_BASE_URL", "http://localhost:8080/fhir");

  await assertFhirConsent({
    patientId: "patient-uuid-1",
    actorUserId: "random-actor",
    purpose: "prescription",
    resourceType: "MedicationRequest",
  });
});

Deno.test("Consent — prescription purpose allowed (placeholder grants all)", async () => {
  Deno.env.set("FHIR_CONSENT_REQUIRED", "true");
  Deno.env.set("FHIR_ENABLED", "true");
  Deno.env.set("HAPI_FHIR_BASE_URL", "http://localhost:8080/fhir");

  await assertFhirConsent({
    patientId: "patient-uuid-1",
    actorUserId: "doctor-uuid-1",
    tenantId: "tenant-uuid-1",
    purpose: "prescription",
    resourceType: "MedicationRequest",
  });
});
