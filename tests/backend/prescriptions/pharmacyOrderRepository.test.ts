/**
 * Phase 2 PR 5 — repository-level tests for `PharmacyOrderRepository`
 * and `PrescriptionItemFulfilmentRepository`. SQL shapes only — the
 * postgres driver is stubbed; we assert what the repo *sends* to the
 * DB, not what real Postgres returns.
 *
 * Coverage:
 *   PharmacyOrderRepository
 *     - findOpenByPrescriptionAndPharmacy uses the 3-state open
 *       filter; returns null on empty
 *     - createDraft inserts with status='draft', currency_code
 *       defaults to EUR
 *     - upsertItem uses ON CONFLICT (order_id, prescription_item_id);
 *       updates every mutable column; surfaces a NormalisedOrderLine
 *       payload faithfully
 *     - stampAssembled UPDATE WHERE status='draft' AND id=$1;
 *       returns null when no row matches (e.g. flipped to
 *       awaiting_payment by a parallel request)
 *
 *   PrescriptionItemFulfilmentRepository
 *     - upsertForAssembly uses ON CONFLICT (prescription_item_id)
 *       and updates status / last_order_id while leaving
 *       remaining_quantity unchanged
 *     - findByPrescriptionItemIds emits IN-list query, returns Map
 */

import {
  assertEquals,
  assertStrictEquals,
} from "https://deno.land/std@0.224.0/assert/mod.ts";
import { PharmacyOrderRepository } from "../../../backend/modules/prescriptions/repositories/pharmacyOrderRepository.ts";
import { PrescriptionItemFulfilmentRepository } from "../../../backend/modules/prescriptions/repositories/prescriptionItemFulfilmentRepository.ts";
import { postgresService } from "../../../backend/shared/services/postgresService.ts";
import type { NormalisedOrderLine } from "../../../backend/modules/prescriptions/types/index.ts";

const testOpts = { sanitizeResources: false, sanitizeOps: false } as const;

interface CapturedQuery {
  sql: string;
  params: unknown[];
}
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
      (postgresService as unknown as { query: typeof original }).query =
        original;
    },
  };
}

const ORDER_ROW_BASE = {
  id: "aa111111-aaaa-4aaa-8aaa-aaaaaaaaaaaa",
  prescription_id: "11111111-1111-4111-8111-111111111111",
  refill_request_id: null,
  pharmacy_tenant_id: "66666666-6666-4666-8666-666666666666",
  created_by_membership_id: "bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb",
  patient_id: "22222222-2222-4222-8222-222222222222",
  status: "draft",
  partial_order_reason: null,
  payment_id: null,
  total_amount: null,
  reimbursed_amount: null,
  patient_due_amount: null,
  currency_code: "EUR",
  assembled_at: null,
  assembled_by_membership_id: null,
  created_at: "2026-05-13T03:00:00.000Z",
  updated_at: "2026-05-13T03:00:00.000Z",
  paid_at: null,
  cancelled_at: null,
  cancellation_reason: null,
} as const;

const ITEM_ROW_BASE = {
  id: "cc333333-cccc-4ccc-8ccc-cccccccccccc",
  order_id: "aa111111-aaaa-4aaa-8aaa-aaaaaaaaaaaa",
  prescription_item_id: "dd444444-dddd-4ddd-8ddd-dddddddddddd",
  stock_item_id: null,
  dispensed_medication_code: "MED-EXACT",
  dispensed_medication_name: "Doliprane 1000mg",
  is_generic_substitution: false,
  quantity: "30",
  unit_price: null,
  reimbursement_rate: null,
  status: "selected",
  unavailable_reason: null,
  patient_choice: null,
  created_at: "2026-05-13T03:00:00.000Z",
} as const;

// ---------------------------------------------------------------------------
// PharmacyOrderRepository
// ---------------------------------------------------------------------------

