import { assertEquals } from "https://deno.land/std@0.224.0/assert/mod.ts";
import { postgresService } from "../../../backend/shared/services/postgresService.ts";
import { finalizeDoctorAttestation } from "../../../backend/modules/prescriptions/trust/prescriptionTrustAttestationOrchestrator.ts";
import type { PrescriptionDoctorAttestationRow } from "../../../backend/modules/prescriptions/types/prescriptionTrust.types.ts";

const testOpts = { sanitizeResources: false, sanitizeOps: false } as const;

const DOCUMENT_ID = "99999999-9999-4999-8999-999999999999";
const PATIENT_ID = "22222222-2222-4222-8222-222222222222";
const ATTESTATION_ID = "11111111-1111-4111-8111-111111111111";

function attestationRow(): PrescriptionDoctorAttestationRow {
  return {
    id: ATTESTATION_ID,
    prescriptionDocumentId: DOCUMENT_ID,
    doctorEmailLookupId: null,
    doctorEmail: "dr@test.com",
    matchedDoctorId: null,
    token: "token-1",
    status: "pending",
    provider: "email_link",
    requestedByPatientId: PATIENT_ID,
    requestedAt: "2026-01-01T00:00:00Z",
    expiresAt: "2026-01-04T00:00:00Z",
    openedAt: null,
    attestedAt: null,
    declinedAt: null,
    externalSessionId: null,
    externalReference: null,
    attestationMetadata: null,
    createdAt: "2026-01-01T00:00:00Z",
    updatedAt: "2026-01-01T00:00:00Z",
  };
}

function attestedDbRow() {
  const base = attestationRow();
  return {
    id: base.id,
    prescription_document_id: base.prescriptionDocumentId,
    doctor_email_lookup_id: null,
    doctor_email: base.doctorEmail,
    matched_doctor_id: null,
    token: base.token,
    status: "attested",
    provider: base.provider,
    requested_by_patient_id: base.requestedByPatientId,
    requested_at: base.requestedAt,
    expires_at: base.expiresAt,
    opened_at: null,
    attested_at: "2026-06-01T12:00:00.000Z",
    declined_at: null,
    external_session_id: null,
    external_reference: null,
    attestation_metadata: { trustProvider: "email_link" },
    created_at: base.createdAt,
    updated_at: base.updatedAt,
  };
}

function documentDbRow() {
  return {
    id: DOCUMENT_ID,
    prescription_id: null,
    patient_id: PATIENT_ID,
    uploaded_by_user_id: PATIENT_ID,
    original_file_url: "https://example.com/file",
    original_file_key: "key-1",
    original_file_hash: "hash-doc",
    mime_type: "application/pdf",
    file_size: 100,
    upload_source: "patient_app",
    trust_status: "DOCTOR_ATTESTED",
    ocr_status: "SKIPPED",
    created_at: "2026-01-01T00:00:00Z",
    updated_at: "2026-06-01T12:00:00.000Z",
  };
}

const OUTBOX_ROW = {
  id: "55555555-5555-4555-8555-555555555555",
  event_type: "prescription.doctor_attested",
  aggregate_type: "prescription_document",
  aggregate_id: DOCUMENT_ID,
  tenant_id: null,
  payload: {},
  metadata: {},
  correlation_id: null,
  status: "pending",
  retry_count: 0,
  next_attempt_at: "2026-06-01T12:00:00.000Z",
  last_error: null,
  created_at: "2026-06-01T12:00:00.000Z",
  published_at: null,
};

async function withStubbedPostgres(
  fn: () => Promise<void>,
): Promise<string[]> {
  const outboxEventTypes: string[] = [];
  const original = postgresService.query.bind(postgresService);
  (postgresService as unknown as { query: typeof original }).query = (
    sql: string,
    params?: unknown[],
  ) => {
    if (sql.includes("UPDATE public.prescription_doctor_attestations") && sql.includes("status = 'attested'")) {
      return Promise.resolve({ rows: [attestedDbRow()] } as never);
    }
    if (sql.includes("UPDATE public.prescription_documents") && sql.includes("trust_status")) {
      return Promise.resolve({ rows: [] } as never);
    }
    if (sql.includes("INSERT INTO public.prescription_trust_events")) {
      return Promise.resolve({
        rows: [{
          id: "evt-1",
          prescription_document_id: DOCUMENT_ID,
          event_type: "DOCTOR_ATTESTED",
          actor_type: "doctor",
          actor_id: null,
          actor_email: "dr@test.com",
          provider: "email_link",
          metadata: {},
          created_at: "2026-06-01T12:00:00.000Z",
        }],
      } as never);
    }
    if (sql.includes("FROM public.prescription_documents") && sql.includes("WHERE id = $1::uuid")) {
      return Promise.resolve({ rows: [documentDbRow()] } as never);
    }
    if (sql.includes("INSERT INTO domain_event_outbox")) {
      outboxEventTypes.push(String(params?.[0]));
      return Promise.resolve({
        rows: [{ ...OUTBOX_ROW, event_type: params?.[0] }],
      } as never);
    }
    return Promise.resolve({ rows: [] } as never);
  };
  try {
    await fn();
  } finally {
    (postgresService as unknown as { query: typeof original }).query = original;
  }
  return outboxEventTypes;
}

Deno.test({
  ...testOpts,
  name: "finalizeDoctorAttestation - appends artifact requested when flag enabled",
  async fn() {
    const previous = Deno.env.get("PRESCRIPTION_ATTESTED_ARTIFACT_ENABLED");
    Deno.env.set("PRESCRIPTION_ATTESTED_ARTIFACT_ENABLED", "1");
    try {
      const events = await withStubbedPostgres(async () => {
        await finalizeDoctorAttestation({
          attestation: attestationRow(),
          providerId: "email_link",
        });
      });
      assertEquals(events, [
        "prescription.doctor_attested",
        "prescription.document_attested_artifact_requested",
      ]);
    } finally {
      if (previous === undefined) {
        Deno.env.delete("PRESCRIPTION_ATTESTED_ARTIFACT_ENABLED");
      } else {
        Deno.env.set("PRESCRIPTION_ATTESTED_ARTIFACT_ENABLED", previous);
      }
    }
  },
});

Deno.test({
  ...testOpts,
  name: "finalizeDoctorAttestation - skips artifact requested when flag disabled",
  async fn() {
    const previous = Deno.env.get("PRESCRIPTION_ATTESTED_ARTIFACT_ENABLED");
    Deno.env.delete("PRESCRIPTION_ATTESTED_ARTIFACT_ENABLED");
    try {
      const events = await withStubbedPostgres(async () => {
        await finalizeDoctorAttestation({
          attestation: attestationRow(),
          providerId: "email_link",
        });
      });
      assertEquals(events, ["prescription.doctor_attested"]);
    } finally {
      if (previous !== undefined) {
        Deno.env.set("PRESCRIPTION_ATTESTED_ARTIFACT_ENABLED", previous);
      }
    }
  },
});
