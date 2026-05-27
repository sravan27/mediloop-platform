/**
 * Unit tests for `PharmacyOrderAssemblyService` — Phase 2 PR 5.
 *
 * Tests stub every repository / outbox / audit / tx dep so we can
 * exercise the orchestrator in isolation. End-to-end + DB-shape
 * coverage lives in the repo tests; here we focus on:
 *
 *   - guards (auth / role / tenant / inbox status / cross-pharmacy)
 *   - body validation pass-through (only spot checks; the matrix is
 *     covered by orderAssemblyValidator.test.ts)
 *   - the *control flow* invariants:
 *       * create-vs-update branch
 *       * "no stock mutation" — service never calls a write on the
 *         stock repo (we use a stub that fails on any call other
 *         than the allowed read)
 *       * idempotent re-assemble updates existing draft
 *       * concurrent_assembly 23505 path
 *       * order_locked_for_assembly when the existing order is past
 *         draft
 *   - per-scenario coverage matching the PR brief:
 *       * exact full
 *       * generic accepted
 *       * generic refused (line goes to unavailable)
 *       * partial available + wants_later_delivery
 *       * partial available + transfer_remaining_to_other_pharmacy
 *       * unavailable
 *       * deferred + wants_later_delivery
 *
 * The fulfilment repo's UPSERT shape was already proved in
 * pharmacyOrderRepository.test.ts; here we only verify that the
 * service called it once per line with the right (kind → status)
 * mapping.
 */

import {
  assertEquals,
  assertRejects,
  assertStrictEquals,
} from "https://deno.land/std@0.224.0/assert/mod.ts";
import { PharmacyOrderAssemblyService } from "../../../backend/modules/prescriptions/services/pharmacyOrderAssemblyService.ts";
import { PrescriptionServiceError } from "../../../backend/modules/prescriptions/services/errors.ts";
import type { PrescriptionActor } from "../../../backend/modules/prescriptions/services/prescriptionService.ts";
import type {
  AssembleOrderInput,
  NormalisedOrderLine,
  PharmacyInboxItem,
  PharmacyInboxStatus,
  PharmacyOrder,
  PharmacyOrderItem,
  PharmacyOrderStatus,
  PharmacyStockItem,
  Prescription,
  PrescriptionItem,
} from "../../../backend/modules/prescriptions/types/index.ts";
import type { QueryRunner } from "../../../backend/shared/services/transaction.ts";

const testOpts = { sanitizeResources: false, sanitizeOps: false } as const;

const RX_ID = "11111111-1111-4111-8111-111111111111";
const RX_ITEM_1 = "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa";
const RX_ITEM_2 = "bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb";
const PROF_TENANT = "44444444-4444-4444-8444-444444444444";
const PHARMACY_TENANT = "66666666-6666-4666-8666-666666666666";
const OTHER_PHARMACY = "77777777-7777-4777-8777-777777777777";
const INBOX_ID = "99999999-9999-4999-8999-999999999999";
const PATIENT_ID = "22222222-2222-4222-8222-222222222222";
const PHARMACIST_ID = "cccccccc-cccc-4ccc-8ccc-cccccccccccc";
const PHARMACIST_MEMBERSHIP = "dddddddd-dddd-4ddd-8ddd-dddddddddddd";
const ORDER_ID = "eeeeeeee-eeee-4eee-8eee-eeeeeeeeeeee";
const STOCK_GENERIC_1 = "f0000000-0000-4000-8000-000000000000";
function fakeRx(overrides: Partial<Prescription> = {}): Prescription {
  return {
    id: RX_ID,
    countryCode: "FR",
    patientId: PATIENT_ID,
    animalId: null,
    prescriberUserId: "33333333-3333-4333-8333-333333333333",
    professionalTenantId: PROF_TENANT,
    createdByMembershipId: "55555555-5555-4555-8555-555555555555",
    prescriberType: "doctor",
    prescriptionType: "normal",
    recurrenceType: "one_off",
    status: "sent_to_pharmacy",
    secureControlStatus: "not_secure",
    officialSystemStatus: "not_submitted",
    prescriptionSecurityLevel: "internal",
    jurisdiction: "FR",
    officialSubmissionStatus: "unavailable",
    clinicalContext: null,
    officialPrescriptionId: null,
    officialPrescriptionQrPayloadRef: null,
    signedDocumentFileId: null,
    expiresAt: null,
    signedAt: "2026-05-13T01:00:00.000Z",
    cancelledAt: null,
    cancellationReason: null,
    createdAt: "2026-05-13T00:00:00.000Z",
    updatedAt: "2026-05-13T03:00:00.000Z",
    ...overrides,
  } as Prescription;
}

