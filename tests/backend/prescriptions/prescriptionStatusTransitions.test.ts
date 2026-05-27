/**
 * Phase 2 PR 2 — repository-level tests for the guarded status
 * transitions used by clinical validation + signing.
 *
 * Validates:
 *   - `transitionStatus` builds a SQL with both `id` and `status = expected`
 *     in the WHERE clause (the race-protection invariant)
 *   - `markValidated` issues UPDATE … SET status='clinically_validated'
 *     WHERE id=$1 AND status='draft'
 *   - `markSigned` issues UPDATE … SET status='signed', signed_at=…
 *     WHERE id=$1 AND status='clinically_validated' AND stamps
 *     `signed_at` into the parameter list
 *   - returns `null` when the WHERE clause matches no rows (race or
 *     wrong status), and a mapped Prescription otherwise
 *   - snapshot repository serialises the JSON payload and forwards the
 *     hash verbatim
 *   - snapshot repository correctly parses both string-encoded and
 *     pre-parsed JSONB return shapes
 */

import { assertEquals } from "https://deno.land/std@0.224.0/assert/mod.ts";
import { PrescriptionRepository } from "../../../backend/modules/prescriptions/repositories/prescriptionRepository.ts";
import { PrescriptionSnapshotRepository } from "../../../backend/modules/prescriptions/repositories/prescriptionSnapshotRepository.ts";
import { postgresService } from "../../../backend/shared/services/postgresService.ts";
import type { SignedSnapshotPayload } from "../../../backend/modules/prescriptions/types/index.ts";
import { SIGNED_SNAPSHOT_SCHEMA_VERSION } from "../../../backend/modules/prescriptions/types/signedSnapshot.ts";

const testOpts = { sanitizeResources: false, sanitizeOps: false } as const;

type CapturedQuery = { sql: string; params: unknown[] };
function stubPostgresQuery(
  responder: (
    sql: string,
    params: unknown[],
  ) => { rows: Record<string, unknown>[] },
): { captured: CapturedQuery[]; restore: () => void } {
  const captured: CapturedQuery[] = [];
  const original = postgresService.query.bind(postgresService);
  (postgresService as unknown as {
    query: (
      sql: string,
      params?: unknown[],
    ) => Promise<{ rows: Record<string, unknown>[] }>;
  }).query = (sql, params) => {
    captured.push({ sql, params: params ?? [] });
    return Promise.resolve(responder(sql, params ?? []));
  };
  return {
    captured,
    restore: () => {
      (postgresService as unknown as { query: typeof original }).query = original;
    },
  };
}

const RX_ROW_BASE = {
  id: "11111111-1111-4111-8111-111111111111",
  country_code: "FR",
  patient_id: "22222222-2222-4222-8222-222222222222",
  animal_id: null,
  prescriber_user_id: "33333333-3333-4333-8333-333333333333",
  professional_tenant_id: "44444444-4444-4444-8444-444444444444",
  created_by_membership_id: "55555555-5555-4555-8555-555555555555",
  prescriber_type: "doctor",
  prescription_type: "normal",
  recurrence_type: "one_off",
  status: "clinically_validated",
  secure_control_status: "not_secure",
  official_system_status: "not_submitted",
  clinical_context: null,
  official_prescription_id: null,
  official_prescription_qr_payload_ref: null,
  signed_document_file_id: null,
  expires_at: null,
  signed_at: null,
  cancelled_at: null,
  cancellation_reason: null,
  created_at: "2026-05-13T00:00:00.000Z",
  updated_at: "2026-05-13T00:00:00.000Z",
} as const;

// ---------------------------------------------------------------------------
// markValidated
// ---------------------------------------------------------------------------

Deno.test({
  ...testOpts,
  name:
    "markValidated — UPDATEs with WHERE status='draft' and returns mapped row",
  async fn() {
    const stub = stubPostgresQuery(() => ({
      rows: [{ ...RX_ROW_BASE, status: "clinically_validated" }],
    }));
    try {
      const repo = new PrescriptionRepository();
      const updated = await repo.markValidated(
        "11111111-1111-4111-8111-111111111111",
      );
      assertEquals(updated?.status, "clinically_validated");

      const call = stub.captured[0];
      assertEquals(call.sql.includes("UPDATE prescriptions"), true);
      assertEquals(call.sql.includes("status = $2"), true);
      // The 1, 2, 3 placeholders carry id, expected (draft), next (validated).
      assertEquals(call.params[0], "11111111-1111-4111-8111-111111111111");
      assertEquals(call.params[1], "draft");
      assertEquals(call.params[2], "clinically_validated");
    } finally {
      stub.restore();
    }
  },
});

