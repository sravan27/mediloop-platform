/**
 * Low-stock detection — idempotent events and proposal creation.
 */

import {
  assert,
  assertEquals,
} from "https://deno.land/std@0.224.0/assert/mod.ts";
import { LowStockDetectionService } from "../../../backend/modules/prescriptions/services/lowStockDetectionService.ts";
import type { PharmacyStockItem } from "../../../backend/modules/prescriptions/types/index.ts";
import type { ReorderProposal } from "../../../backend/modules/prescriptions/types/pharmacy.ts";

const PHARMACY_TENANT_ID = "33333333-3333-4333-8333-333333333333";
const STOCK_ITEM_ID = "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa";
const PROPOSAL_ID = "bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb";

function makeItem(overrides: Partial<PharmacyStockItem> = {}): PharmacyStockItem {
  return {
    id: STOCK_ITEM_ID,
    pharmacyTenantId: PHARMACY_TENANT_ID,
    medicationCatalogId: null,
    medicationCode: "MED-001",
    medicationCodeSystem: "ATC",
    medicationName: "Secret Medicine",
    activeSubstance: "substance-x",
    genericGroupCode: null,
    quantityAvailable: 2,
    quantityReserved: 0,
    reorderThreshold: 10,
    reorderQuantity: 20,
    availabilityStatus: "low_stock",
    supplierReference: null,
    expiryDate: null,
    batchNumber: null,
    unitCost: null,
    salePrice: null,
    reimbursementRate: null,
    createdAt: "2026-01-01T00:00:00.000Z",
    updatedAt: "2026-01-01T00:00:00.000Z",
    ...overrides,
  } as PharmacyStockItem;
}

function makeProposal(): ReorderProposal {
  return {
    id: PROPOSAL_ID,
    pharmacyTenantId: PHARMACY_TENANT_ID,
    stockItemId: STOCK_ITEM_ID,
    b2bSupplierProductId: null,
    suggestedQuantity: 20,
    reason: "quantity_at_or_below_reorder_threshold",
    status: "pending",
    approvedByUserId: null,
    approvedAt: null,
    rejectedAt: null,
    rejectionReason: null,
    resultingSupplierOrderId: null,
    createdAt: "2026-01-01T00:00:00.000Z",
  };
}

Deno.test("detection: emits low_stock and reorder_proposed once per item", async () => {
  const outboxEvents: Array<{ eventType: string; payload: Record<string, unknown> }> =
    [];
  let activeAlert: { stockItemId: string } | null = null;

  const service = new LowStockDetectionService(
    {} as never,
    {
      findPendingForStockItem: () => Promise.resolve(null),
      insertPending: (input: {
        pharmacyTenantId: string;
        stockItemId: string;
        suggestedQuantity: number;
        reason: string;
      }) => {
        assertEquals(input.reason, "quantity_at_or_below_reorder_threshold");
        assert(!String(input.reason).includes("Secret"));
        return Promise.resolve(makeProposal());
      },
    } as never,
    {
      findUniqueActiveProductIdForMedication: () => Promise.resolve(null),
    } as never,
    {
      findActiveForStockItem: () => Promise.resolve(activeAlert),
      tryInsertActive: (input: {
        stockItemId: string;
        pharmacyTenantId: string;
        reorderProposalId: string;
        notifiedAt: string;
      }) => {
        if (activeAlert) return Promise.resolve(null);
        activeAlert = { stockItemId: input.stockItemId };
        return Promise.resolve({
          stockItemId: input.stockItemId,
          pharmacyTenantId: input.pharmacyTenantId,
          active: true,
          reorderProposalId: input.reorderProposalId,
          firstDetectedAt: input.notifiedAt,
          lastNotifiedAt: input.notifiedAt,
          clearedAt: null,
        });
      },
      clearActive: () => {
        activeAlert = null;
        return Promise.resolve();
      },
    } as never,
    {
      appendEvent: (input: {
        eventType: string;
        payload?: Record<string, unknown>;
      }) => {
        outboxEvents.push({
          eventType: input.eventType,
          payload: (input.payload ?? {}) as Record<string, unknown>,
        });
        return Promise.resolve({ id: "outbox-1" } as never);
      },
    } as never,
    async (fn) => fn({ query: async () => ({ rows: [] }) } as never),
  );

  const first = await service.processStockItem(makeItem());
  assertEquals(first.outcome, "detected");
  assertEquals(outboxEvents.length, 2);
  assertEquals(outboxEvents[0].eventType, "stock.low_stock_detected");
  assertEquals(outboxEvents[1].eventType, "stock.reorder_proposed");
  assertEquals(outboxEvents[0].payload.stockItemId, STOCK_ITEM_ID);
  assertEquals(outboxEvents[0].payload.reorderProposalId, PROPOSAL_ID);
  assertEquals(outboxEvents[0].payload.pharmacyTenantId, PHARMACY_TENANT_ID);
  assert(!("medicationName" in outboxEvents[0].payload));

  const second = await service.processStockItem(makeItem());
  assertEquals(second.outcome, "skipped_duplicate");
  assertEquals(outboxEvents.length, 2);
});

Deno.test("detection: clears active alert when stock recovers", async () => {
  let cleared = false;
  const service = new LowStockDetectionService(
    {} as never,
    {} as never,
    {} as never,
    {
      findActiveForStockItem: () =>
        Promise.resolve({
          stockItemId: STOCK_ITEM_ID,
          pharmacyTenantId: PHARMACY_TENANT_ID,
          active: true,
          reorderProposalId: PROPOSAL_ID,
          firstDetectedAt: "2026-01-01T00:00:00.000Z",
          lastNotifiedAt: "2026-01-01T00:00:00.000Z",
          clearedAt: null,
        }),
      tryInsertActive: () => Promise.resolve(null),
      clearActive: () => {
        cleared = true;
        return Promise.resolve();
      },
    } as never,
    { appendEvent: () => Promise.resolve({ id: "x" } as never) } as never,
    async (fn) => fn({ query: async () => ({ rows: [] }) } as never),
  );

  const result = await service.processStockItem(
    makeItem({ quantityAvailable: 50, availabilityStatus: "in_stock" }),
  );
  assertEquals(result.outcome, "cleared");
  assert(cleared);
});

Deno.test("detection: does not create supplier orders", async () => {
  const service = new LowStockDetectionService(
    {} as never,
    {
      findPendingForStockItem: () => Promise.resolve(makeProposal()),
      insertPending: () => {
        throw new Error("should reuse pending proposal");
      },
    } as never,
    {} as never,
    {
      findActiveForStockItem: () => Promise.resolve(null),
      tryInsertActive: () =>
        Promise.resolve({
          stockItemId: STOCK_ITEM_ID,
          pharmacyTenantId: PHARMACY_TENANT_ID,
          active: true,
          reorderProposalId: PROPOSAL_ID,
          firstDetectedAt: "2026-01-01T00:00:00.000Z",
          lastNotifiedAt: "2026-01-01T00:00:00.000Z",
          clearedAt: null,
        }),
      clearActive: () => Promise.resolve(),
    } as never,
    { appendEvent: () => Promise.resolve({ id: "x" } as never) } as never,
    async (fn) => fn({ query: async () => ({ rows: [] }) } as never),
  );

  const result = await service.processStockItem(makeItem());
  assertEquals(result.outcome, "detected");
});