function fakeItem(
  overrides: Partial<PrescriptionItem> = {},
): PrescriptionItem {
  return {
    id: RX_ITEM_1,
    prescriptionId: RX_ID,
    medicationCode: "MED-EXACT",
    medicationCodeSystem: "CIS",
    medicationName: "Doliprane 1000mg",
    activeSubstance: "paracetamol",
    dosageForm: "tablet",
    strength: "1000mg",
    prescribedQuantity: 30,
    unit: "tablet",
    boxSize: null,
    doseAmount: null,
    doseUnit: null,
    frequencyPerDay: null,
    durationDays: null,
    route: null,
    substitutionAllowed: true,
    genericGroupCode: "GRP-PARA-1000",
    isControlledOrSecured: false,
    instructions: null,
    structuredDosage: null,
    createdAt: "2026-05-13T00:00:00.000Z",
    ...overrides,
  };
}

function fakeInbox(
  overrides: Partial<PharmacyInboxItem> = {},
): PharmacyInboxItem {
  return {
    id: INBOX_ID,
    prescriptionId: RX_ID,
    pharmacyTenantId: PHARMACY_TENANT,
    sentByUserId: PATIENT_ID,
    routedByMembershipId: null,
    patientId: PATIENT_ID,
    status: "preparing",
    createdAt: "2026-05-13T02:00:00.000Z",
    viewedAt: null,
    acceptedAt: "2026-05-13T02:30:00.000Z",
    acceptedByMembershipId: PHARMACIST_MEMBERSHIP,
    rejectedAt: null,
    rejectedByMembershipId: null,
    rejectionReason: null,
    preparationStartedAt: "2026-05-13T03:00:00.000Z",
    preparationStartedByMembershipId: PHARMACIST_MEMBERSHIP,
    refillRequestId: null,
    updatedAt: "2026-05-13T03:00:00.000Z",
    ...overrides,
  } as PharmacyInboxItem;
}

function fakeOrder(overrides: Partial<PharmacyOrder> = {}): PharmacyOrder {
  return {
    id: ORDER_ID,
    prescriptionId: RX_ID,
    refillRequestId: null,
    pharmacyTenantId: PHARMACY_TENANT,
    createdByMembershipId: PHARMACIST_MEMBERSHIP,
    patientId: PATIENT_ID,
    status: "draft",
    partialOrderReason: null,
    paymentId: null,
    totalAmount: null,
    reimbursedAmount: null,
    patientDueAmount: null,
    currencyCode: "EUR",
    assembledAt: null,
    assembledByMembershipId: null,
    lockedForPaymentAt: null,
    lockedByMembershipId: null,
    createdAt: "2026-05-13T04:00:00.000Z",
    updatedAt: "2026-05-13T04:00:00.000Z",
    paidAt: null,
    cancelledAt: null,
    cancellationReason: null,
    ...overrides,
  };
}

function fakeStock(
  overrides: Partial<PharmacyStockItem> = {},
): PharmacyStockItem {
  return {
    id: STOCK_GENERIC_1,
    pharmacyTenantId: PHARMACY_TENANT,
    medicationCatalogId: null,
    medicationCode: "MED-GENERIC",
    medicationCodeSystem: "CIS",
    medicationName: "Paracetamol Generic 1000mg",
    activeSubstance: "paracetamol",
    genericGroupCode: "GRP-PARA-1000",
    quantityAvailable: 200,
    quantityReserved: 0,
    reorderThreshold: 5,
    reorderQuantity: 50,
    availabilityStatus: "in_stock",
    supplierReference: null,
    expiryDate: "2027-01-01",
    batchNumber: null,
    unitCost: 1.0,
    salePrice: 2.5,
    reimbursementRate: 65,
    createdAt: "2026-05-13T00:00:00.000Z",
    updatedAt: "2026-05-13T00:00:00.000Z",
    ...overrides,
  } as PharmacyStockItem;
}

const PHARMACIST_ACTOR: PrescriptionActor = {
  userId: PHARMACIST_ID,
  role: "pharmacist",
  tenantId: PHARMACY_TENANT,
  membershipId: PHARMACIST_MEMBERSHIP,
  ipAddress: "127.0.0.1",
  userAgent: "test",
  requestId: "req-asm-1",
};

interface ServiceCalls {
  inboxFindById: string[];
  rxFindById: string[];
  rxListItems: string[];
  stockFindByIds: Array<{ pharmacyId: string; ids: ReadonlyArray<string> }>;
  /**
   * Anything other than `findByIds` on the stock repo counts as a
   * mutation; the test rig blows up if it sees one (proves
   * "no stock mutation").
   */
  stockMutations: string[];
  orderFindOpen: Array<{ prescriptionId: string; pharmacyId: string }>;
  orderCreateDraft: Array<{
    prescriptionId: string;
    pharmacyId: string;
    membership: string | null;
  }>;
  orderUpsertItem: Array<{ orderId: string; line: NormalisedOrderLine }>;
  orderStampAssembled: Array<{ orderId: string; membership: string | null }>;
  fulfilmentUpsert: Array<{
    prescriptionItemId: string;
    status: string;
    lastOrderId: string;
    remainingOnInsert: number;
  }>;
  outbox: Array<{ eventType: string; payload: Record<string, unknown> }>;
  audit: Array<{ purpose: string; metadata: Record<string, unknown> }>;
  tx: { started: number; committed: number; rolledBack: number };
}