Deno.test({
  ...testOpts,
  name:
    "markValidated — returns null when no row matches the expected status",
  async fn() {
    const stub = stubPostgresQuery(() => ({ rows: [] }));
    try {
      const repo = new PrescriptionRepository();
      const result = await repo.markValidated(
        "11111111-1111-4111-8111-111111111111",
      );
      assertEquals(result, null);
    } finally {
      stub.restore();
    }
  },
});

// ---------------------------------------------------------------------------
// markSigned
// ---------------------------------------------------------------------------

Deno.test({
  ...testOpts,
  name:
    "markSigned — UPDATEs status + signed_at; WHERE status='clinically_validated'",
  async fn() {
    const stub = stubPostgresQuery(() => ({
      rows: [{
        ...RX_ROW_BASE,
        status: "signed",
        signed_at: "2026-05-13T12:00:00.000Z",
      }],
    }));
    try {
      const repo = new PrescriptionRepository();
      const updated = await repo.markSigned(
        "11111111-1111-4111-8111-111111111111",
        "2026-05-13T12:00:00.000Z",
      );
      assertEquals(updated?.status, "signed");
      assertEquals(updated?.signedAt, "2026-05-13T12:00:00.000Z");

      const call = stub.captured[0];
      assertEquals(
        call.sql.includes("status = $3"),
        true,
        `expected status = $3 in SQL, got: ${call.sql}`,
      );
      assertEquals(
        call.sql.includes("signed_at = $4"),
        true,
        `expected signed_at = $4 in SQL, got: ${call.sql}`,
      );
      // Params order: id, expected, next, signedAt.
      assertEquals(call.params[0], "11111111-1111-4111-8111-111111111111");
      assertEquals(call.params[1], "clinically_validated");
      assertEquals(call.params[2], "signed");
      assertEquals(call.params[3], "2026-05-13T12:00:00.000Z");
    } finally {
      stub.restore();
    }
  },
});

Deno.test({
  ...testOpts,
  name:
    "markSigned — returns null on race (no row in clinically_validated)",
  async fn() {
    const stub = stubPostgresQuery(() => ({ rows: [] }));
    try {
      const repo = new PrescriptionRepository();
      const result = await repo.markSigned(
        "11111111-1111-4111-8111-111111111111",
        "2026-05-13T12:00:00.000Z",
      );
      assertEquals(result, null);
    } finally {
      stub.restore();
    }
  },
});

// ---------------------------------------------------------------------------
// markSentToPharmacy (Phase 2 PR 3)
// ---------------------------------------------------------------------------

Deno.test({
  ...testOpts,
  name:
    "markSentToPharmacy — UPDATEs with WHERE status='signed' → 'sent_to_pharmacy'",
  async fn() {
    const stub = stubPostgresQuery(() => ({
      rows: [{ ...RX_ROW_BASE, status: "sent_to_pharmacy" }],
    }));
    try {
      const repo = new PrescriptionRepository();
      const updated = await repo.markSentToPharmacy(
        "11111111-1111-4111-8111-111111111111",
      );
      assertEquals(updated?.status, "sent_to_pharmacy");

      const call = stub.captured[0];
      assertEquals(call.sql.includes("UPDATE prescriptions"), true);
      assertEquals(call.params[0], "11111111-1111-4111-8111-111111111111");
      assertEquals(call.params[1], "signed");
      assertEquals(call.params[2], "sent_to_pharmacy");
    } finally {
      stub.restore();
    }
  },
});

Deno.test({
  ...testOpts,
  name: "markSentToPharmacy — returns null when prescription is not in 'signed'",
  async fn() {
    const stub = stubPostgresQuery(() => ({ rows: [] }));
    try {
      const repo = new PrescriptionRepository();
      const result = await repo.markSentToPharmacy(
        "11111111-1111-4111-8111-111111111111",
      );
      assertEquals(result, null);
    } finally {
      stub.restore();
    }
  },
});

// ---------------------------------------------------------------------------
// PrescriptionSnapshotRepository
// ---------------------------------------------------------------------------

function fakeSnapshotPayload(): SignedSnapshotPayload {
  return {
    schemaVersion: SIGNED_SNAPSHOT_SCHEMA_VERSION,
    prescriptionId: "11111111-1111-4111-8111-111111111111",
    countryCode: "FR",
    prescriberType: "doctor",
    prescriptionType: "normal",
    recurrenceType: "one_off",
    patientId: "22222222-2222-4222-8222-222222222222",
    animalId: null,
    prescriberUserId: "33333333-3333-4333-8333-333333333333",
    professionalTenantId: "44444444-4444-4444-8444-444444444444",
    signedByMembershipId: "55555555-5555-4555-8555-555555555555",
    clinicalContext: null,
    signedAt: "2026-05-13T12:00:00.000Z",
    items: [],
  };
}