Deno.test({
  ...testOpts,
  name:
    "findOpenByPrescriptionAndPharmacy — SELECT WHERE prescription_id, pharmacy_tenant_id, status IN open-set; LIMIT 1",
  async fn() {
    const stub = stubPostgresQuery(() => ({ rows: [{ ...ORDER_ROW_BASE }] }));
    try {
      const repo = new PharmacyOrderRepository();
      const result = await repo.findOpenByPrescriptionAndPharmacy(
        ORDER_ROW_BASE.prescription_id,
        ORDER_ROW_BASE.pharmacy_tenant_id,
      );
      assertStrictEquals(result?.status, "draft");
      const sql = stub.captured[0].sql;
      assertEquals(sql.includes("WHERE prescription_id = $1"), true);
      assertEquals(sql.includes("AND pharmacy_tenant_id = $2"), true);
      assertEquals(sql.includes("'draft'"), true);
      assertEquals(sql.includes("'awaiting_patient_confirmation'"), true);
      assertEquals(sql.includes("'awaiting_payment'"), true);
      assertEquals(sql.includes("LIMIT 1"), true);
      assertEquals(stub.captured[0].params, [
        ORDER_ROW_BASE.prescription_id,
        ORDER_ROW_BASE.pharmacy_tenant_id,
      ]);
    } finally {
      stub.restore();
    }
  },
});

Deno.test({
  ...testOpts,
  name: "findOpenByPrescriptionAndPharmacy — returns null on no row",
  async fn() {
    const stub = stubPostgresQuery(() => ({ rows: [] }));
    try {
      const repo = new PharmacyOrderRepository();
      const result = await repo.findOpenByPrescriptionAndPharmacy("a", "b");
      assertStrictEquals(result, null);
    } finally {
      stub.restore();
    }
  },
});

Deno.test({
  ...testOpts,
  name:
    "createDraft — INSERT status='draft', currency default EUR, returns assembled row mapped to PharmacyOrder",
  async fn() {
    const stub = stubPostgresQuery(() => ({ rows: [{ ...ORDER_ROW_BASE }] }));
    try {
      const repo = new PharmacyOrderRepository();
      const result = await repo.createDraft({
        prescriptionId: ORDER_ROW_BASE.prescription_id,
        pharmacyTenantId: ORDER_ROW_BASE.pharmacy_tenant_id,
        patientId: ORDER_ROW_BASE.patient_id,
        createdByMembershipId: ORDER_ROW_BASE.created_by_membership_id,
      });
      assertStrictEquals(result.status, "draft");
      assertStrictEquals(result.currencyCode, "EUR");
      const sql = stub.captured[0].sql;
      assertEquals(sql.includes("INSERT INTO pharmacy_orders"), true);
      assertEquals(sql.includes("'draft'"), true);
      assertEquals(sql.includes("COALESCE($5, 'EUR')"), true);
    } finally {
      stub.restore();
    }
  },
});

Deno.test({
  ...testOpts,
  name:
    "upsertItem — INSERT ... ON CONFLICT (order_id, prescription_item_id) DO UPDATE; rewrites every mutable column",
  async fn() {
    const stub = stubPostgresQuery(() => ({ rows: [{ ...ITEM_ROW_BASE }] }));
    try {
      const repo = new PharmacyOrderRepository();
      const line: NormalisedOrderLine = {
        prescriptionItemId: ITEM_ROW_BASE.prescription_item_id,
        fulfilmentKind: "exact",
        quantity: 30,
        stockItemId: null,
        dispensedMedicationCode: "MED-EXACT",
        dispensedMedicationName: "Doliprane 1000mg",
        isGenericSubstitution: false,
        status: "selected",
        unavailableReason: null,
        patientChoice: null,
        unitPrice: 3.4,
        reimbursementRate: 65,
      };
      const result = await repo.upsertItem(
        ITEM_ROW_BASE.order_id,
        line,
      );
      assertStrictEquals(result.status, "selected");
      assertStrictEquals(result.quantity, 30);

      const sql = stub.captured[0].sql;
      assertEquals(sql.includes("INSERT INTO pharmacy_order_items"), true);
      assertEquals(
        sql.includes("ON CONFLICT (order_id, prescription_item_id)"),
        true,
      );
      assertEquals(sql.includes("DO UPDATE"), true);
      // Every mutable column appears on the SET list.
      for (
        const col of [
          "stock_item_id",
          "dispensed_medication_code",
          "dispensed_medication_name",
          "is_generic_substitution",
          "quantity",
          "unit_price",
          "reimbursement_rate",
          "status",
          "unavailable_reason",
          "patient_choice",
        ]
      ) {
        assertEquals(
          sql.includes(`${col} `),
          true,
          `expected column ${col} in upsert SQL`,
        );
      }

      // The status column is `pharmacy_order_items.status`, set from
      // `EXCLUDED.status`, derived from `line.status`.
      assertEquals(stub.captured[0].params[9], "selected");
      assertEquals(stub.captured[0].params[10], null);
      assertEquals(stub.captured[0].params[11], null);
    } finally {
      stub.restore();
    }
  },
});