function makeService(opts: {
  inbox?: PharmacyInboxItem | null;
  rx?: Prescription | null;
  items?: PrescriptionItem[];
  /** Pre-existing open order (drives the "update existing" branch). */
  existingOpenOrder?: PharmacyOrder | null;
  /** What the order returned by createDraft looks like. */
  createdOrder?: PharmacyOrder;
  /** Each `upsertItem` returns the persisted PharmacyOrderItem. */
  upsertItemReturns?: (line: NormalisedOrderLine, orderId: string) => PharmacyOrderItem;
  /** What `stampAssembled` returns (null => order_locked_for_assembly). */
  stampReturns?: PharmacyOrder | null;
  /** Pre-resolved stock items returned by `findByIds`. */
  resolvedStock?: PharmacyStockItem[];
  createDraftThrows?: unknown;
  auditThrows?: boolean;
} = {}): { service: PharmacyOrderAssemblyService; calls: ServiceCalls } {
  const calls: ServiceCalls = {
    inboxFindById: [],
    rxFindById: [],
    rxListItems: [],
    stockFindByIds: [],
    stockMutations: [],
    orderFindOpen: [],
    orderCreateDraft: [],
    orderUpsertItem: [],
    orderStampAssembled: [],
    fulfilmentUpsert: [],
    outbox: [],
    audit: [],
    tx: { started: 0, committed: 0, rolledBack: 0 },
  };

  const inboxRepo = {
    findById: (id: string) => {
      calls.inboxFindById.push(id);
      return Promise.resolve(opts.inbox === undefined ? null : opts.inbox);
    },
  } as unknown as ConstructorParameters<typeof PharmacyOrderAssemblyService>[0];

  const prescriptionRepo = {
    findById: (id: string) => {
      calls.rxFindById.push(id);
      return Promise.resolve(opts.rx === undefined ? null : opts.rx);
    },
    listItems: (id: string) => {
      calls.rxListItems.push(id);
      return Promise.resolve(opts.items ?? []);
    },
  } as unknown as ConstructorParameters<typeof PharmacyOrderAssemblyService>[1];

  let orderState: PharmacyOrder | null = opts.existingOpenOrder === undefined
    ? null
    : opts.existingOpenOrder;

  const orderRepo = {
    findOpenByPrescriptionAndPharmacy: (
      prescriptionId: string,
      pharmacyId: string,
    ) => {
      calls.orderFindOpen.push({ prescriptionId, pharmacyId });
      return Promise.resolve(orderState);
    },
    createDraft: (input: {
      prescriptionId: string;
      pharmacyTenantId: string;
      patientId: string;
      createdByMembershipId: string | null;
    }) => {
      calls.orderCreateDraft.push({
        prescriptionId: input.prescriptionId,
        pharmacyId: input.pharmacyTenantId,
        membership: input.createdByMembershipId,
      });
      if (opts.createDraftThrows !== undefined) {
        return Promise.reject(opts.createDraftThrows);
      }
      const created = opts.createdOrder ?? fakeOrder();
      orderState = created;
      return Promise.resolve(created);
    },
    upsertItem: (orderId: string, line: NormalisedOrderLine) => {
      calls.orderUpsertItem.push({ orderId, line });
      const fn = opts.upsertItemReturns ?? defaultUpsertItem;
      return Promise.resolve(fn(line, orderId));
    },
    stampAssembled: (orderId: string, membership: string | null) => {
      calls.orderStampAssembled.push({ orderId, membership });
      if (opts.stampReturns === undefined) {
        // Default success: return a copy with assembled_at stamped
        const base = orderState ?? fakeOrder();
        return Promise.resolve({
          ...base,
          id: orderId,
          assembledAt: "2026-05-13T04:30:00.000Z",
          assembledByMembershipId: membership,
        });
      }
      return Promise.resolve(opts.stampReturns);
    },
  } as unknown as ConstructorParameters<typeof PharmacyOrderAssemblyService>[2];

  const fulfilmentRepo = {
    upsertForAssembly: (input: {
      prescriptionItemId: string;
      remainingQuantityOnInsert: number;
      status: string;
      lastOrderId: string;
    }) => {
      calls.fulfilmentUpsert.push({
        prescriptionItemId: input.prescriptionItemId,
        status: input.status,
        lastOrderId: input.lastOrderId,
        remainingOnInsert: input.remainingQuantityOnInsert,
      });
      return Promise.resolve();
    },
  } as unknown as ConstructorParameters<typeof PharmacyOrderAssemblyService>[3];

  // Stock repo: only `findByIds` is allowed. Anything else marks
  // stockMutations[] so the test asserts no stock mutation happened.
  const stockRepoHandler = {
    get(_target: unknown, prop: string) {
      if (prop === "findByIds") {
        return (pharmacyId: string, ids: ReadonlyArray<string>) => {
          calls.stockFindByIds.push({ pharmacyId, ids });
          const map = new Map<string, PharmacyStockItem>();
          for (const s of opts.resolvedStock ?? []) map.set(s.id, s);
          return Promise.resolve(map);
        };
      }
      return () => {
        calls.stockMutations.push(prop);
        throw new Error(`stock repo call NOT expected from PR 5: ${prop}`);
      };
    },
  };
  const stockRepo = new Proxy(
    {},
    stockRepoHandler,
  ) as unknown as ConstructorParameters<typeof PharmacyOrderAssemblyService>[4];

  const outbox = {
    appendEvent: (input: unknown) => {
      calls.outbox.push(input as ServiceCalls["outbox"][0]);
      return Promise.resolve({ id: "outbox" });
    },
  } as unknown as ConstructorParameters<typeof PharmacyOrderAssemblyService>[5];

  const auditFn = (input: unknown) => {
    calls.audit.push(input as ServiceCalls["audit"][0]);
    if (opts.auditThrows) return Promise.reject(new Error("audit boom"));
    return Promise.resolve();
  };

  const stubRunner: QueryRunner = {
    query: () => Promise.resolve({ rows: [] as Record<string, unknown>[] }),
  };
  const txRunner = async <T,>(fn: (r: QueryRunner) => Promise<T>) => {
    calls.tx.started++;
    try {
      const r = await fn(stubRunner);
      calls.tx.committed++;
      return r;
    } catch (err) {
      calls.tx.rolledBack++;
      throw err;
    }
  };

  const service = new PharmacyOrderAssemblyService(
    inboxRepo,
    prescriptionRepo,
    orderRepo,
    fulfilmentRepo,
    stockRepo,
    outbox,
    auditFn as never,
    txRunner,
  );
  return { service, calls };
}

