/**
 * Repository-level tests for `PharmacyInboxRepository`
 * — Phase 2 PR 3 pharmacy inbox + patient-controlled routing.
 *
 * These tests stub `postgresService.query` (and a runner shim) so we
 * can verify SQL shape + parameter order + result mapping without
 * touching a real Postgres. The patterns mirror
 * `prescriptionStatusTransitions.test.ts`.
 *
 * Coverage:
 *   - create(): INSERT shape, parameter order, default 'received' status
 *   - findById(): WHERE id = $1 LIMIT 1
 *   - findByPrescriptionAndPharmacy(): WHERE (prescription_id,
 *     pharmacy_tenant_id) pair
 *   - findActiveAcceptedRow(): WHERE status IN
 *     ('accepted','preparing','ready','dispensed') only — a `rejected`
 *     row never blocks re-routing
 *   - listForPharmacy(): default no-status filter; optional status
 *     adds the predicate; limit always appended; ORDER BY created_at DESC
 *   - markAccepted(): UPDATE … SET status='accepted',
 *     accepted_at = $2, accepted_by_membership_id = $3 WHERE id = $1
 *     AND status = 'received'; returns null on race
 *   - markRejected(): UPDATE … SET status='rejected', rejected_at,
 *     rejected_by_membership_id, rejection_reason; WHERE status =
 *     'received'; returns null on race
 *   - row mapping correctly handles null acceptance/rejection columns
 */

import { assertEquals } from "https://deno.land/std@0.224.0/assert/mod.ts";
import { PharmacyInboxRepository } from "../../../backend/modules/prescriptions/repositories/pharmacyInboxRepository.ts";
import { postgresService } from "../../../backend/shared/services/postgresService.ts";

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

const INBOX_ROW_BASE = {
  id: "99999999-9999-4999-8999-999999999999",
  prescription_id: "11111111-1111-4111-8111-111111111111",
  pharmacy_tenant_id: "66666666-6666-4666-8666-666666666666",
  sent_by_user_id: "22222222-2222-4222-8222-222222222222",
  routed_by_membership_id: "cccccccc-cccc-4ccc-8ccc-cccccccccccc",
  patient_id: "22222222-2222-4222-8222-222222222222",
  status: "received",
  created_at: "2026-05-13T02:00:00.000Z",
  viewed_at: null,
  accepted_at: null,
  accepted_by_membership_id: null,
  rejected_at: null,
  rejected_by_membership_id: null,
  rejection_reason: null,
  updated_at: "2026-05-13T02:00:00.000Z",
} as const;

// ---------------------------------------------------------------------------
// create
// ---------------------------------------------------------------------------

Deno.test({
  ...testOpts,
  name:
    "create — INSERTs prescription_id / pharmacy_tenant_id / sent_by_user_id / membership / patient_id; status defaults to 'received'",
  async fn() {
    const stub = stubPostgresQuery(() => ({ rows: [{ ...INBOX_ROW_BASE }] }));
    try {
      const repo = new PharmacyInboxRepository();
      const row = await repo.create({
        prescriptionId: "11111111-1111-4111-8111-111111111111",
        pharmacyTenantId: "66666666-6666-4666-8666-666666666666",
        patientId: "22222222-2222-4222-8222-222222222222",
        routedByUserId: "22222222-2222-4222-8222-222222222222",
        routedByMembershipId: "cccccccc-cccc-4ccc-8ccc-cccccccccccc",
      });
      assertEquals(row.status, "received");
      assertEquals(row.pharmacyTenantId, "66666666-6666-4666-8666-666666666666");

      const call = stub.captured[0];
      assertEquals(call.sql.includes("INSERT INTO pharmacy_prescription_inbox"), true);
      assertEquals(call.sql.includes("'received'"), true);
      // Param order: prescription, pharmacy, user, membership, patient.
      assertEquals(call.params[0], "11111111-1111-4111-8111-111111111111");
      assertEquals(call.params[1], "66666666-6666-4666-8666-666666666666");
      assertEquals(call.params[2], "22222222-2222-4222-8222-222222222222");
      assertEquals(call.params[3], "cccccccc-cccc-4ccc-8ccc-cccccccccccc");
      assertEquals(call.params[4], "22222222-2222-4222-8222-222222222222");
    } finally {
      stub.restore();
    }
  },
});