const SNAPSHOT_HASH =
  "abcdefabcdefabcdefabcdefabcdefabcdefabcdefabcdefabcdefabcdefabcd";

Deno.test({
  ...testOpts,
  name: "snapshot create — serialises the payload to JSON + forwards the hash",
  async fn() {
    const stub = stubPostgresQuery(() => ({
      rows: [
        {
          id: "snap-1",
          prescription_id: "11111111-1111-4111-8111-111111111111",
          signed_at: "2026-05-13T12:00:00.000Z",
          signed_by_user_id: "33333333-3333-4333-8333-333333333333",
          signed_by_tenant_id: "44444444-4444-4444-8444-444444444444",
          signed_by_membership_id: "55555555-5555-4555-8555-555555555555",
          snapshot_jsonb: fakeSnapshotPayload(),
          snapshot_hash: SNAPSHOT_HASH,
          created_at: "2026-05-13T12:00:00.000Z",
        },
      ],
    }));
    try {
      const repo = new PrescriptionSnapshotRepository();
      const payload = fakeSnapshotPayload();
      const result = await repo.create({
        prescriptionId: "11111111-1111-4111-8111-111111111111",
        signedAt: "2026-05-13T12:00:00.000Z",
        signedByUserId: "33333333-3333-4333-8333-333333333333",
        signedByTenantId: "44444444-4444-4444-8444-444444444444",
        signedByMembershipId: "55555555-5555-4555-8555-555555555555",
        snapshot: payload,
        snapshotHash: SNAPSHOT_HASH,
      });

      assertEquals(result.id, "snap-1");
      assertEquals(result.snapshotHash, SNAPSHOT_HASH);
      assertEquals(result.snapshot.prescriptionId, payload.prescriptionId);

      const call = stub.captured[0];
      assertEquals(
        call.sql.includes("INSERT INTO prescription_signed_snapshots"),
        true,
      );
      // Param 6 must be the stringified payload (we serialise client-side
      // so deno-postgres doesn't try to send a JS object verbatim).
      const serialised = call.params[5] as string;
      assertEquals(typeof serialised, "string");
      const parsed = JSON.parse(serialised) as SignedSnapshotPayload;
      assertEquals(parsed.prescriptionId, payload.prescriptionId);
      // Hash forwarded verbatim.
      assertEquals(call.params[6], SNAPSHOT_HASH);
    } finally {
      stub.restore();
    }
  },
});

Deno.test({
  ...testOpts,
  name:
    "snapshot create — handles JSONB returned as string (driver quirk-safe)",
  async fn() {
    const payload = fakeSnapshotPayload();
    const stub = stubPostgresQuery(() => ({
      rows: [
        {
          id: "snap-1",
          prescription_id: payload.prescriptionId,
          signed_at: "2026-05-13T12:00:00.000Z",
          signed_by_user_id: "33333333-3333-4333-8333-333333333333",
          signed_by_tenant_id: "44444444-4444-4444-8444-444444444444",
          signed_by_membership_id: null,
          // Some pg drivers don't auto-parse JSONB — repo must handle string.
          snapshot_jsonb: JSON.stringify(payload),
          snapshot_hash: SNAPSHOT_HASH,
          created_at: "2026-05-13T12:00:00.000Z",
        },
      ],
    }));
    try {
      const repo = new PrescriptionSnapshotRepository();
      const result = await repo.create({
        prescriptionId: payload.prescriptionId,
        signedAt: "2026-05-13T12:00:00.000Z",
        signedByUserId: "33333333-3333-4333-8333-333333333333",
        signedByTenantId: "44444444-4444-4444-8444-444444444444",
        signedByMembershipId: null,
        snapshot: payload,
        snapshotHash: SNAPSHOT_HASH,
      });
      assertEquals(result.snapshot.prescriptionId, payload.prescriptionId);
      assertEquals(result.signedByMembershipId, null);
    } finally {
      stub.restore();
    }
  },
});

Deno.test({
  ...testOpts,
  name: "snapshot findByPrescriptionId — returns null when no row found",
  async fn() {
    const stub = stubPostgresQuery(() => ({ rows: [] }));
    try {
      const repo = new PrescriptionSnapshotRepository();
      const result = await repo.findByPrescriptionId(
        "11111111-1111-4111-8111-111111111111",
      );
      assertEquals(result, null);
      assertEquals(stub.captured[0].sql.includes("LIMIT 1"), true);
    } finally {
      stub.restore();
    }
  },
});