function defaultUpsertItem(
  line: NormalisedOrderLine,
  orderId: string,
): PharmacyOrderItem {
  return {
    id: `item-${line.prescriptionItemId.slice(0, 4)}`,
    orderId,
    prescriptionItemId: line.prescriptionItemId,
    stockItemId: line.stockItemId,
    dispensedMedicationCode: line.dispensedMedicationCode,
    dispensedMedicationName: line.dispensedMedicationName,
    isGenericSubstitution: line.isGenericSubstitution,
    quantity: line.quantity,
    unitPrice: line.unitPrice,
    reimbursementRate: line.reimbursementRate,
    status: line.status,
    unavailableReason: line.unavailableReason,
    patientChoice: line.patientChoice,
    createdAt: "2026-05-13T04:30:00.000Z",
  };
}

// ---------------------------------------------------------------------------
// assembleOrder — happy paths per kind / patient choice
// ---------------------------------------------------------------------------

Deno.test({
  ...testOpts,
  name: "assembleOrder — exact full quantity ⇒ creates draft, status=selected, no stock mutation",
  async fn() {
    const { service, calls } = makeService({
      inbox: fakeInbox(),
      rx: fakeRx(),
      items: [fakeItem()],
    });
    const body: AssembleOrderInput = {
      items: [{
        prescriptionItemId: RX_ITEM_1,
        fulfilmentKind: "exact",
        quantity: 30,
      }],
    };
    const result = await service.assembleOrder(
      PHARMACIST_ACTOR,
      INBOX_ID,
      body,
    );

    assertStrictEquals(calls.orderCreateDraft.length, 1);
    assertStrictEquals(calls.orderUpsertItem.length, 1);
    assertStrictEquals(calls.orderUpsertItem[0].line.status, "selected");
    assertStrictEquals(calls.orderUpsertItem[0].line.isGenericSubstitution, false);
    assertStrictEquals(calls.fulfilmentUpsert.length, 1);
    assertStrictEquals(calls.fulfilmentUpsert[0].status, "selected");
    assertStrictEquals(calls.orderStampAssembled.length, 1);
    assertStrictEquals(calls.outbox.length, 1);
    assertStrictEquals(calls.audit.length, 1);
    assertStrictEquals(calls.tx.committed, 1);
    assertStrictEquals(calls.tx.rolledBack, 0);
    assertStrictEquals(calls.stockMutations.length, 0); // PROVES no stock mutation
    assertStrictEquals(result.kindCounts.exact, 1);
    assertStrictEquals(result.order.assembledAt, "2026-05-13T04:30:00.000Z");
  },
});