Deno.test({
  ...testOpts,
  name:
    "upsertItem — generic line surfaces stock_item_id + is_generic_substitution=true + patient_choice",
  async fn() {
    const stub = stubPostgresQuery(() => ({
      rows: [{
        ...ITEM_ROW_BASE,
        stock_item_id: "ee555555-eeee-4eee-8eee-eeeeeeeeeeee",
        is_generic_substitution: true,
        dispensed_medication_code: "MED-GENERIC",
        status: "substituted",
        patient_choice: "accepted_generic",
      }],
    }));
    try {
      const repo = new PharmacyOrderRepository();
      const line: NormalisedOrderLine = {
        prescriptionItemId: ITEM_ROW_BASE.prescription_item_id,
        fulfilmentKind: "generic",
        quantity: 30,
        stockItemId: "ee555555-eeee-4eee-8eee-eeeeeeeeeeee",
        dispensedMedicationCode: "MED-GENERIC",
        dispensedMedicationName: "Paracetamol Generic 1000mg",
        isGenericSubstitution: true,
        status: "substituted",
        unavailableReason: null,
        patientChoice: "accepted_generic",
        unitPrice: null,
        reimbursementRate: null,
      };
      const result = await repo.upsertItem(
        ITEM_ROW_BASE.order_id,
        line,
      );
      assertStrictEquals(result.isGenericSubstitution, true);
      assertStrictEquals(
        result.stockItemId,
        "ee555555-eeee-4eee-8eee-eeeeeeeeeeee",
      );
      assertStrictEquals(result.patientChoice, "accepted_generic");

      // params[2] = stock_item_id; params[5] = is_generic_substitution; params[11] = patient_choice
      assertEquals(
        stub.captured[0].params[2],
        "ee555555-eeee-4eee-8eee-eeeeeeeeeeee",
      );
      assertEquals(stub.captured[0].params[5], true);
      assertEquals(stub.captured[0].params[11], "accepted_generic");
    } finally {
      stub.restore();
    }
  },
});

Deno.test({
  ...testOpts,
  name:
    "stampAssembled — UPDATE assembled_at + membership; guarded WHERE status='draft'",
  async fn() {
    const stub = stubPostgresQuery(() => ({
      rows: [{
        ...ORDER_ROW_BASE,
        assembled_at: "2026-05-13T04:00:00.000Z",
        assembled_by_membership_id: ORDER_ROW_BASE.created_by_membership_id,
      }],
    }));
    try {
      const repo = new PharmacyOrderRepository();
      const result = await repo.stampAssembled(
        ORDER_ROW_BASE.id,
        ORDER_ROW_BASE.created_by_membership_id,
      );
      assertStrictEquals(
        result?.assembledAt,
        "2026-05-13T04:00:00.000Z",
      );
      const sql = stub.captured[0].sql;
      assertEquals(sql.includes("UPDATE pharmacy_orders"), true);
      assertEquals(sql.includes("SET assembled_at = now()"), true);
      assertEquals(sql.includes("assembled_by_membership_id = $2"), true);
      assertEquals(sql.includes("WHERE id = $1"), true);
      assertEquals(sql.includes("AND status = 'draft'"), true);
    } finally {
      stub.restore();
    }
  },
});

Deno.test({
  ...testOpts,
  name: "stampAssembled — returns null when no matching draft row",
  async fn() {
    // Simulates the order having been flipped to awaiting_payment
    // by a parallel request.
    const stub = stubPostgresQuery(() => ({ rows: [] }));
    try {
      const repo = new PharmacyOrderRepository();
      const result = await repo.stampAssembled(ORDER_ROW_BASE.id, null);
      assertStrictEquals(result, null);
    } finally {
      stub.restore();
    }
  },
});