Deno.test({
  ...testOpts,
  name: "create — null routedByMembershipId is forwarded as null",
  async fn() {
    const stub = stubPostgresQuery(() => ({
      rows: [{ ...INBOX_ROW_BASE, routed_by_membership_id: null }],
    }));
    try {
      const repo = new PharmacyInboxRepository();
      const row = await repo.create({
        prescriptionId: "11111111-1111-4111-8111-111111111111",
        pharmacyTenantId: "66666666-6666-4666-8666-666666666666",
        patientId: "22222222-2222-4222-8222-222222222222",
        routedByUserId: "22222222-2222-4222-8222-222222222222",
        routedByMembershipId: null,
      });
      assertEquals(row.routedByMembershipId, null);
      assertEquals(stub.captured[0].params[3], null);
    } finally {
      stub.restore();
    }
  },
});

// ---------------------------------------------------------------------------
// findById + findByPrescriptionAndPharmacy
// ---------------------------------------------------------------------------

Deno.test({
  ...testOpts,
  name: "findById — selects by id, returns mapped row or null",
  async fn() {
    const stub = stubPostgresQuery(() => ({ rows: [{ ...INBOX_ROW_BASE }] }));
    try {
      const repo = new PharmacyInboxRepository();
      const row = await repo.findById(
        "99999999-9999-4999-8999-999999999999",
      );
      assertEquals(row?.id, "99999999-9999-4999-8999-999999999999");
      assertEquals(stub.captured[0].sql.includes("WHERE id = $1"), true);
      assertEquals(
        stub.captured[0].params[0],
        "99999999-9999-4999-8999-999999999999",
      );
    } finally {
      stub.restore();
    }
  },
});

Deno.test({
  ...testOpts,
  name: "findById — empty rows → null",
  async fn() {
    const stub = stubPostgresQuery(() => ({ rows: [] }));
    try {
      const repo = new PharmacyInboxRepository();
      const row = await repo.findById(
        "99999999-9999-4999-8999-999999999999",
      );
      assertEquals(row, null);
    } finally {
      stub.restore();
    }
  },
});

Deno.test({
  ...testOpts,
  name:
    "findByPrescriptionAndPharmacy — WHERE prescription_id + pharmacy_tenant_id",
  async fn() {
    const stub = stubPostgresQuery(() => ({ rows: [] }));
    try {
      const repo = new PharmacyInboxRepository();
      await repo.findByPrescriptionAndPharmacy(
        "11111111-1111-4111-8111-111111111111",
        "66666666-6666-4666-8666-666666666666",
      );
      const sql = stub.captured[0].sql;
      assertEquals(sql.includes("prescription_id = $1"), true);
      assertEquals(sql.includes("pharmacy_tenant_id = $2"), true);
    } finally {
      stub.restore();
    }
  },
});

// ---------------------------------------------------------------------------
// findActiveAcceptedRow
// ---------------------------------------------------------------------------

Deno.test({
  ...testOpts,
  name:
    "findActiveAcceptedRow — WHERE status IN forward-progress states (not 'rejected')",
  async fn() {
    const stub = stubPostgresQuery(() => ({ rows: [] }));
    try {
      const repo = new PharmacyInboxRepository();
      await repo.findActiveAcceptedRow("11111111-1111-4111-8111-111111111111");
      const sql = stub.captured[0].sql;
      // Must include the four forward-progress states explicitly.
      for (const state of ["accepted", "preparing", "ready", "dispensed"]) {
        assertEquals(
          sql.includes(`'${state}'`),
          true,
          `expected SQL to reference '${state}' in the IN-list`,
        );
      }
      // Must NOT reference 'rejected' — that's the whole point.
      assertEquals(sql.includes("'rejected'"), false);
    } finally {
      stub.restore();
    }
  },
});

// ---------------------------------------------------------------------------
// listForPharmacy
// ---------------------------------------------------------------------------

Deno.test({
  ...testOpts,
  name:
    "listForPharmacy — no status: WHERE pharmacy_tenant_id, ORDER BY created_at DESC, LIMIT $2",
  async fn() {
    const stub = stubPostgresQuery(() => ({ rows: [] }));
    try {
      const repo = new PharmacyInboxRepository();
      await repo.listForPharmacy(
        "66666666-6666-4666-8666-666666666666",
        { limit: 50 },
      );
      const call = stub.captured[0];
      assertEquals(call.sql.includes("WHERE pharmacy_tenant_id = $1"), true);
      assertEquals(call.sql.includes("ORDER BY created_at DESC"), true);
      assertEquals(call.sql.includes("LIMIT $2"), true);
      assertEquals(call.sql.includes("AND status ="), false);
      assertEquals(call.params, [
        "66666666-6666-4666-8666-666666666666",
        50,
      ]);
    } finally {
      stub.restore();
    }
  },
});