Deno.test({
  ...testOpts,
  name: "assembleOrder — generic accepted ⇒ status=substituted, isGenericSubstitution=true, patient_choice=accepted_generic",
  async fn() {
    const { service, calls } = makeService({
      inbox: fakeInbox(),
      rx: fakeRx(),
      items: [fakeItem()],
      resolvedStock: [fakeStock()],
    });
    const body: AssembleOrderInput = {
      items: [{
        prescriptionItemId: RX_ITEM_1,
        fulfilmentKind: "generic",
        quantity: 30,
        stockItemId: STOCK_GENERIC_1,
        patientChoice: "accepted_generic",
      }],
    };
    const result = await service.assembleOrder(
      PHARMACIST_ACTOR,
      INBOX_ID,
      body,
    );
    assertStrictEquals(calls.orderUpsertItem[0].line.status, "substituted");
    assertStrictEquals(calls.orderUpsertItem[0].line.isGenericSubstitution, true);
    assertStrictEquals(calls.orderUpsertItem[0].line.patientChoice, "accepted_generic");
    assertStrictEquals(calls.orderUpsertItem[0].line.stockItemId, STOCK_GENERIC_1);
    assertStrictEquals(calls.fulfilmentUpsert[0].status, "selected");
    assertStrictEquals(result.kindCounts.generic, 1);
    assertStrictEquals(result.patientChoiceCounts.accepted_generic, 1);
  },
});

Deno.test({
  ...testOpts,
  name: "assembleOrder — generic refused ⇒ line kind=unavailable + patient_choice=refused_generic",
  async fn() {
    const { service, calls } = makeService({
      inbox: fakeInbox(),
      rx: fakeRx(),
      items: [fakeItem()],
    });
    const body: AssembleOrderInput = {
      items: [{
        prescriptionItemId: RX_ITEM_1,
        fulfilmentKind: "unavailable",
        quantity: 0,
        patientChoice: "refused_generic",
        unavailableReason: "patient refused substitution",
      }],
    };
    const result = await service.assembleOrder(
      PHARMACIST_ACTOR,
      INBOX_ID,
      body,
    );
    assertStrictEquals(calls.orderUpsertItem[0].line.status, "unavailable");
    assertStrictEquals(calls.orderUpsertItem[0].line.patientChoice, "refused_generic");
    assertStrictEquals(calls.fulfilmentUpsert[0].status, "unavailable");
    assertStrictEquals(result.patientChoiceCounts.refused_generic, 1);
  },
});

Deno.test({
  ...testOpts,
  name: "assembleOrder — partial exact + wants_later_delivery (partial quantity < prescribed)",
  async fn() {
    const { service, calls } = makeService({
      inbox: fakeInbox(),
      rx: fakeRx(),
      items: [fakeItem({ prescribedQuantity: 30 })],
    });
    await service.assembleOrder(PHARMACIST_ACTOR, INBOX_ID, {
      items: [{
        prescriptionItemId: RX_ITEM_1,
        fulfilmentKind: "exact",
        quantity: 10,
        patientChoice: "wants_later_delivery",
      }],
    });
    assertStrictEquals(calls.orderUpsertItem[0].line.quantity, 10);
    assertStrictEquals(
      calls.orderUpsertItem[0].line.patientChoice,
      "wants_later_delivery",
    );
  },
});

Deno.test({
  ...testOpts,
  name: "assembleOrder — partial generic + transfer_remaining_to_other_pharmacy",
  async fn() {
    const { service, calls } = makeService({
      inbox: fakeInbox(),
      rx: fakeRx(),
      items: [fakeItem({ prescribedQuantity: 30 })],
      resolvedStock: [fakeStock()],
    });
    await service.assembleOrder(PHARMACIST_ACTOR, INBOX_ID, {
      items: [{
        prescriptionItemId: RX_ITEM_1,
        fulfilmentKind: "generic",
        quantity: 20,
        stockItemId: STOCK_GENERIC_1,
        patientChoice: "transfer_remaining_to_other_pharmacy",
      }],
    });
    assertStrictEquals(
      calls.orderUpsertItem[0].line.patientChoice,
      "transfer_remaining_to_other_pharmacy",
    );
  },
});

Deno.test({
  ...testOpts,
  name: "assembleOrder — deferred + wants_later_delivery ⇒ status=deferred, qty=0",
  async fn() {
    const { service, calls } = makeService({
      inbox: fakeInbox(),
      rx: fakeRx(),
      items: [fakeItem()],
    });
    await service.assembleOrder(PHARMACIST_ACTOR, INBOX_ID, {
      items: [{
        prescriptionItemId: RX_ITEM_1,
        fulfilmentKind: "deferred",
        patientChoice: "wants_later_delivery",
      }],
    });
    assertStrictEquals(calls.orderUpsertItem[0].line.status, "deferred");
    assertStrictEquals(calls.orderUpsertItem[0].line.quantity, 0);
    assertStrictEquals(calls.fulfilmentUpsert[0].status, "unavailable");
  },
});

