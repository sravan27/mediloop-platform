import { assertEquals } from "https://deno.land/std@0.224.0/assert/mod.ts";
import { postgresService } from "../../../backend/shared/services/postgresService.ts";
import { prescriptionDoctorAttestationRepository } from "../../../backend/modules/prescriptions/repositories/prescriptionDoctorAttestationRepository.ts";

const testOpts = { sanitizeResources: false, sanitizeOps: false } as const;

function withStubbedQuery(
  handler: (sql: string, params?: unknown[]) => unknown,
  fn: () => Promise<void> | void,
) {
  const original = postgresService.query.bind(postgresService);
  (postgresService as unknown as { query: typeof original }).query = (
    sql: string,
    params?: unknown[],
  ) => Promise.resolve(handler(sql, params) as never);
  try {
    return fn();
  } finally {
    (postgresService as unknown as { query: typeof original }).query = original;
  }
}

Deno.test("getActiveByDocumentId returns pending attestation", testOpts, async () => {
  await withStubbedQuery((sql) => {
    if (sql.includes("status IN ('pending','opened')")) {
      return {
        rows: [{
          id: "att-1",
          prescription_document_id: "doc-1",
          doctor_email_lookup_id: "lookup-1",
          doctor_email: "dr@test.com",
          matched_doctor_id: null,
          token: "abc123",
          status: "pending",
          provider: "email_link",
          requested_by_patient_id: "patient-1",
          requested_at: "2026-01-01T00:00:00Z",
          expires_at: "2026-01-04T00:00:00Z",
          opened_at: null,
          attested_at: null,
          declined_at: null,
          external_session_id: null,
          external_reference: null,
          attestation_metadata: null,
          created_at: "2026-01-01T00:00:00Z",
          updated_at: "2026-01-01T00:00:00Z",
        }],
      };
    }
    return { rows: [] };
  }, async () => {
    const row = await prescriptionDoctorAttestationRepository.getActiveByDocumentId(
      "doc-1",
    );
    assertEquals(row?.id, "att-1");
    assertEquals(row?.status, "pending");
  });
});
