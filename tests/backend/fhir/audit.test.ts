import { assertEquals } from "https://deno.land/std@0.224.0/assert/mod.ts";
import { logFhirAuditEvent } from "../../../backend/modules/fhir/fhir.audit.ts";
import { postgresService } from "../../../backend/shared/services/postgresService.ts";

type CapturedQuery = { sql: string; params: unknown[] };

/**
 * Stub `postgresService.query` so audit-log writes don't hit a real DB.
 */function stubPostgresQuery(): { captured: CapturedQuery[]; restore: () => void } {
  const captured: CapturedQuery[] = [];
  const original = postgresService.query.bind(postgresService);
  (postgresService as unknown as {
    query: (sql: string, params?: unknown[]) => Promise<{ rows: Record<string, unknown>[] }>;
  }).query = (sql: string, params?: unknown[]) => {
    captured.push({ sql, params: params ?? [] });
    return Promise.resolve({ rows: [] });
  };
  return {
    captured,
    restore: () => {
      (postgresService as unknown as { query: typeof original }).query = original;
    },
  };
}

// postgresService module-load consumes a Vault fetch response asynchronously,
// which Deno's leak detector attributes to whichever test runs first. Disable
// resource/op sanitization for all tests in this file since none of them
// genuinely leak resources of their own.
const testOpts = { sanitizeResources: false, sanitizeOps: false } as const;

Deno.test({
  ...testOpts,
  name: "Audit — logs to console and persists to clinical_audit_logs when enabled",
  async fn() {
    Deno.env.set("FHIR_AUDIT_ENABLED", "true");
    Deno.env.set("FHIR_ENABLED", "true");
    Deno.env.set("HAPI_FHIR_BASE_URL", "http://localhost:8080/fhir");

    const logs: string[] = [];
    const originalInfo = console.info;
    console.info = (...args: unknown[]) => {
      logs.push(args.join(" "));
    };
    const stub = stubPostgresQuery();

    try {
      await logFhirAuditEvent({
        actorUserId: "doctor-uuid-1",
        patientId: "patient-uuid-1",
        tenantId: "tenant-uuid-1",
        action: "create",
        resourceType: "MedicationRequest",
        resourceId: "fhir-123",
        purpose: "prescription",
        outcome: "success",
      });

      assertEquals(logs.length, 1);
      assertEquals(logs[0].includes("[FHIR AUDIT]"), true);
      assertEquals(logs[0].includes("doctor-uuid-1"), true);
      assertEquals(logs[0].includes("MedicationRequest"), true);
      assertEquals(logs[0].includes("success"), true);

      assertEquals(stub.captured.length, 1);
      assertEquals(stub.captured[0].sql.includes("INSERT INTO clinical_audit_logs"), true);
      const params = stub.captured[0].params;
      assertEquals(params[0], "tenant-uuid-1");
      assertEquals(params[1], "patient-uuid-1");
      assertEquals(params[2], "doctor-uuid-1");
      assertEquals(params[3], "create");
      assertEquals(params[4], "MedicationRequest");
      assertEquals(params[5], "fhir-123");
      assertEquals(params[6], "prescription");
      assertEquals(params[7], "success");
    } finally {
      console.info = originalInfo;
      stub.restore();
    }
  },
});

Deno.test({
  ...testOpts,
  name: "Audit — skips both logging and DB write when audit is disabled",
  async fn() {
    Deno.env.set("FHIR_AUDIT_ENABLED", "false");
    Deno.env.set("FHIR_ENABLED", "true");
    Deno.env.set("HAPI_FHIR_BASE_URL", "http://localhost:8080/fhir");

    const logs: string[] = [];
    const originalInfo = console.info;
    console.info = (...args: unknown[]) => {
      logs.push(args.join(" "));
    };
    const stub = stubPostgresQuery();

    try {
      await logFhirAuditEvent({
        actorUserId: "actor-1",
        action: "read",
        resourceType: "Patient",
        purpose: "patient_self_access",
        outcome: "success",
      });

      assertEquals(logs.length, 0);
      assertEquals(stub.captured.length, 0);
    } finally {
      console.info = originalInfo;
      stub.restore();
    }
  },
});