Deno.test({
  ...testOpts,
  name: "assembleOrder — multi-item mixed (exact + generic + unavailable) covers every prescription item",
  async fn() {
    const { service, calls } = makeService({
      inbox: fakeInbox(),
      rx: fakeRx(),
      items: [
        fakeItem({ id: RX_ITEM_1 }),
        fakeItem({
          id: RX_ITEM_2,
          medicationCode: "MED-EXACT-2",
          medicationName: "Other med",
          genericGroupCode: "GRP-PARA-1000",
          prescribedQuantity: 14,
        }),
      ],
      resolvedStock: [fakeStock()],
    });
    await service.assembleOrder(PHARMACIST_ACTOR, INBOX_ID, {
      items: [
        {
          prescriptionItemId: RX_ITEM_1,
          fulfilmentKind: "exact",
          quantity: 30,
        },
        {
          prescriptionItemId: RX_ITEM_2,
          fulfilmentKind: "generic",
          quantity: 14,
          stockItemId: STOCK_GENERIC_1,
          patientChoice: "accepted_generic",
        },
      ],
    });
    assertStrictEquals(calls.orderUpsertItem.length, 2);
    assertStrictEquals(calls.fulfilmentUpsert.length, 2);
    const payload = calls.outbox[0].payload as Record<string, unknown>;
    assertEquals(payload.itemCount, 2);
    assertEquals(
      (payload.kindCounts as Record<string, number>).exact,
      1,
    );
    assertEquals(
      (payload.kindCounts as Record<string, number>).generic,
      1,
    );
  },
});

// ---------------------------------------------------------------------------
// Idempotency
// ---------------------------------------------------------------------------

Deno.test({
  ...testOpts,
  name: "assembleOrder — existing open draft is reused (no second createDraft) and items are re-upserted",
  async fn() {
    const existing = fakeOrder({
      assembledAt: "2026-05-13T04:00:00.000Z",
      assembledByMembershipId: PHARMACIST_MEMBERSHIP,
    });
    const { service, calls } = makeService({
      inbox: fakeInbox(),
      rx: fakeRx(),
      items: [fakeItem()],
      existingOpenOrder: existing,
    });
    await service.assembleOrder(PHARMACIST_ACTOR, INBOX_ID, {
      items: [{
        prescriptionItemId: RX_ITEM_1,
        fulfilmentKind: "exact",
        quantity: 30,
      }],
    });
    assertStrictEquals(calls.orderCreateDraft.length, 0);
    assertStrictEquals(calls.orderUpsertItem.length, 1);
    assertStrictEquals(calls.orderStampAssembled.length, 1);
    assertStrictEquals(calls.orderStampAssembled[0].orderId, existing.id);
  },
});

Deno.test({
  ...testOpts,
  name: "assembleOrder — existing OPEN order in awaiting_payment ⇒ 409 order_locked_for_assembly",
  async fn() {
    const { service, calls } = makeService({
      inbox: fakeInbox(),
      rx: fakeRx(),
      items: [fakeItem()],
      existingOpenOrder: fakeOrder({
        status: "awaiting_payment" as PharmacyOrderStatus,
      }),
    });
    const err = await assertRejects(
      () =>
        service.assembleOrder(PHARMACIST_ACTOR, INBOX_ID, {
          items: [{
            prescriptionItemId: RX_ITEM_1,
            fulfilmentKind: "exact",
            quantity: 30,
          }],
        }),
      PrescriptionServiceError,
    );
    assertEquals(err.status, 409);
    assertEquals(err.code, "order_locked_for_assembly");
    assertEquals(calls.orderUpsertItem.length, 0);
  },
});

// ---------------------------------------------------------------------------
// Concurrency
// ---------------------------------------------------------------------------

Deno.test({
  ...testOpts,
  name: "assembleOrder — createDraft 23505 unique_violation ⇒ 409 concurrent_assembly",
  async fn() {
    const pgErr = Object.assign(new Error("dup"), { code: "23505" });
    const { service, calls } = makeService({
      inbox: fakeInbox(),
      rx: fakeRx(),
      items: [fakeItem()],
      createDraftThrows: pgErr,
    });
    const err = await assertRejects(
      () =>
        service.assembleOrder(PHARMACIST_ACTOR, INBOX_ID, {
          items: [{
            prescriptionItemId: RX_ITEM_1,
            fulfilmentKind: "exact",
            quantity: 30,
          }],
        }),
      PrescriptionServiceError,
    );
    assertEquals(err.status, 409);
    assertEquals(err.code, "concurrent_assembly");
    assertEquals(calls.tx.rolledBack, 1);
  },
});