Deno.test({
  ...testOpts,
  name:
    "listForPharmacy — with status: AND status = $2 added; LIMIT becomes $3",
  async fn() {
    const stub = stubPostgresQuery(() => ({ rows: [] }));
    try {
      const repo = new PharmacyInboxRepository();
      await repo.listForPharmacy(
        "66666666-6666-4666-8666-666666666666",
        { limit: 20, status: "accepted" },
      );
      const call = stub.captured[0];
      assertEquals(call.sql.includes("AND status = $2"), true);
      assertEquals(call.sql.includes("LIMIT $3"), true);
      assertEquals(call.params, [
        "66666666-6666-4666-8666-666666666666",
        "accepted",
        20,
      ]);
    } finally {
      stub.restore();
    }
  },
});

// ---------------------------------------------------------------------------
// markAccepted
// ---------------------------------------------------------------------------

Deno.test({
  ...testOpts,
  name:
    "markAccepted — UPDATE … SET status='accepted', accepted_at, accepted_by_membership_id; WHERE id AND status='received'",
  async fn() {
    const stub = stubPostgresQuery(() => ({
      rows: [{
        ...INBOX_ROW_BASE,
        status: "accepted",
        accepted_at: "2026-05-13T03:00:00.000Z",
        accepted_by_membership_id: "bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb",
      }],
    }));
    try {
      const repo = new PharmacyInboxRepository();
      const updated = await repo.markAccepted(
        "99999999-9999-4999-8999-999999999999",
        {
          acceptedAt: "2026-05-13T03:00:00.000Z",
          acceptedByMembershipId: "bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb",
        },
      );
      assertEquals(updated?.status, "accepted");
      assertEquals(updated?.acceptedAt, "2026-05-13T03:00:00.000Z");

      const sql = stub.captured[0].sql;
      assertEquals(sql.includes("SET status = 'accepted'"), true);
      assertEquals(sql.includes("WHERE id = $1"), true);
      assertEquals(sql.includes("AND status = 'received'"), true);
      assertEquals(
        stub.captured[0].params[0],
        "99999999-9999-4999-8999-999999999999",
      );
      assertEquals(stub.captured[0].params[1], "2026-05-13T03:00:00.000Z");
      assertEquals(
        stub.captured[0].params[2],
        "bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb",
      );
    } finally {
      stub.restore();
    }
  },
});

Deno.test({
  ...testOpts,
  name: "markAccepted — returns null on race (no matching row)",
  async fn() {
    const stub = stubPostgresQuery(() => ({ rows: [] }));
    try {
      const repo = new PharmacyInboxRepository();
      const result = await repo.markAccepted(
        "99999999-9999-4999-8999-999999999999",
        { acceptedAt: "2026-05-13T03:00:00.000Z", acceptedByMembershipId: null },
      );
      assertEquals(result, null);
    } finally {
      stub.restore();
    }
  },
});

// ---------------------------------------------------------------------------
// markRejected
// ---------------------------------------------------------------------------

Deno.test({
  ...testOpts,
  name:
    "markRejected — UPDATE … SET status='rejected', rejected_at, membership, reason; WHERE id AND status='received'",
  async fn() {
    const stub = stubPostgresQuery(() => ({
      rows: [{
        ...INBOX_ROW_BASE,
        status: "rejected",
        rejected_at: "2026-05-13T04:00:00.000Z",
        rejected_by_membership_id: "bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb",
        rejection_reason: "out of stock",
      }],
    }));
    try {
      const repo = new PharmacyInboxRepository();
      const updated = await repo.markRejected(
        "99999999-9999-4999-8999-999999999999",
        {
          rejectedAt: "2026-05-13T04:00:00.000Z",
          rejectedByMembershipId: "bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb",
          reason: "out of stock",
        },
      );
      assertEquals(updated?.status, "rejected");
      assertEquals(updated?.rejectionReason, "out of stock");

      const sql = stub.captured[0].sql;
      assertEquals(sql.includes("SET status = 'rejected'"), true);
      assertEquals(sql.includes("AND status = 'received'"), true);
      assertEquals(stub.captured[0].params[3], "out of stock");
    } finally {
      stub.restore();
    }
  },
});