Deno.test({
  ...testOpts,
  name: "Audit — includes metadata on failure",
  async fn() {
    Deno.env.set("FHIR_AUDIT_ENABLED", "true");
    Deno.env.set("FHIR_ENABLED", "true");
    Deno.env.set("HAPI_FHIR_BASE_URL", "http://localhost:8080/fhir");

    const logs: string[] = [];
    const originalInfo = console.info;
    console.info = (...args: unknown[]) => {
      logs.push(args.join(" "));
    };
    const stub = stubPostgresQuery();

    try {
      await logFhirAuditEvent({
        actorUserId: "doctor-uuid-2",
        patientId: "patient-uuid-2",
        action: "create",
        resourceType: "DocumentReference",
        purpose: "prescription",
        outcome: "failure",
        metadata: { error: "HAPI server unreachable" },
      });

      assertEquals(logs[0].includes("failure"), true);
      assertEquals(logs[0].includes("HAPI server unreachable"), true);

      const metadataParam = stub.captured[0].params[10] as string;
      assertEquals(metadataParam.includes("HAPI server unreachable"), true);
    } finally {
      console.info = originalInfo;
      stub.restore();
    }
  },
});

Deno.test({
  ...testOpts,
  name: "Audit — writes prescription/order/delivery context columns when provided",
  async fn() {
    Deno.env.set("FHIR_AUDIT_ENABLED", "true");
    Deno.env.set("FHIR_ENABLED", "true");
    Deno.env.set("HAPI_FHIR_BASE_URL", "http://localhost:8080/fhir");

    const originalInfo = console.info;
    console.info = () => {};
    const stub = stubPostgresQuery();

    try {
      await logFhirAuditEvent({
        actorUserId: "doctor-uuid-1",
        patientId: "patient-uuid-1",
        tenantId: "tenant-uuid-1",
        action: "create",
        resourceType: "MedicationRequest",
        resourceId: "fhir-123",
        purpose: "prescription",
        outcome: "success",
        prescriptionId: "rx-uuid-1",
        orderId: "order-uuid-1",
        deliveryId: "delivery-uuid-1",
        actorTenantId: "tenant-uuid-1",
        actorRole: "doctor",
      });

      assertEquals(stub.captured.length, 1);
      const params = stub.captured[0].params;
      // Existing positional params first 11 unchanged, then new context:
      assertEquals(params[11], "rx-uuid-1");
      assertEquals(params[12], "order-uuid-1");
      assertEquals(params[13], "delivery-uuid-1");
      assertEquals(params[14], "tenant-uuid-1");
      assertEquals(params[15], "doctor");
      assertEquals(
        stub.captured[0].sql.includes("prescription_id"),
        true,
      );
    } finally {
      console.info = originalInfo;
      stub.restore();
    }
  },
});

Deno.test({
  ...testOpts,
  name: "Audit — DB failure is swallowed (never blocks clinical flow)",
  async fn() {
    Deno.env.set("FHIR_AUDIT_ENABLED", "true");
    Deno.env.set("FHIR_ENABLED", "true");
    Deno.env.set("HAPI_FHIR_BASE_URL", "http://localhost:8080/fhir");

    const errors: string[] = [];
    const originalError = console.error;
    const originalInfo = console.info;
    console.error = (...args: unknown[]) => errors.push(args.join(" "));
    console.info = () => {};

    const original = postgresService.query.bind(postgresService);
    (postgresService as unknown as { query: typeof original }).query = () =>
      Promise.reject(new Error("DB unreachable"));

    try {
      // Must NOT throw — audit failures cannot block clinical flow.
      await logFhirAuditEvent({
        actorUserId: "actor-1",
        action: "create",
        resourceType: "Patient",
        purpose: "prescription",
        outcome: "success",
      });

      assertEquals(
        errors.some((e) => e.includes("Failed to persist audit log row")),
        true,
      );
    } finally {
      console.error = originalError;
      console.info = originalInfo;
      (postgresService as unknown as { query: typeof original }).query = original;
    }
  },
});