Deno.test({
  ...testOpts,
  name: "assembleOrder — stampAssembled returns null mid-tx ⇒ 409 order_locked_for_assembly + rollback",
  async fn() {
    const { service, calls } = makeService({
      inbox: fakeInbox(),
      rx: fakeRx(),
      items: [fakeItem()],
      stampReturns: null,
    });
    await assertRejects(
      () =>
        service.assembleOrder(PHARMACIST_ACTOR, INBOX_ID, {
          items: [{
            prescriptionItemId: RX_ITEM_1,
            fulfilmentKind: "exact",
            quantity: 30,
          }],
        }),
      PrescriptionServiceError,
    );
    assertEquals(calls.outbox.length, 0);
    assertEquals(calls.audit.length, 0);
    assertEquals(calls.tx.rolledBack, 1);
  },
});

// ---------------------------------------------------------------------------
// Guards
// ---------------------------------------------------------------------------

Deno.test({
  ...testOpts,
  name: "assembleOrder — invalid UUID inboxId ⇒ 400 invalid_inbox_id",
  async fn() {
    const { service } = makeService();
    const err = await assertRejects(
      () =>
        service.assembleOrder(PHARMACIST_ACTOR, "x", {
          items: [{
            prescriptionItemId: RX_ITEM_1,
            fulfilmentKind: "exact",
          }],
        }),
      PrescriptionServiceError,
    );
    assertEquals(err.status, 400);
    assertEquals(err.code, "invalid_inbox_id");
  },
});

Deno.test({
  ...testOpts,
  name: "assembleOrder — non-pharmacy role ⇒ 403 role_cannot_access_pharmacy_inbox",
  async fn() {
    const { service } = makeService();
    const err = await assertRejects(
      () =>
        service.assembleOrder(
          { ...PHARMACIST_ACTOR, role: "doctor" },
          INBOX_ID,
          { items: [] },
        ),
      PrescriptionServiceError,
    );
    assertEquals(err.status, 403);
    assertEquals(err.code, "role_cannot_access_pharmacy_inbox");
  },
});

Deno.test({
  ...testOpts,
  name: "assembleOrder — cross-pharmacy inbox ⇒ 404 inbox_not_found",
  async fn() {
    const { service } = makeService({
      inbox: fakeInbox({ pharmacyTenantId: OTHER_PHARMACY }),
    });
    const err = await assertRejects(
      () =>
        service.assembleOrder(PHARMACIST_ACTOR, INBOX_ID, {
          items: [{
            prescriptionItemId: RX_ITEM_1,
            fulfilmentKind: "exact",
            quantity: 30,
          }],
        }),
      PrescriptionServiceError,
    );
    assertEquals(err.status, 404);
    assertEquals(err.code, "inbox_not_found");
  },
});

Deno.test({
  ...testOpts,
  name: "assembleOrder — inbox in accepted (not yet preparing) ⇒ 409 invalid_inbox_status",
  async fn() {
    const { service } = makeService({
      inbox: fakeInbox({ status: "accepted" as PharmacyInboxStatus }),
    });
    const err = await assertRejects(
      () =>
        service.assembleOrder(PHARMACIST_ACTOR, INBOX_ID, { items: [] }),
      PrescriptionServiceError,
    );
    assertEquals(err.status, 409);
    assertEquals(err.code, "invalid_inbox_status");
  },
});

// ---------------------------------------------------------------------------
// Validator pass-through
// ---------------------------------------------------------------------------

Deno.test({
  ...testOpts,
  name: "assembleOrder — body missing items ⇒ 400 missing_prescription_items",
  async fn() {
    const { service, calls } = makeService({
      inbox: fakeInbox(),
      rx: fakeRx(),
      items: [fakeItem(), fakeItem({ id: RX_ITEM_2 })],
    });
    const err = await assertRejects(
      () =>
        service.assembleOrder(PHARMACIST_ACTOR, INBOX_ID, {
          items: [{
            prescriptionItemId: RX_ITEM_1,
            fulfilmentKind: "exact",
            quantity: 30,
          }],
        }),
      PrescriptionServiceError,
    );
    assertEquals(err.status, 400);
    assertEquals(err.code, "missing_prescription_items");
    // Validation runs BEFORE the tx
    assertEquals(calls.tx.started, 0);
    assertEquals(calls.orderUpsertItem.length, 0);
  },
});