Deno.test({
  ...testOpts,
  name: "markRejected — null reason is forwarded as null",
  async fn() {
    const stub = stubPostgresQuery(() => ({
      rows: [{
        ...INBOX_ROW_BASE,
        status: "rejected",
        rejected_at: "2026-05-13T04:00:00.000Z",
        rejection_reason: null,
      }],
    }));
    try {
      const repo = new PharmacyInboxRepository();
      const updated = await repo.markRejected(
        "99999999-9999-4999-8999-999999999999",
        {
          rejectedAt: "2026-05-13T04:00:00.000Z",
          rejectedByMembershipId: null,
          reason: null,
        },
      );
      assertEquals(updated?.rejectionReason, null);
      assertEquals(stub.captured[0].params[3], null);
    } finally {
      stub.restore();
    }
  },
});

// ---------------------------------------------------------------------------
// markPreparing (Phase 2 PR 4)
// ---------------------------------------------------------------------------

Deno.test({
  ...testOpts,
  name:
    "markPreparing — UPDATE … SET status='preparing', preparation_started_at, preparation_started_by_membership_id; WHERE id AND status='accepted'",
  async fn() {
    const stub = stubPostgresQuery(() => ({
      rows: [{
        ...INBOX_ROW_BASE,
        status: "preparing",
        preparation_started_at: "2026-05-13T05:00:00.000Z",
        preparation_started_by_membership_id:
          "bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb",
      }],
    }));
    try {
      const repo = new PharmacyInboxRepository();
      const updated = await repo.markPreparing(
        "99999999-9999-4999-8999-999999999999",
        {
          preparationStartedAt: "2026-05-13T05:00:00.000Z",
          preparationStartedByMembershipId:
            "bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb",
        },
      );
      assertEquals(updated?.status, "preparing");
      assertEquals(
        updated?.preparationStartedAt,
        "2026-05-13T05:00:00.000Z",
      );
      assertEquals(
        updated?.preparationStartedByMembershipId,
        "bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb",
      );

      const sql = stub.captured[0].sql;
      assertEquals(sql.includes("SET status = 'preparing'"), true);
      assertEquals(
        sql.includes("preparation_started_at = $2::timestamptz"),
        true,
      );
      assertEquals(
        sql.includes("preparation_started_by_membership_id = $3"),
        true,
      );
      assertEquals(sql.includes("WHERE id = $1"), true);
      assertEquals(sql.includes("AND status = 'accepted'"), true);

      assertEquals(
        stub.captured[0].params[0],
        "99999999-9999-4999-8999-999999999999",
      );
      assertEquals(
        stub.captured[0].params[1],
        "2026-05-13T05:00:00.000Z",
      );
      assertEquals(
        stub.captured[0].params[2],
        "bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb",
      );
    } finally {
      stub.restore();
    }
  },
});

Deno.test({
  ...testOpts,
  name:
    "markPreparing — returns null when no row matches (race: status no longer 'accepted')",
  async fn() {
    const stub = stubPostgresQuery(() => ({ rows: [] }));
    try {
      const repo = new PharmacyInboxRepository();
      const result = await repo.markPreparing(
        "99999999-9999-4999-8999-999999999999",
        {
          preparationStartedAt: "2026-05-13T05:00:00.000Z",
          preparationStartedByMembershipId: null,
        },
      );
      assertEquals(result, null);
    } finally {
      stub.restore();
    }
  },
});

// ---------------------------------------------------------------------------
// Row mapping
// ---------------------------------------------------------------------------

Deno.test({
  ...testOpts,
  name:
    "row mapping — null lifecycle columns surface as null (not undefined), Date instances → ISO strings",
  async fn() {
    const stub = stubPostgresQuery(() => ({
      rows: [{
        ...INBOX_ROW_BASE,
        // Simulate a node-postgres `Date` value rather than ISO string.
        created_at: new Date("2026-05-13T02:00:00.000Z"),
        updated_at: new Date("2026-05-13T02:00:00.000Z"),
      }],
    }));
    try {
      const repo = new PharmacyInboxRepository();
      const row = await repo.findById(
        "99999999-9999-4999-8999-999999999999",
      );
      assertEquals(row?.acceptedAt, null);
      assertEquals(row?.acceptedByMembershipId, null);
      assertEquals(row?.rejectedAt, null);
      assertEquals(row?.rejectionReason, null);
      assertEquals(row?.preparationStartedAt, null);
      assertEquals(row?.preparationStartedByMembershipId, null);
      assertEquals(row?.createdAt, "2026-05-13T02:00:00.000Z");
      assertEquals(row?.updatedAt, "2026-05-13T02:00:00.000Z");
    } finally {
      stub.restore();
    }
  },
});
