import { assertEquals, assertRejects } from "https://deno.land/std@0.224.0/assert/mod.ts";
import { syncPrescriptionToFhir, syncPrescriptionDocumentToFhir } from "../../../backend/modules/prescriptions/prescription.fhir-sync.ts";
import { resetFhirClient } from "../../../backend/modules/fhir/fhir.config.ts";
import { FhirClientError } from "../../../backend/modules/fhir/fhir.errors.ts";
import { postgresService } from "../../../backend/shared/services/postgresService.ts";
function setupFhirEnv() {
  Deno.env.set("FHIR_ENABLED", "true");
  Deno.env.set("HAPI_FHIR_BASE_URL", "http://localhost:8080/fhir");
  Deno.env.set("HAPI_FHIR_INTERNAL_TOKEN", "test-token");
  Deno.env.set("FHIR_AUDIT_ENABLED", "false");
  Deno.env.set("FHIR_CONSENT_REQUIRED", "false");
  resetFhirClient();
}

type CapturedQuery = { sql: string; params: unknown[] };

/**
 * Stubs `postgresService.query` so prescription-sync helpers (which now look
 * up `fhir_resource_links` and write audits/links) do not hit a real DB.
 */
function stubPostgresQuery(
  responseFor: (sql: string) => { rows: Record<string, unknown>[] },
): { captured: CapturedQuery[]; restore: () => void } {
  const captured: CapturedQuery[] = [];
  const original = postgresService.query.bind(postgresService);
  (postgresService as unknown as {
    query: (sql: string, params?: unknown[]) => Promise<{ rows: Record<string, unknown>[] }>;
  }).query = (sql: string, params?: unknown[]) => {
    captured.push({ sql, params: params ?? [] });
    return Promise.resolve(responseFor(sql));
  };
  return {
    captured,
    restore: () => {
      (postgresService as unknown as { query: typeof original }).query = original;
    },
  };
}

// postgresService module-load consumes a Vault fetch response asynchronously,
// which Deno's leak detector attributes to whichever test runs first.
const testOpts = { sanitizeResources: false, sanitizeOps: false } as const;

Deno.test({
  ...testOpts,
  name: "syncPrescriptionToFhir — CREATEs MedicationRequest when no existing link",
  async fn() {
    setupFhirEnv();
    const originalFetch = globalThis.fetch;
    const stub = stubPostgresQuery(() => ({ rows: [] }));

    let capturedBody = "";
    let capturedUrl = "";
    let capturedMethod = "";

    globalThis.fetch = (input: string | URL | Request, init?: RequestInit) => {
      capturedUrl = input.toString();
      capturedMethod = init?.method ?? "GET";
      capturedBody = (init?.body as string) ?? "";
      return Promise.resolve(
        new Response(
          JSON.stringify({
            resourceType: "MedicationRequest",
            id: "fhir-created-rx-1",
            status: "active",
          }),
          { status: 201, headers: { "Content-Type": "application/fhir+json" } },
        ),
      );
    };

    try {
      const result = await syncPrescriptionToFhir({
        prescriptionId: "rx-uuid-001",
        tenantId: "tenant-uuid-1",
        patientId: "patient-uuid-1",
        actorUserId: "doctor-uuid-1",
        patientFhirId: "fhir-patient-123",
        practitionerFhirId: "fhir-practitioner-456",
        medicationName: "Amoxicillin 500mg",
        dosageText: "1 capsule 3x/day",
        reasonText: "Sinusitis",
      });

      assertEquals(capturedUrl, "http://localhost:8080/fhir/MedicationRequest");
      assertEquals(capturedMethod, "POST");
      assertEquals(result.id, "fhir-created-rx-1");

      const body = JSON.parse(capturedBody);
      assertEquals(body.resourceType, "MedicationRequest");
      assertEquals(body.medicationCodeableConcept.text, "Amoxicillin 500mg");
      assertEquals(body.subject.reference, "Patient/fhir-patient-123");
      assertEquals(body.requester.reference, "Practitioner/fhir-practitioner-456");

      assertEquals(
        stub.captured.some((q) => q.sql.includes("INSERT INTO fhir_resource_links")),
        true,
      );
    } finally {
      globalThis.fetch = originalFetch;
      stub.restore();
      resetFhirClient();
    }
  },
});