Deno.test({
  ...testOpts,
  name: "assembleOrder — generic with stockItemId not in pharmacy ⇒ 400 stock_item_not_in_pharmacy",
  async fn() {
    const { service, calls } = makeService({
      inbox: fakeInbox(),
      rx: fakeRx(),
      items: [fakeItem()],
      resolvedStock: [], // findByIds returns empty
    });
    const err = await assertRejects(
      () =>
        service.assembleOrder(PHARMACIST_ACTOR, INBOX_ID, {
          items: [{
            prescriptionItemId: RX_ITEM_1,
            fulfilmentKind: "generic",
            quantity: 30,
            stockItemId: STOCK_GENERIC_1,
            patientChoice: "accepted_generic",
          }],
        }),
      PrescriptionServiceError,
    );
    assertEquals(err.status, 400);
    assertEquals(err.code, "stock_item_not_in_pharmacy");
    assertEquals(calls.stockFindByIds.length, 1);
    assertEquals(calls.stockFindByIds[0].pharmacyId, PHARMACY_TENANT);
  },
});

// ---------------------------------------------------------------------------
// Audit rollback
// ---------------------------------------------------------------------------

Deno.test({
  ...testOpts,
  name: "assembleOrder — audit throws ⇒ tx rolled back; outbox call attempted but committed=0",
  async fn() {
    const { service, calls } = makeService({
      inbox: fakeInbox(),
      rx: fakeRx(),
      items: [fakeItem()],
      auditThrows: true,
    });
    await assertRejects(
      () =>
        service.assembleOrder(PHARMACIST_ACTOR, INBOX_ID, {
          items: [{
            prescriptionItemId: RX_ITEM_1,
            fulfilmentKind: "exact",
            quantity: 30,
          }],
        }),
      Error,
      "audit boom",
    );
    assertEquals(calls.tx.rolledBack, 1);
    assertEquals(calls.tx.committed, 0);
  },
});

// ---------------------------------------------------------------------------
// getOrder
// ---------------------------------------------------------------------------

Deno.test({
  ...testOpts,
  name: "getOrder — happy path: returns existing draft order with items + counts",
  async fn() {
    const existing = fakeOrder({
      assembledAt: "2026-05-13T04:00:00.000Z",
    });
    const { service } = makeService({
      inbox: fakeInbox(),
      existingOpenOrder: existing,
    });
    // Need to inject items via listItems on the order repo. We
    // monkeypatch through a fresh proxy because the test rig didn't
    // include listItems in the original fixture; add a thin patch.
    (service as unknown as {
      orderRepo: { listItems: (id: string) => Promise<PharmacyOrderItem[]> };
    }).orderRepo.listItems = (_id: string) =>
      Promise.resolve([
        {
          id: "item-1",
          orderId: existing.id,
          prescriptionItemId: RX_ITEM_1,
          stockItemId: null,
          dispensedMedicationCode: "MED-EXACT",
          dispensedMedicationName: "Doliprane 1000mg",
          isGenericSubstitution: false,
          quantity: 30,
          unitPrice: null,
          reimbursementRate: null,
          status: "selected",
          unavailableReason: null,
          patientChoice: null,
          createdAt: "2026-05-13T04:00:00.000Z",
        },
      ]);

    const result = await service.getOrder(PHARMACIST_ACTOR, INBOX_ID);
    assertStrictEquals(result.order.id, existing.id);
    assertStrictEquals(result.items.length, 1);
    assertStrictEquals(result.kindCounts.exact, 1);
  },
});

Deno.test({
  ...testOpts,
  name: "getOrder — no order yet ⇒ 404 order_not_found",
  async fn() {
    const { service } = makeService({
      inbox: fakeInbox(),
      existingOpenOrder: null,
    });
    const err = await assertRejects(
      () => service.getOrder(PHARMACIST_ACTOR, INBOX_ID),
      PrescriptionServiceError,
    );
    assertEquals(err.status, 404);
    assertEquals(err.code, "order_not_found");
  },
});

Deno.test({
  ...testOpts,
  name: "getOrder — cross-pharmacy ⇒ 404 inbox_not_found",
  async fn() {
    const { service } = makeService({
      inbox: fakeInbox({ pharmacyTenantId: OTHER_PHARMACY }),
    });
    const err = await assertRejects(
      () => service.getOrder(PHARMACIST_ACTOR, INBOX_ID),
      PrescriptionServiceError,
    );
    assertEquals(err.status, 404);
    assertEquals(err.code, "inbox_not_found");
  },
});

Deno.test({
  ...testOpts,
  name: "getOrder — inbox in accepted (not preparing) ⇒ 409 invalid_inbox_status",
  async fn() {
    const { service } = makeService({
      inbox: fakeInbox({ status: "accepted" as PharmacyInboxStatus }),
    });
    const err = await assertRejects(
      () => service.getOrder(PHARMACIST_ACTOR, INBOX_ID),
      PrescriptionServiceError,
    );
    assertEquals(err.status, 409);
    assertEquals(err.code, "invalid_inbox_status");
  },
});