Deno.test({
  ...testOpts,
  name: "listItems — ORDER BY created_at ASC, id ASC",
  async fn() {
    const stub = stubPostgresQuery(() => ({
      rows: [{ ...ITEM_ROW_BASE }, { ...ITEM_ROW_BASE, id: "x" }],
    }));
    try {
      const repo = new PharmacyOrderRepository();
      const result = await repo.listItems(ORDER_ROW_BASE.id);
      assertEquals(result.length, 2);
      const sql = stub.captured[0].sql;
      assertEquals(sql.includes("ORDER BY created_at ASC, id ASC"), true);
    } finally {
      stub.restore();
    }
  },
});

// ---------------------------------------------------------------------------
// PrescriptionItemFulfilmentRepository
// ---------------------------------------------------------------------------

Deno.test({
  ...testOpts,
  name:
    "upsertForAssembly — INSERT ... ON CONFLICT (prescription_item_id); update sets status + last_order_id only",
  async fn() {
    const stub = stubPostgresQuery(() => ({ rows: [] }));
    try {
      const repo = new PrescriptionItemFulfilmentRepository();
      await repo.upsertForAssembly({
        prescriptionItemId: "dd444444-dddd-4ddd-8ddd-dddddddddddd",
        remainingQuantityOnInsert: 30,
        status: "selected",
        lastOrderId: "aa111111-aaaa-4aaa-8aaa-aaaaaaaaaaaa",
      });
      const sql = stub.captured[0].sql;
      assertEquals(
        sql.includes("INSERT INTO prescription_item_fulfilment_status"),
        true,
      );
      assertEquals(
        sql.includes("ON CONFLICT (prescription_item_id)"),
        true,
      );
      assertEquals(sql.includes("DO UPDATE"), true);
      assertEquals(sql.includes("SET status        = EXCLUDED.status"), true);
      assertEquals(
        sql.includes("last_order_id = EXCLUDED.last_order_id"),
        true,
      );
      // remaining_quantity is NOT in the SET clause (it's only set on
      // INSERT so we don't downgrade a partial-dispense counter when
      // the pharmacist re-assembles).
      assertEquals(
        sql.includes("remaining_quantity = EXCLUDED.remaining_quantity"),
        false,
      );
      assertEquals(
        sql.includes("fulfilled_quantity = EXCLUDED.fulfilled_quantity"),
        false,
      );
    } finally {
      stub.restore();
    }
  },
});

Deno.test({
  ...testOpts,
  name:
    "findByPrescriptionItemIds — IN-list query, returns Map keyed by prescription_item_id",
  async fn() {
    const stub = stubPostgresQuery(() => ({
      rows: [
        {
          prescription_item_id: "dd444444-dddd-4ddd-8ddd-dddddddddddd",
          status: "selected",
          last_order_id: "aa111111-aaaa-4aaa-8aaa-aaaaaaaaaaaa",
        },
      ],
    }));
    try {
      const repo = new PrescriptionItemFulfilmentRepository();
      const result = await repo.findByPrescriptionItemIds([
        "dd444444-dddd-4ddd-8ddd-dddddddddddd",
        "ee555555-eeee-4eee-8eee-eeeeeeeeeeee",
      ]);
      assertStrictEquals(result.size, 1);
      assertStrictEquals(
        result.get("dd444444-dddd-4ddd-8ddd-dddddddddddd")?.status,
        "selected",
      );
      const sql = stub.captured[0].sql;
      assertEquals(sql.includes("IN ($1, $2)"), true);
    } finally {
      stub.restore();
    }
  },
});

Deno.test({
  ...testOpts,
  name:
    "findByPrescriptionItemIds — empty input → empty Map, no DB call",
  async fn() {
    const stub = stubPostgresQuery(() => ({ rows: [] }));
    try {
      const repo = new PrescriptionItemFulfilmentRepository();
      const result = await repo.findByPrescriptionItemIds([]);
      assertStrictEquals(result.size, 0);
      assertEquals(stub.captured.length, 0);
    } finally {
      stub.restore();
    }
  },
});