Deno.test({
  ...testOpts,
  name: "syncPrescriptionToFhir — UPDATEs MedicationRequest when an existing link is found",
  async fn() {
    setupFhirEnv();
    const originalFetch = globalThis.fetch;
    const stub = stubPostgresQuery((sql) => {
      if (sql.includes("SELECT fhir_resource_id")) {
        return { rows: [{ fhir_resource_id: "existing-fhir-rx-99" }] };
      }
      return { rows: [] };
    });

    let capturedUrl = "";
    let capturedMethod = "";

    globalThis.fetch = (input: string | URL | Request, init?: RequestInit) => {
      capturedUrl = input.toString();
      capturedMethod = init?.method ?? "GET";
      return Promise.resolve(
        new Response(
          JSON.stringify({
            resourceType: "MedicationRequest",
            id: "existing-fhir-rx-99",
            status: "active",
          }),
          { status: 200, headers: { "Content-Type": "application/fhir+json" } },
        ),
      );
    };

    try {
      const result = await syncPrescriptionToFhir({
        prescriptionId: "rx-uuid-001",
        tenantId: "tenant-uuid-1",
        patientId: "patient-uuid-1",
        actorUserId: "doctor-uuid-1",
        patientFhirId: "fhir-patient-123",
        practitionerFhirId: "fhir-practitioner-456",
        medicationName: "Amoxicillin 500mg",
        dosageText: "1 capsule 3x/day",
      });

      assertEquals(capturedMethod, "PUT");
      assertEquals(capturedUrl, "http://localhost:8080/fhir/MedicationRequest/existing-fhir-rx-99");
      assertEquals(result.id, "existing-fhir-rx-99");

      // The resource-link upsert still happens on update too
      assertEquals(
        stub.captured.some((q) => q.sql.includes("INSERT INTO fhir_resource_links")),
        true,
      );
    } finally {
      globalThis.fetch = originalFetch;
      stub.restore();
      resetFhirClient();
    }
  },
});

Deno.test({
  ...testOpts,
  name: "syncPrescriptionToFhir — throws and audits on HAPI failure",
  async fn() {
    setupFhirEnv();
    Deno.env.set("FHIR_AUDIT_ENABLED", "true");
    resetFhirClient();
    const originalFetch = globalThis.fetch;
    const originalInfo = console.info;
    const logs: string[] = [];
    console.info = (...args: unknown[]) => logs.push(args.join(" "));
    const stub = stubPostgresQuery(() => ({ rows: [] }));

    globalThis.fetch = () =>
      Promise.resolve(
        new Response(
          JSON.stringify({ resourceType: "OperationOutcome", issue: [] }),
          { status: 422, headers: { "Content-Type": "application/fhir+json" } },
        ),
      );

    try {
      await assertRejects(
        () =>
          syncPrescriptionToFhir({
            prescriptionId: "rx-uuid-002",
            tenantId: "tenant-uuid-1",
            patientId: "patient-uuid-1",
            actorUserId: "doctor-uuid-1",
            patientFhirId: "fhir-patient-123",
            practitionerFhirId: "fhir-practitioner-456",
            medicationName: "Bad Med",
            dosageText: "N/A",
          }),
        FhirClientError,
      );

      assertEquals(logs.some((l) => l.includes("failure")), true);
    } finally {
      globalThis.fetch = originalFetch;
      console.info = originalInfo;
      stub.restore();
      resetFhirClient();
    }
  },
});

Deno.test({
  ...testOpts,
  name: "syncPrescriptionDocumentToFhir — creates DocumentReference + saves link",
  async fn() {
    setupFhirEnv();
    const originalFetch = globalThis.fetch;
    const stub = stubPostgresQuery(() => ({ rows: [] }));

    let capturedBody = "";

    globalThis.fetch = (_input: string | URL | Request, init?: RequestInit) => {
      capturedBody = (init?.body as string) ?? "";
      return Promise.resolve(
        new Response(
          JSON.stringify({
            resourceType: "DocumentReference",
            id: "fhir-docref-001",
            status: "current",
          }),
          { status: 201, headers: { "Content-Type": "application/fhir+json" } },
        ),
      );
    };

    try {
      const result = await syncPrescriptionDocumentToFhir({
        documentId: "doc-uuid-001",
        tenantId: "tenant-uuid-1",
        patientId: "patient-uuid-1",
        actorUserId: "doctor-uuid-1",
        patientFhirId: "fhir-patient-123",
        practitionerFhirId: "fhir-practitioner-456",
        title: "Prescription #RX-2026-001",
        contentType: "application/pdf",
        fileUrl: "https://r2.mediloop.com/docs/rx-001.pdf",
      });

      assertEquals(result.id, "fhir-docref-001");

      const body = JSON.parse(capturedBody);
      assertEquals(body.resourceType, "DocumentReference");
      assertEquals(body.content[0].attachment.contentType, "application/pdf");
      assertEquals(body.type.text, "Prescription");

      assertEquals(
        stub.captured.some((q) => q.sql.includes("SELECT fhir_resource_id")),
        true,
      );
      assertEquals(
        stub.captured.some((q) => q.sql.includes("INSERT INTO fhir_resource_links")),
        true,
      );
    } finally {
      globalThis.fetch = originalFetch;
      stub.restore();
      resetFhirClient();
    }
  },
});
