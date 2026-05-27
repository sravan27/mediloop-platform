import { assertEquals } from "https://deno.land/std@0.224.0/assert/mod.ts";
import {
  deleteFhirResourceLink,
  getFhirIdForMediloopResource,
  saveFhirResourceLink,
} from "../../../backend/modules/fhir/fhir.resourceLinks.ts";
import { postgresService } from "../../../backend/shared/services/postgresService.ts";

type CapturedQuery = { sql: string; params: unknown[] };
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
  name: "getFhirIdForMediloopResource — returns FHIR id when link exists",
  async fn() {
    const stub = stubPostgresQuery(() => ({
      rows: [{ fhir_resource_id: "fhir-mr-123" }],
    }));

    try {
      const id = await getFhirIdForMediloopResource({
        mediloopResourceType: "prescription",
        mediloopResourceId: "rx-uuid-001",
        fhirResourceType: "MedicationRequest",
      });

      assertEquals(id, "fhir-mr-123");
      assertEquals(stub.captured.length, 1);
      assertEquals(stub.captured[0].sql.includes("SELECT fhir_resource_id"), true);
      assertEquals(stub.captured[0].params, [
        "prescription",
        "rx-uuid-001",
        "MedicationRequest",
      ]);
    } finally {
      stub.restore();
    }
  },
});

Deno.test({
  ...testOpts,
  name: "getFhirIdForMediloopResource — returns null when no link exists",
  async fn() {
    const stub = stubPostgresQuery(() => ({ rows: [] }));

    try {
      const id = await getFhirIdForMediloopResource({
        mediloopResourceType: "prescription",
        mediloopResourceId: "rx-uuid-999",
        fhirResourceType: "MedicationRequest",
      });

      assertEquals(id, null);
    } finally {
      stub.restore();
    }
  },
});

Deno.test({
  ...testOpts,
  name: "saveFhirResourceLink — upserts with default version R4",
  async fn() {
    const stub = stubPostgresQuery(() => ({ rows: [] }));

    try {
      await saveFhirResourceLink({
        tenantId: "tenant-1",
        mediloopResourceType: "prescription",
        mediloopResourceId: "rx-uuid-001",
        fhirResourceType: "MedicationRequest",
        fhirResourceId: "fhir-mr-123",
      });

      assertEquals(stub.captured.length, 1);
      assertEquals(
        stub.captured[0].sql.includes("INSERT INTO fhir_resource_links"),
        true,
      );
      assertEquals(stub.captured[0].sql.includes("ON CONFLICT"), true);
      assertEquals(stub.captured[0].params, [
        "tenant-1",
        "prescription",
        "rx-uuid-001",
        "MedicationRequest",
        "fhir-mr-123",
        "R4",
      ]);
    } finally {
      stub.restore();
    }
  },
});

Deno.test({
  ...testOpts,
  name: "saveFhirResourceLink — accepts explicit FHIR version",
  async fn() {
    const stub = stubPostgresQuery(() => ({ rows: [] }));

    try {
      await saveFhirResourceLink({
        mediloopResourceType: "patient",
        mediloopResourceId: "patient-uuid-1",
        fhirResourceType: "Patient",
        fhirResourceId: "fhir-patient-123",
        fhirVersion: "R5",
      });

      assertEquals(stub.captured[0].params[5], "R5");
      // tenantId is optional → null when not provided
      assertEquals(stub.captured[0].params[0], null);
    } finally {
      stub.restore();
    }
  },
});

Deno.test({
  ...testOpts,
  name: "deleteFhirResourceLink — issues DELETE keyed by triple",
  async fn() {
    const stub = stubPostgresQuery(() => ({ rows: [] }));

    try {
      await deleteFhirResourceLink({
        mediloopResourceType: "prescription",
        mediloopResourceId: "rx-uuid-001",
        fhirResourceType: "MedicationRequest",
      });

      assertEquals(
        stub.captured[0].sql.includes("DELETE FROM fhir_resource_links"),
        true,
      );
      assertEquals(stub.captured[0].params, [
        "prescription",
        "rx-uuid-001",
        "MedicationRequest",
      ]);
    } finally {
      stub.restore();
    }
  },
});
