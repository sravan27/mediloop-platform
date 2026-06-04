/**
 * Unit tests for `OrderPaymentService` — Phase 2 PR 6a.
 *
 * Repos / outbox / audit / tx / payment provider are all stubbed
 * so we exercise the orchestrator in isolation. Topics covered:
 *
 *   - guards (auth, role, tenant, inbox status, cross-pharmacy,
 *     cross-patient)
 *   - lock-for-payment happy paths
 *       * single exact line with auto-SKU + sale_price derivation
 *       * generic line with pre-assigned SKU + assembly override price
 *       * multi-line total summing
 *   - lock-for-payment idempotency
 *       * order already awaiting_payment with open session
 *       * order awaiting_payment, no open session  -> 409 payment_session_missing
 *       * order in other status                    -> 409 invalid_order_status
 *   - lock-for-payment failure paths
 *       * no priced lines
 *       * no_stock_available (exact line, no batch)
 *       * stock_item_not_found (generic line, vanished SKU)
 *       * missing_price (no unit_price, no sale_price)
 *       * insufficient_stock (reservation guard fails)
 *       * invalid_order_status (lock guard fails)
 *       * concurrent_payment_request (23505 on payment insert)
 *       * payment_provider_error (Stripe throws -> no DB writes)
 *   - renew-payment paths
 *       * idempotent return of existing open record
 *       * force=true cancels old and creates new
 *       * patient-owned guard
 *       * wrong status guard
 *       * concurrent_payment_request
 *   - get-payment-info paths
 *       * with / without open session
 *       * cross-patient -> 404
 */

import {
  assertEquals,
  assertRejects,
  assertStrictEquals,
} from "https://deno.land/std@0.224.0/assert/mod.ts";
import { OrderPaymentService } from "../../../backend/modules/prescriptions/services/orderPaymentService.ts";
import { PrescriptionServiceError } from "../../../backend/modules/prescriptions/services/errors.ts";
import type { PrescriptionActor } from "../../../backend/modules/prescriptions/services/prescriptionService.ts";
import type {
  CreateCheckoutSessionInput,
  PaymentProviderAdapter,
  PaymentProviderRecord,
  PharmacyInboxItem,
  PharmacyOrder,
  PharmacyOrderItem,
  PharmacyStockItem,
  Prescription,
  PrescriptionItem,
  ProviderCheckoutSession,
} from "../../../backend/modules/prescriptions/types/index.ts";
import type { QueryRunner } from "../../../backend/shared/services/transaction.ts";

const testOpts = { sanitizeResources: false, sanitizeOps: false } as const;

/**
 * `assertRejects` from std matches against `err.message`, but our
 * service errors carry a human-readable message and a separate
 * machine-readable `code`. This wrapper asserts on `.code`.
 */
async function assertRejectsCode(
  fn: () => Promise<unknown>,
  code: string,
): Promise<PrescriptionServiceError> {
  const err = await assertRejects(fn, PrescriptionServiceError);
  assertStrictEquals(
    err.code,
    code,
    `expected error code "${code}", got "${err.code}" with message "${err.message}"`,
  );
  return err;
}

// ---------------------------------------------------------------------------
// Constants + factories
// ---------------------------------------------------------------------------

const RX_ID = "11111111-1111-4111-8111-111111111111";
const RX_ITEM_EXACT = "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa";
const RX_ITEM_GENERIC = "bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb";
const PROF_TENANT = "44444444-4444-4444-8444-444444444444";
const PHARMACY_TENANT = "66666666-6666-4666-8666-666666666666";
const INBOX_ID = "99999999-9999-4999-8999-999999999999";
const PATIENT_ID = "22222222-2222-4222-8222-222222222222";
const PHARMACIST_ID = "cccccccc-cccc-4ccc-8ccc-cccccccccccc";
const PHARMACIST_MEMBERSHIP = "dddddddd-dddd-4ddd-8ddd-dddddddddddd";
const ORDER_ID = "eeeeeeee-eeee-4eee-8eee-eeeeeeeeeeee";
const STOCK_GENERIC_ID = "f0000000-0000-4000-8000-000000000000";
const STOCK_EXACT_ID = "f1111111-1111-4111-8111-111111111111";
const ORDER_ITEM_EXACT_ID = "10000000-0000-4000-8000-000000000001";
const ORDER_ITEM_GENERIC_ID = "10000000-0000-4000-8000-000000000002";
const PAYMENT_RECORD_ID = "20000000-0000-4000-8000-000000000001";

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

function fakeRxItem(
  overrides: Partial<PrescriptionItem> = {},
): PrescriptionItem {
  return {
    id: RX_ITEM_EXACT,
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
    assembledAt: "2026-05-13T04:00:00.000Z",
    assembledByMembershipId: PHARMACIST_MEMBERSHIP,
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

function fakeOrderItem(
  overrides: Partial<PharmacyOrderItem> = {},
): PharmacyOrderItem {
  return {
    id: ORDER_ITEM_EXACT_ID,
    orderId: ORDER_ID,
    prescriptionItemId: RX_ITEM_EXACT,
    stockItemId: null,
    dispensedMedicationCode: "MED-EXACT",
    dispensedMedicationName: "Doliprane 1000mg",
    isGenericSubstitution: false,
    quantity: 30,
    unitPrice: null,
    reimbursementRate: null,
    status: "dispensed",
    unavailableReason: null,
    patientChoice: null,
    createdAt: "2026-05-13T04:30:00.000Z",
    ...overrides,
  };
}

function fakeStock(
  overrides: Partial<PharmacyStockItem> = {},
): PharmacyStockItem {
  return {
    id: STOCK_EXACT_ID,
    pharmacyTenantId: PHARMACY_TENANT,
    medicationCatalogId: null,
    medicationCode: "MED-EXACT",
    medicationCodeSystem: "CIS",
    medicationName: "Doliprane 1000mg",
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

function fakePaymentRecord(
  overrides: Partial<PaymentProviderRecord> = {},
): PaymentProviderRecord {
  return {
    id: PAYMENT_RECORD_ID,
    orderId: ORDER_ID,
    patientId: PATIENT_ID,
    pharmacyTenantId: PHARMACY_TENANT,
    provider: "stripe",
    providerRecordId: "cs_test_111",
    providerRecordKind: "checkout_session",
    status: "pending",
    amount: 75,
    refundedAmount: 0,
    currencyCode: "EUR",
    metadata: {
      checkoutUrl: "https://stripe.test/cs_test_111",
      expiresAt: "2026-05-14T13:00:00.000Z",
    },
    authorizedAt: null,
    succeededAt: null,
    failedAt: null,
    cancelledAt: null,
    refundedAt: null,
    createdAt: "2026-05-14T01:00:00.000Z",
    updatedAt: "2026-05-14T01:00:00.000Z",
    ...overrides,
  };
}

const PHARMACIST_ACTOR: PrescriptionActor = {
  userId: PHARMACIST_ID,
  role: "pharmacist",
  tenantId: PHARMACY_TENANT,
  membershipId: PHARMACIST_MEMBERSHIP,
  ipAddress: "127.0.0.1",
  userAgent: "test",
  requestId: "req-1",
};

const PATIENT_ACTOR: PrescriptionActor = {
  userId: PATIENT_ID,
  role: "patient",
  tenantId: "patient-personal-tenant",
  membershipId: "patient-membership",
  ipAddress: "127.0.0.1",
  userAgent: "test",
  requestId: "req-pay-1",
};

// ---------------------------------------------------------------------------
// Service rig
// ---------------------------------------------------------------------------

interface ServiceCalls {
  stripeCalls: Array<{ input: CreateCheckoutSessionInput }>;
  paymentRecordCreate: Array<{
    orderId: string;
    amount: number;
    providerRecordId: string;
    metadata: Record<string, unknown>;
  }>;
  paymentRecordCancelled: string[];
  paymentRecordFindOpen: string[];
  stockReserveCalls: Array<{
    stockItemId: string;
    pharmacyTenantId: string;
    quantity: number;
  }>;
  stockMovementCalls: Array<{ orderId: string; quantity: number }>;
  orderLockCalls: Array<{
    orderId: string;
    totalAmount: number;
    currencyCode: string;
  }>;
  orderSetStockAssignment: Array<{ orderItemId: string; stockItemId: string }>;
  orderSetUnitPrice: Array<{ orderItemId: string; unitPrice: number }>;
  ledgerCreate: Array<{
    orderId: string;
    totalAmount: number;
    stripePatientAmount: number;
    cnsClaimedAmount: number;
  }>;
  outbox: Array<{ eventType: string; payload: Record<string, unknown> }>;
  audit: Array<{ purpose: string; metadata: Record<string, unknown> }>;
  tx: { started: number; committed: number; rolledBack: number };
}

interface OrphanLogCapture {
  entries: Array<
    import("../../../backend/modules/prescriptions/services/orderPaymentService.ts").OrphanSessionLogEntry
  >;
}

interface MakeServiceOpts {
  inbox?: PharmacyInboxItem | null;
  rx?: Prescription | null;
  rxItems?: PrescriptionItem[];
  existingOrder?: PharmacyOrder | null;
  orderItems?: PharmacyOrderItem[];
  /** Stock items returned by findByIds (keyed by id). */
  resolvedStock?: PharmacyStockItem[];
  /** Stock item returned by findExactInPharmacyForReservation. */
  findExactReturns?: PharmacyStockItem | null;
  /** What lockForPayment returns (null => 409). */
  lockReturns?: PharmacyOrder | null;
  /** What reserveQuantity returns. Defaults to a "yes, reserved" item. */
  reserveReturns?: PharmacyStockItem | null;
  /** Throw on payment record create (e.g. {code: "23505"}). */
  createRecordThrows?: unknown;
  /** Throw on Stripe call. */
  stripeThrows?: unknown;
  /** Override the existing open payment record discovery. */
  existingOpenRecord?: PaymentProviderRecord | null;
  /** What the provider's createCheckoutSession returns. */
  providerSessionReturns?: ProviderCheckoutSession;
  /** What paymentRecordRepo.create returns when called. */
  createdRecord?: PaymentProviderRecord;
  /** Mark cancelled returns this. */
  markCancelledReturns?: PaymentProviderRecord | null;
  /** Patient-side findById response (for renew + getInfo). */
  orderById?: PharmacyOrder | null;
}

function makeService(opts: MakeServiceOpts = {}): {
  service: OrderPaymentService;
  calls: ServiceCalls;
  orphanLog: OrphanLogCapture;
} {
  const calls: ServiceCalls = {
    stripeCalls: [],
    paymentRecordCreate: [],
    paymentRecordCancelled: [],
    paymentRecordFindOpen: [],
    stockReserveCalls: [],
    stockMovementCalls: [],
    orderLockCalls: [],
    orderSetStockAssignment: [],
    orderSetUnitPrice: [],
    ledgerCreate: [],
    outbox: [],
    audit: [],
    tx: { started: 0, committed: 0, rolledBack: 0 },
  };

  const provider: PaymentProviderAdapter = {
    provider: "stripe",
    createCheckoutSession: (input) => {
      calls.stripeCalls.push({ input });
      if (opts.stripeThrows) {
        return Promise.reject(opts.stripeThrows);
      }
      return Promise.resolve(
        opts.providerSessionReturns ?? {
          provider: "stripe",
          providerRecordId: "cs_test_111",
          checkoutUrl: "https://stripe.test/cs_test_111",
          expiresAt: "2026-05-14T13:00:00.000Z",
        },
      );
    },
  };

  const inboxRepo = {
    findById: (_id: string) =>
      Promise.resolve(opts.inbox === undefined ? null : opts.inbox),
  } as unknown as ConstructorParameters<typeof OrderPaymentService>[1];

  const prescriptionRepo = {
    findById: (_id: string) =>
      Promise.resolve(opts.rx === undefined ? null : opts.rx),
    listItems: (_id: string) => Promise.resolve(opts.rxItems ?? []),
  } as unknown as ConstructorParameters<typeof OrderPaymentService>[2];

  const orderRepo = {
    findOpenByPrescriptionAndPharmacy: (_p: string, _ph: string) =>
      Promise.resolve(
        opts.existingOrder === undefined ? null : opts.existingOrder,
      ),
    findById: (_id: string) =>
      Promise.resolve(opts.orderById === undefined ? null : opts.orderById),
    listItems: (_orderId: string) => Promise.resolve(opts.orderItems ?? []),
    lockForPayment: (
      orderId: string,
      lock: {
        totalAmount: number;
        reimbursedAmount: number;
        patientDueAmount: number;
        currencyCode: string;
        lockedByMembershipId: string | null;
      },
    ) => {
      calls.orderLockCalls.push({
        orderId,
        totalAmount: lock.totalAmount,
        currencyCode: lock.currencyCode,
      });
      if (opts.lockReturns === undefined) {
        return Promise.resolve(
          fakeOrder({
            status: "awaiting_payment",
            totalAmount: lock.totalAmount,
            reimbursedAmount: lock.reimbursedAmount,
            patientDueAmount: lock.patientDueAmount,
            currencyCode: lock.currencyCode,
            lockedForPaymentAt: "2026-05-14T01:00:00.000Z",
            lockedByMembershipId: lock.lockedByMembershipId,
          }),
        );
      }
      return Promise.resolve(opts.lockReturns);
    },
    setItemStockAssignment: (
      orderItemId: string,
      stockItemId: string,
      _unitPrice: number | null,
    ) => {
      calls.orderSetStockAssignment.push({ orderItemId, stockItemId });
      return Promise.resolve();
    },
    setItemUnitPriceIfMissing: (
      orderItemId: string,
      unitPrice: number,
    ) => {
      calls.orderSetUnitPrice.push({ orderItemId, unitPrice });
      return Promise.resolve();
    },
  } as unknown as ConstructorParameters<typeof OrderPaymentService>[3];

  const stockMap = new Map<string, PharmacyStockItem>();
  for (const s of opts.resolvedStock ?? []) stockMap.set(s.id, s);

  const stockRepo = {
    findByIds: (_pharmacyTenantId: string, _ids: ReadonlyArray<string>) =>
      Promise.resolve(stockMap),
    findExactInPharmacyForReservation: (
      _ph: string,
      _code: string,
      _system: string,
      _qty: number,
    ) =>
      Promise.resolve(
        opts.findExactReturns === undefined ? null : opts.findExactReturns,
      ),
    reserveQuantity: (
      stockItemId: string,
      pharmacyTenantId: string,
      quantity: number,
    ) => {
      calls.stockReserveCalls.push({
        stockItemId,
        pharmacyTenantId,
        quantity,
      });
      // Default behaviour: reservation succeeds and returns the
      // stock item with adjusted counters.
      if (opts.reserveReturns === undefined) {
        const baseline = stockMap.get(stockItemId) ?? opts.findExactReturns ??
          fakeStock({ id: stockItemId });
        return Promise.resolve({
          ...baseline,
          quantityAvailable: baseline.quantityAvailable - quantity,
          quantityReserved: baseline.quantityReserved + quantity,
        });
      }
      return Promise.resolve(opts.reserveReturns);
    },
  } as unknown as ConstructorParameters<typeof OrderPaymentService>[4];

  const paymentRecordRepo = {
    findOpenForOrder: (orderId: string) => {
      calls.paymentRecordFindOpen.push(orderId);
      return Promise.resolve(
        opts.existingOpenRecord === undefined ? null : opts.existingOpenRecord,
      );
    },
    findById: (_id: string) => Promise.resolve(null),
    create: (input: {
      orderId: string;
      providerRecordId: string;
      amount: number;
      metadata: Record<string, unknown>;
    }) => {
      calls.paymentRecordCreate.push({
        orderId: input.orderId,
        amount: input.amount,
        providerRecordId: input.providerRecordId,
        metadata: input.metadata,
      });
      if (opts.createRecordThrows) {
        return Promise.reject(opts.createRecordThrows);
      }
      return Promise.resolve(
        opts.createdRecord ?? fakePaymentRecord({
          providerRecordId: input.providerRecordId,
          amount: input.amount,
          metadata: input.metadata,
        }),
      );
    },
    markCancelled: (id: string) => {
      calls.paymentRecordCancelled.push(id);
      return Promise.resolve(
        opts.markCancelledReturns === undefined
          ? fakePaymentRecord({ id, status: "cancelled" })
          : opts.markCancelledReturns,
      );
    },
  } as unknown as ConstructorParameters<typeof OrderPaymentService>[5];

  const reimbursementLedgerRepo = {
    create: (input: {
      orderId: string;
      totalAmount: number;
      stripePatientAmount: number;
      cnsClaimedAmount: number;
    }) => {
      calls.ledgerCreate.push({
        orderId: input.orderId,
        totalAmount: input.totalAmount,
        stripePatientAmount: input.stripePatientAmount,
        cnsClaimedAmount: input.cnsClaimedAmount,
      });
      return Promise.resolve({
        id: "ledger-1",
        orderId: input.orderId,
        prescriptionId: RX_ID,
        stripePaymentIntentId: null,
        stripeCheckoutSessionId: "cs_test_111",
        claimReference: null,
        totalAmount: input.totalAmount,
        stripePatientAmount: input.stripePatientAmount,
        cnsClaimedAmount: input.cnsClaimedAmount,
        coveredAmount: 0,
        patientDueAmount: input.stripePatientAmount,
        status: "checkout_pending",
        createdAt: new Date().toISOString(),
        updatedAt: new Date().toISOString(),
      });
    },
    findLatestByOrderId: () => Promise.resolve(null),
  } as unknown as ConstructorParameters<typeof OrderPaymentService>[6];

  const stockMovementRepo = {
    recordReservation: (input: { orderId: string; quantity: number }) => {
      calls.stockMovementCalls.push({
        orderId: input.orderId,
        quantity: input.quantity,
      });
      return Promise.resolve();
    },
  } as unknown as ConstructorParameters<typeof OrderPaymentService>[7];

  const outbox = {
    appendEvent: (event: {
      eventType: string;
      payload: Record<string, unknown>;
    }) => {
      calls.outbox.push({ eventType: event.eventType, payload: event.payload });
      return Promise.resolve();
    },
  } as unknown as ConstructorParameters<typeof OrderPaymentService>[8];

  const auditFn = ((input: {
    purpose: string;
    metadata: Record<string, unknown>;
  }) => {
    calls.audit.push({ purpose: input.purpose, metadata: input.metadata });
    return Promise.resolve(undefined);
  }) as unknown as ConstructorParameters<typeof OrderPaymentService>[9];

  const txRunner = (async <T>(
    fn: (r: QueryRunner) => Promise<T>,
  ): Promise<T> => {
    calls.tx.started++;
    try {
      const out = await fn({} as QueryRunner);
      calls.tx.committed++;
      return out;
    } catch (err) {
      calls.tx.rolledBack++;
      throw err;
    }
  }) as ConstructorParameters<typeof OrderPaymentService>[10];

  const orphanLog: OrphanLogCapture = { entries: [] };
  const orphanLogger = ((entry: import("../../../backend/modules/prescriptions/services/orderPaymentService.ts").OrphanSessionLogEntry) => {
    orphanLog.entries.push(entry);
  }) as ConstructorParameters<typeof OrderPaymentService>[11];

  const service = new OrderPaymentService(
    provider,
    inboxRepo,
    prescriptionRepo,
    orderRepo,
    stockRepo,
    paymentRecordRepo,
    reimbursementLedgerRepo,
    stockMovementRepo,
    outbox,
    auditFn,
    txRunner,
    orphanLogger,
  );

  return { service, calls, orphanLog };
}

// ===========================================================================
// lockForPayment — happy paths
// ===========================================================================

Deno.test({
  ...testOpts,
  name:
    "lockForPayment — single exact line: auto-assigns SKU, derives price from sale_price, reserves, locks, persists payment record",
  async fn() {
    const exactStock = fakeStock({ id: STOCK_EXACT_ID, salePrice: 2.5, quantityAvailable: 100 });
    const { service, calls } = makeService({
      inbox: fakeInbox(),
      rx: fakeRx(),
      rxItems: [fakeRxItem()],
      existingOrder: fakeOrder({ status: "draft" }),
      orderItems: [fakeOrderItem({ stockItemId: null, quantity: 30, unitPrice: null })],
      findExactReturns: exactStock,
    });

    const summary = await service.lockForPayment(PHARMACIST_ACTOR, INBOX_ID, {});

    assertStrictEquals(summary.orderId, ORDER_ID);
    assertStrictEquals(summary.provider, "stripe");
    assertStrictEquals(summary.status, "pending");
    assertStrictEquals(summary.checkoutUrl, "https://stripe.test/cs_test_111");

    // Stripe was called exactly once with order amount in EUR.
    assertStrictEquals(calls.stripeCalls.length, 1);
    assertStrictEquals(calls.stripeCalls[0].input.amount, 75); // 30 * 2.5
    assertStrictEquals(calls.stripeCalls[0].input.currencyCode, "EUR");
    assertStrictEquals(
      calls.stripeCalls[0].input.idempotencyKey,
      `order:${ORDER_ID}:draft-lock`,
    );

    // Stock SKU auto-assigned via setItemStockAssignment.
    assertStrictEquals(calls.orderSetStockAssignment.length, 1);
    assertEquals(calls.orderSetStockAssignment[0], {
      orderItemId: ORDER_ITEM_EXACT_ID,
      stockItemId: STOCK_EXACT_ID,
    });

    // Reservation happened atomically.
    assertStrictEquals(calls.stockReserveCalls.length, 1);
    assertStrictEquals(calls.stockReserveCalls[0].quantity, 30);
    assertStrictEquals(calls.stockMovementCalls.length, 1);

    // Order locked with computed total.
    assertStrictEquals(calls.orderLockCalls.length, 1);
    assertStrictEquals(calls.orderLockCalls[0].totalAmount, 75);

    // Payment record inserted.
    assertStrictEquals(calls.paymentRecordCreate.length, 1);
    assertStrictEquals(calls.paymentRecordCreate[0].providerRecordId, "cs_test_111");

    assertStrictEquals(calls.ledgerCreate.length, 1);
    assertEquals(calls.ledgerCreate[0].totalAmount, 75);
    assertEquals(calls.ledgerCreate[0].stripePatientAmount, 75);
    assertEquals(calls.ledgerCreate[0].cnsClaimedAmount, 0);

    // Outbox event emitted.
    assertStrictEquals(calls.outbox.length, 1);
    assertStrictEquals(calls.outbox[0].eventType, "order.payment_requested");

    // Audit logged.
    assertStrictEquals(calls.audit.length, 1);
    assertStrictEquals(calls.audit[0].purpose, "order.payment_requested");

    // Transaction committed cleanly.
    assertEquals(calls.tx, { started: 1, committed: 1, rolledBack: 0 });
  },
});

Deno.test({
  ...testOpts,
  name:
    "lockForPayment — generic line with pre-assigned SKU and assembly override price keeps the override",
  async fn() {
    const genericStock = fakeStock({
      id: STOCK_GENERIC_ID,
      medicationCode: "MED-GENERIC",
      salePrice: 1.8,
      quantityAvailable: 100,
    });
    const { service, calls } = makeService({
      inbox: fakeInbox(),
      rx: fakeRx(),
      rxItems: [fakeRxItem()],
      existingOrder: fakeOrder({ status: "draft" }),
      orderItems: [
        fakeOrderItem({
          id: ORDER_ITEM_GENERIC_ID,
          stockItemId: STOCK_GENERIC_ID,
          isGenericSubstitution: true,
          unitPrice: 3.0, // pharmacist-set override
          quantity: 30,
        }),
      ],
      resolvedStock: [genericStock],
    });

    const summary = await service.lockForPayment(PHARMACIST_ACTOR, INBOX_ID);

    // Override wins over sale_price: 30 * 3.0 = 90.
    assertStrictEquals(summary.amount, 90);
    assertStrictEquals(calls.stripeCalls[0].input.amount, 90);

    // Stock already pinned -> setItemStockAssignment NOT called.
    assertStrictEquals(calls.orderSetStockAssignment.length, 0);
    // Already-priced lines also skip setItemUnitPriceIfMissing (since
    // the column is non-null).
    assertStrictEquals(calls.orderSetUnitPrice.length, 1);
  },
});

Deno.test({
  ...testOpts,
  name: "lockForPayment — multi-line total sums correctly and rounds to 2 dp",
  async fn() {
    const exactStock = fakeStock({ id: STOCK_EXACT_ID, salePrice: 1.33 });
    const genericStock = fakeStock({
      id: STOCK_GENERIC_ID,
      medicationCode: "MED-GENERIC",
      salePrice: 2.0,
    });
    const { service, calls } = makeService({
      inbox: fakeInbox(),
      rx: fakeRx(),
      rxItems: [
        fakeRxItem(),
        fakeRxItem({ id: RX_ITEM_GENERIC, medicationCode: "MED-GENERIC" }),
      ],
      existingOrder: fakeOrder({ status: "draft" }),
      orderItems: [
        fakeOrderItem({ id: ORDER_ITEM_EXACT_ID, stockItemId: null, quantity: 3, unitPrice: null }),
        fakeOrderItem({
          id: ORDER_ITEM_GENERIC_ID,
          prescriptionItemId: RX_ITEM_GENERIC,
          stockItemId: STOCK_GENERIC_ID,
          quantity: 2,
          unitPrice: null,
          isGenericSubstitution: true,
        }),
      ],
      resolvedStock: [genericStock],
      findExactReturns: exactStock,
    });

    const summary = await service.lockForPayment(PHARMACIST_ACTOR, INBOX_ID);
    // 3 * 1.33 + 2 * 2.0 = 3.99 + 4 = 7.99
    assertStrictEquals(summary.amount, 7.99);
    assertStrictEquals(calls.stockReserveCalls.length, 2);
  },
});

// ===========================================================================
// lockForPayment — idempotency
// ===========================================================================

Deno.test({
  ...testOpts,
  name:
    "lockForPayment — order already awaiting_payment with open session returns existing summary; no Stripe call",
  async fn() {
    const lockedOrder = fakeOrder({ status: "awaiting_payment" });
    const existing = fakePaymentRecord({ status: "pending" });
    const { service, calls } = makeService({
      inbox: fakeInbox(),
      rx: fakeRx(),
      existingOrder: lockedOrder,
      existingOpenRecord: existing,
    });

    const summary = await service.lockForPayment(PHARMACIST_ACTOR, INBOX_ID);
    assertStrictEquals(summary.paymentRecordId, PAYMENT_RECORD_ID);
    // No Stripe / no DB writes on idempotent re-lock.
    assertStrictEquals(calls.stripeCalls.length, 0);
    assertStrictEquals(calls.paymentRecordCreate.length, 0);
    assertStrictEquals(calls.orderLockCalls.length, 0);
    assertStrictEquals(calls.ledgerCreate.length, 0);
    assertStrictEquals(calls.tx.started, 0);
  },
});

Deno.test({
  ...testOpts,
  name:
    "lockForPayment — order awaiting_payment with NO open session -> 409 payment_session_missing",
  async fn() {
    const { service } = makeService({
      inbox: fakeInbox(),
      rx: fakeRx(),
      existingOrder: fakeOrder({ status: "awaiting_payment" }),
      existingOpenRecord: null,
    });
    await assertRejectsCode(() => service.lockForPayment(PHARMACIST_ACTOR, INBOX_ID), "payment_session_missing");
  },
});

Deno.test({
  ...testOpts,
  name:
    "lockForPayment — order in non-draft non-awaiting status -> 409 invalid_order_status",
  async fn() {
    const { service } = makeService({
      inbox: fakeInbox(),
      rx: fakeRx(),
      existingOrder: fakeOrder({ status: "paid" }),
    });
    await assertRejectsCode(() => service.lockForPayment(PHARMACIST_ACTOR, INBOX_ID), "invalid_order_status");
  },
});

// ===========================================================================
// lockForPayment — failure paths
// ===========================================================================

Deno.test({
  ...testOpts,
  name: "lockForPayment — inbox not in `preparing` -> 409 invalid_inbox_status",
  async fn() {
    const { service } = makeService({
      inbox: fakeInbox({ status: "accepted" }),
      rx: fakeRx(),
    });
    await assertRejectsCode(() => service.lockForPayment(PHARMACIST_ACTOR, INBOX_ID), "invalid_inbox_status");
  },
});

Deno.test({
  ...testOpts,
  name: "lockForPayment — cross-pharmacy inbox -> 404 inbox_not_found",
  async fn() {
    const { service } = makeService({
      inbox: fakeInbox({ pharmacyTenantId: "other-pharmacy" }),
      rx: fakeRx(),
    });
    await assertRejectsCode(() => service.lockForPayment(PHARMACIST_ACTOR, INBOX_ID), "inbox_not_found");
  },
});

Deno.test({
  ...testOpts,
  name: "lockForPayment — no order for this inbox -> 404 order_not_found",
  async fn() {
    const { service } = makeService({
      inbox: fakeInbox(),
      rx: fakeRx(),
      existingOrder: null,
    });
    await assertRejectsCode(() => service.lockForPayment(PHARMACIST_ACTOR, INBOX_ID), "order_not_found");
  },
});

Deno.test({
  ...testOpts,
  name: "lockForPayment — non-pharmacy role -> 403 role_cannot_access_pharmacy_inbox",
  async fn() {
    const { service } = makeService();
    await assertRejectsCode(
      () =>
        service.lockForPayment(
          { ...PHARMACIST_ACTOR, role: "doctor" },
          INBOX_ID,
        ),
      "role_cannot_access_pharmacy_inbox",
    );
  },
});

Deno.test({
  ...testOpts,
  name: "lockForPayment — missing tenant -> 403 missing_active_context",
  async fn() {
    const { service } = makeService();
    await assertRejectsCode(
      () =>
        service.lockForPayment(
          { ...PHARMACIST_ACTOR, tenantId: "" },
          INBOX_ID,
        ),
      "missing_active_context",
    );
  },
});

Deno.test({
  ...testOpts,
  name: "lockForPayment — invalid inboxId -> 400 invalid_inbox_id",
  async fn() {
    const { service } = makeService();
    await assertRejectsCode(() => service.lockForPayment(PHARMACIST_ACTOR, "not-a-uuid"), "invalid_inbox_id");
  },
});

Deno.test({
  ...testOpts,
  name: "lockForPayment — order has no priced lines -> 409 no_priced_lines",
  async fn() {
    const { service } = makeService({
      inbox: fakeInbox(),
      rx: fakeRx(),
      existingOrder: fakeOrder({ status: "draft" }),
      orderItems: [
        fakeOrderItem({ status: "unavailable", quantity: 0 }),
        fakeOrderItem({ id: ORDER_ITEM_GENERIC_ID, status: "deferred", quantity: 0 }),
      ],
    });
    await assertRejectsCode(() => service.lockForPayment(PHARMACIST_ACTOR, INBOX_ID), "no_priced_lines");
  },
});

Deno.test({
  ...testOpts,
  name:
    "lockForPayment — kind=exact line with no stock anywhere -> 409 no_stock_available",
  async fn() {
    const { service } = makeService({
      inbox: fakeInbox(),
      rx: fakeRx(),
      rxItems: [fakeRxItem()],
      existingOrder: fakeOrder({ status: "draft" }),
      orderItems: [fakeOrderItem({ stockItemId: null, quantity: 30 })],
      findExactReturns: null,
    });
    await assertRejectsCode(() => service.lockForPayment(PHARMACIST_ACTOR, INBOX_ID), "no_stock_available");
  },
});

Deno.test({
  ...testOpts,
  name:
    "lockForPayment — generic line referencing vanished stock_item -> 409 stock_item_not_found",
  async fn() {
    const { service } = makeService({
      inbox: fakeInbox(),
      rx: fakeRx(),
      rxItems: [fakeRxItem()],
      existingOrder: fakeOrder({ status: "draft" }),
      orderItems: [
        fakeOrderItem({
          stockItemId: STOCK_GENERIC_ID,
          isGenericSubstitution: true,
        }),
      ],
      resolvedStock: [], // findByIds returns empty map
    });
    await assertRejectsCode(() => service.lockForPayment(PHARMACIST_ACTOR, INBOX_ID), "stock_item_not_found");
  },
});

Deno.test({
  ...testOpts,
  name:
    "lockForPayment — neither unit_price nor sale_price set -> 409 missing_price",
  async fn() {
    const { service } = makeService({
      inbox: fakeInbox(),
      rx: fakeRx(),
      rxItems: [fakeRxItem()],
      existingOrder: fakeOrder({ status: "draft" }),
      orderItems: [fakeOrderItem({ stockItemId: null, unitPrice: null, quantity: 30 })],
      findExactReturns: fakeStock({ id: STOCK_EXACT_ID, salePrice: null }),
    });
    await assertRejectsCode(() => service.lockForPayment(PHARMACIST_ACTOR, INBOX_ID), "missing_price");
  },
});

Deno.test({
  ...testOpts,
  name:
    "lockForPayment — reservation guard fails (concurrent depletion) -> 409 insufficient_stock; tx rolls back",
  async fn() {
    const exactStock = fakeStock({ id: STOCK_EXACT_ID, salePrice: 2.5 });
    const { service, calls } = makeService({
      inbox: fakeInbox(),
      rx: fakeRx(),
      rxItems: [fakeRxItem()],
      existingOrder: fakeOrder({ status: "draft" }),
      orderItems: [fakeOrderItem({ stockItemId: null, quantity: 30 })],
      findExactReturns: exactStock,
      reserveReturns: null, // reservation guard fails
    });
    await assertRejectsCode(() => service.lockForPayment(PHARMACIST_ACTOR, INBOX_ID), "insufficient_stock");
    // Stripe was still called (pre-tx); accepted as orphan.
    assertStrictEquals(calls.stripeCalls.length, 1);
    // tx was started and rolled back.
    assertEquals(calls.tx, { started: 1, committed: 0, rolledBack: 1 });
    // No payment record persisted.
    assertStrictEquals(calls.paymentRecordCreate.length, 0);
  },
});

Deno.test({
  ...testOpts,
  name:
    "lockForPayment — lock guard fails (status drift inside tx) -> 409 invalid_order_status",
  async fn() {
    const exactStock = fakeStock({ id: STOCK_EXACT_ID, salePrice: 2.5 });
    const { service, calls } = makeService({
      inbox: fakeInbox(),
      rx: fakeRx(),
      rxItems: [fakeRxItem()],
      existingOrder: fakeOrder({ status: "draft" }),
      orderItems: [fakeOrderItem({ stockItemId: null, quantity: 30 })],
      findExactReturns: exactStock,
      lockReturns: null, // status drifted: lockForPayment WHERE status='draft' returned 0 rows
    });
    await assertRejectsCode(() => service.lockForPayment(PHARMACIST_ACTOR, INBOX_ID), "invalid_order_status");
    assertStrictEquals(calls.tx.rolledBack, 1);
  },
});

Deno.test({
  ...testOpts,
  name:
    "lockForPayment — unique-violation on payment record insert -> 409 concurrent_payment_request",
  async fn() {
    const exactStock = fakeStock({ id: STOCK_EXACT_ID, salePrice: 2.5 });
    const { service, calls } = makeService({
      inbox: fakeInbox(),
      rx: fakeRx(),
      rxItems: [fakeRxItem()],
      existingOrder: fakeOrder({ status: "draft" }),
      orderItems: [fakeOrderItem({ stockItemId: null, quantity: 30 })],
      findExactReturns: exactStock,
      createRecordThrows: Object.assign(new Error("dup"), { code: "23505" }),
    });
    await assertRejectsCode(() => service.lockForPayment(PHARMACIST_ACTOR, INBOX_ID), "concurrent_payment_request");
    assertStrictEquals(calls.tx.rolledBack, 1);
  },
});

Deno.test({
  ...testOpts,
  name:
    "lockForPayment — Stripe call throws -> 502 payment_provider_error; no DB writes",
  async fn() {
    const exactStock = fakeStock({ id: STOCK_EXACT_ID, salePrice: 2.5 });
    const { service, calls } = makeService({
      inbox: fakeInbox(),
      rx: fakeRx(),
      rxItems: [fakeRxItem()],
      existingOrder: fakeOrder({ status: "draft" }),
      orderItems: [fakeOrderItem({ stockItemId: null, quantity: 30 })],
      findExactReturns: exactStock,
      stripeThrows: new Error("Stripe is down"),
    });
    const err = await assertRejectsCode(
      () => service.lockForPayment(PHARMACIST_ACTOR, INBOX_ID),
      "payment_provider_error",
    );
    assertStrictEquals(err.status, 502);
    assertStrictEquals(err.message.includes("Stripe is down"), true);
    // No tx opened.
    assertStrictEquals(calls.tx.started, 0);
    assertStrictEquals(calls.paymentRecordCreate.length, 0);
    assertStrictEquals(calls.stockReserveCalls.length, 0);
  },
});

// ===========================================================================
// renewPaymentSession
// ===========================================================================

Deno.test({
  ...testOpts,
  name:
    "renewPaymentSession — existing open record, no force -> returns existing summary (no Stripe / no DB)",
  async fn() {
    const { service, calls } = makeService({
      orderById: fakeOrder({ status: "awaiting_payment", patientDueAmount: 50 }),
      existingOpenRecord: fakePaymentRecord(),
    });
    const summary = await service.renewPaymentSession(PATIENT_ACTOR, ORDER_ID);
    assertStrictEquals(summary.paymentRecordId, PAYMENT_RECORD_ID);
    assertStrictEquals(calls.stripeCalls.length, 0);
    assertStrictEquals(calls.paymentRecordCreate.length, 0);
    assertStrictEquals(calls.paymentRecordCancelled.length, 0);
  },
});

Deno.test({
  ...testOpts,
  name:
    "renewPaymentSession — force=true with existing open record cancels old + creates new + outbox",
  async fn() {
    const { service, calls } = makeService({
      rx: fakeRx(),
      orderById: fakeOrder({ status: "awaiting_payment", patientDueAmount: 50 }),
      existingOpenRecord: fakePaymentRecord(),
    });
    const summary = await service.renewPaymentSession(PATIENT_ACTOR, ORDER_ID, {
      force: true,
    });
    assertStrictEquals(summary.status, "pending");
    assertStrictEquals(calls.paymentRecordCancelled.length, 1);
    assertStrictEquals(calls.paymentRecordCancelled[0], PAYMENT_RECORD_ID);
    assertStrictEquals(calls.paymentRecordCreate.length, 1);
    assertStrictEquals(calls.outbox.length, 1);
    assertStrictEquals(calls.outbox[0].eventType, "order.payment_session_renewed");
    assertStrictEquals(calls.audit.length, 1);
    assertStrictEquals(calls.audit[0].purpose, "order.payment_session_renewed");
  },
});

Deno.test({
  ...testOpts,
  name:
    "renewPaymentSession — no existing open record -> creates new fresh session",
  async fn() {
    const { service, calls } = makeService({
      rx: fakeRx(),
      orderById: fakeOrder({ status: "awaiting_payment", patientDueAmount: 50 }),
      existingOpenRecord: null,
    });
    await service.renewPaymentSession(PATIENT_ACTOR, ORDER_ID);
    assertStrictEquals(calls.paymentRecordCancelled.length, 0);
    assertStrictEquals(calls.paymentRecordCreate.length, 1);
  },
});

Deno.test({
  ...testOpts,
  name:
    "renewPaymentSession — order doesn't belong to patient -> 404 order_not_found",
  async fn() {
    const { service } = makeService({
      orderById: fakeOrder({ patientId: "other-patient" }),
    });
    await assertRejectsCode(() => service.renewPaymentSession(PATIENT_ACTOR, ORDER_ID), "order_not_found");
  },
});

Deno.test({
  ...testOpts,
  name:
    "renewPaymentSession — order not in awaiting_payment -> 409 invalid_order_status",
  async fn() {
    const { service } = makeService({
      orderById: fakeOrder({ status: "draft" }),
    });
    await assertRejectsCode(() => service.renewPaymentSession(PATIENT_ACTOR, ORDER_ID), "invalid_order_status");
  },
});

Deno.test({
  ...testOpts,
  name: "renewPaymentSession — non-patient role -> 403 role_cannot_request_payment",
  async fn() {
    const { service } = makeService();
    await assertRejectsCode(
      () =>
        service.renewPaymentSession(
          { ...PATIENT_ACTOR, role: "doctor" },
          ORDER_ID,
        ),
      "role_cannot_request_payment",
    );
  },
});

Deno.test({
  ...testOpts,
  name:
    "renewPaymentSession — 23505 on payment record insert -> 409 concurrent_payment_request",
  async fn() {
    const { service } = makeService({
      rx: fakeRx(),
      orderById: fakeOrder({ status: "awaiting_payment", patientDueAmount: 50 }),
      existingOpenRecord: null,
      createRecordThrows: Object.assign(new Error("dup"), { code: "23505" }),
    });
    await assertRejectsCode(() => service.renewPaymentSession(PATIENT_ACTOR, ORDER_ID), "concurrent_payment_request");
  },
});

// ===========================================================================
// getPaymentInfo
// ===========================================================================

Deno.test({
  ...testOpts,
  name:
    "getPaymentInfo — happy path with open session returns order + items + session",
  async fn() {
    const { service } = makeService({
      orderById: fakeOrder({ status: "awaiting_payment" }),
      orderItems: [fakeOrderItem()],
      existingOpenRecord: fakePaymentRecord(),
    });
    const info = await service.getPaymentInfo(PATIENT_ACTOR, ORDER_ID);
    assertStrictEquals(info.order.id, ORDER_ID);
    assertStrictEquals(info.items.length, 1);
    assertStrictEquals(info.paymentSession?.paymentRecordId, PAYMENT_RECORD_ID);
  },
});

Deno.test({
  ...testOpts,
  name: "getPaymentInfo — no open session -> paymentSession is null",
  async fn() {
    const { service } = makeService({
      orderById: fakeOrder({ status: "awaiting_payment" }),
      orderItems: [],
      existingOpenRecord: null,
    });
    const info = await service.getPaymentInfo(PATIENT_ACTOR, ORDER_ID);
    assertStrictEquals(info.paymentSession, null);
  },
});

Deno.test({
  ...testOpts,
  name: "getPaymentInfo — cross-patient -> 404 order_not_found",
  async fn() {
    const { service } = makeService({
      orderById: fakeOrder({ patientId: "other-patient" }),
    });
    await assertRejectsCode(() => service.getPaymentInfo(PATIENT_ACTOR, ORDER_ID), "order_not_found");
  },
});

Deno.test({
  ...testOpts,
  name: "getPaymentInfo — invalid uuid -> 400 invalid_order_id",
  async fn() {
    const { service } = makeService();
    await assertRejectsCode(() => service.getPaymentInfo(PATIENT_ACTOR, "not-a-uuid"), "invalid_order_id");
  },
});

// ===========================================================================
// Safety-review hardening (PR #34 review):
//   1. Orphan-Stripe-session reconciliation log on tx failure.
//   2. Patient payment-info excludes sensitive operational fields.
// ===========================================================================

Deno.test({
  ...testOpts,
  name:
    "lockForPayment — Stripe succeeds, lock guard fails -> orphan session logged with provider record id, checkout url, idempotency key, flow",
  async fn() {
    const { service, orphanLog } = makeService({
      inbox: fakeInbox(),
      rx: fakeRx(),
      rxItems: [fakeRxItem()],
      existingOrder: fakeOrder({ status: "draft" }),
      orderItems: [
        fakeOrderItem({ stockItemId: null, quantity: 30, unitPrice: null }),
      ],
      findExactReturns: fakeStock({
        id: STOCK_EXACT_ID,
        salePrice: 2.5,
        quantityAvailable: 100,
      }),
      // Lock guard returns null -> tx body throws invalid_order_status.
      lockReturns: null,
    });

    await assertRejectsCode(
      () => service.lockForPayment(PHARMACIST_ACTOR, INBOX_ID, {}),
      "invalid_order_status",
    );

    assertStrictEquals(orphanLog.entries.length, 1);
    const entry = orphanLog.entries[0];
    assertStrictEquals(entry.orderId, ORDER_ID);
    assertStrictEquals(entry.providerRecordId, "cs_test_111");
    assertStrictEquals(
      entry.checkoutUrl,
      "https://stripe.test/cs_test_111",
    );
    assertStrictEquals(entry.provider, "stripe");
    assertStrictEquals(
      entry.idempotencyKey,
      `order:${ORDER_ID}:draft-lock`,
    );
    assertStrictEquals(entry.flow, "lock_for_payment");
    assertStrictEquals(entry.errorCode, "invalid_order_status");
    // occurredAt is set to an ISO timestamp.
    assertStrictEquals(typeof entry.occurredAt, "string");
  },
});

Deno.test({
  ...testOpts,
  name:
    "lockForPayment — Stripe succeeds, payment record insert fails (23505) -> orphan logged with errorCode concurrent_payment_request",
  async fn() {
    const { service, orphanLog } = makeService({
      inbox: fakeInbox(),
      rx: fakeRx(),
      rxItems: [fakeRxItem()],
      existingOrder: fakeOrder({ status: "draft" }),
      orderItems: [
        fakeOrderItem({ stockItemId: null, quantity: 30, unitPrice: null }),
      ],
      findExactReturns: fakeStock({
        id: STOCK_EXACT_ID,
        salePrice: 2.5,
        quantityAvailable: 100,
      }),
      createRecordThrows: Object.assign(new Error("dup"), { code: "23505" }),
    });

    await assertRejectsCode(
      () => service.lockForPayment(PHARMACIST_ACTOR, INBOX_ID, {}),
      "concurrent_payment_request",
    );

    assertStrictEquals(orphanLog.entries.length, 1);
    assertStrictEquals(
      orphanLog.entries[0].errorCode,
      "concurrent_payment_request",
    );
    assertStrictEquals(
      orphanLog.entries[0].flow,
      "lock_for_payment",
    );
  },
});

Deno.test({
  ...testOpts,
  name:
    "lockForPayment — Stripe fails BEFORE any DB call -> NO orphan log (nothing was created to orphan)",
  async fn() {
    const { service, orphanLog } = makeService({
      inbox: fakeInbox(),
      rx: fakeRx(),
      rxItems: [fakeRxItem()],
      existingOrder: fakeOrder({ status: "draft" }),
      orderItems: [
        fakeOrderItem({ stockItemId: null, quantity: 30, unitPrice: null }),
      ],
      findExactReturns: fakeStock({
        id: STOCK_EXACT_ID,
        salePrice: 2.5,
        quantityAvailable: 100,
      }),
      stripeThrows: new Error("network down"),
    });

    await assertRejectsCode(
      () => service.lockForPayment(PHARMACIST_ACTOR, INBOX_ID, {}),
      "payment_provider_error",
    );

    assertStrictEquals(orphanLog.entries.length, 0);
  },
});

Deno.test({
  ...testOpts,
  name:
    "lockForPayment — idempotent return path (awaiting_payment + open record) does NOT log orphan",
  async fn() {
    const lockedOrder = fakeOrder({
      status: "awaiting_payment",
      totalAmount: 75,
      patientDueAmount: 75,
    });
    const openRecord = fakePaymentRecord({});
    const { service, orphanLog } = makeService({
      inbox: fakeInbox(),
      rx: fakeRx(),
      existingOrder: lockedOrder,
      existingOpenRecord: openRecord,
    });

    const summary = await service.lockForPayment(PHARMACIST_ACTOR, INBOX_ID, {});
    assertStrictEquals(summary.paymentRecordId, openRecord.id);
    // No Stripe call, no tx, no orphan possible.
    assertStrictEquals(orphanLog.entries.length, 0);
  },
});

Deno.test({
  ...testOpts,
  name:
    "renewPaymentSession — Stripe succeeds, payment record insert fails (23505) -> orphan logged with flow renew_payment",
  async fn() {
    const lockedOrder = fakeOrder({
      status: "awaiting_payment",
      totalAmount: 75,
      patientDueAmount: 75,
    });
    const { service, orphanLog } = makeService({
      rx: fakeRx(),
      orderById: lockedOrder,
      existingOpenRecord: null,
      createRecordThrows: Object.assign(new Error("dup"), { code: "23505" }),
    });

    await assertRejectsCode(
      () =>
        service.renewPaymentSession(PATIENT_ACTOR, ORDER_ID, {}),
      "concurrent_payment_request",
    );

    assertStrictEquals(orphanLog.entries.length, 1);
    const entry = orphanLog.entries[0];
    assertStrictEquals(entry.flow, "renew_payment");
    assertStrictEquals(
      entry.errorCode,
      "concurrent_payment_request",
    );
    // Renew uses a time-suffixed idempotency key; just check the prefix.
    assertStrictEquals(
      typeof entry.idempotencyKey === "string" &&
        (entry.idempotencyKey as string).startsWith(
          `order:${ORDER_ID}:renew:`,
        ),
      true,
    );
  },
});

Deno.test({
  ...testOpts,
  name:
    "getPaymentInfo — slim DTO omits pharmacist memberships, stock_item_id, dispensed_medication_code, reimbursement_rate, internal timestamps",
  async fn() {
    const orderWithMemberships = fakeOrder({
      status: "awaiting_payment",
      patientId: PATIENT_ID,
      // These pharmacist identities MUST NOT leak via payment-info.
      createdByMembershipId: PHARMACIST_MEMBERSHIP,
      assembledByMembershipId: PHARMACIST_MEMBERSHIP,
      lockedByMembershipId: PHARMACIST_MEMBERSHIP,
      assembledAt: "2026-05-13T09:00:00.000Z",
      updatedAt: "2026-05-13T10:00:00.000Z",
      partialOrderReason: "supplier-restock-eta-3d",
      refillRequestId: "33333333-3333-4333-8333-aaaaaaaaaaaa",
      paymentId: "33333333-3333-4333-8333-bbbbbbbbbbbb",
    });
    const itemWithInternals = fakeOrderItem({
      stockItemId: STOCK_EXACT_ID,
      quantity: 30,
      unitPrice: 2.5,
      dispensedMedicationCode: "CIS-12345",
      dispensedMedicationName: "Doliprane 500mg",
      isGenericSubstitution: false,
      reimbursementRate: 0.65,
    });

    const { service } = makeService({
      orderById: orderWithMemberships,
      orderItems: [itemWithInternals],
      existingOpenRecord: fakePaymentRecord({}),
    });

    const info = await service.getPaymentInfo(PATIENT_ACTOR, ORDER_ID);

    // ---- The slim view contains exactly the patient-needed fields.
    const orderKeys = Object.keys(info.order).sort();
    assertEquals(orderKeys, [
      "cancellationReason",
      "cancelledAt",
      "createdAt",
      "currencyCode",
      "id",
      "lockedForPaymentAt",
      "paidAt",
      "patientDueAmount",
      "pharmacyTenantId",
      "prescriptionId",
      "reimbursedAmount",
      "status",
      "totalAmount",
    ]);

    // ---- Crucially, none of the internal fields leak.
    const orderRecord = info.order as unknown as Record<string, unknown>;
    assertStrictEquals(orderRecord.createdByMembershipId, undefined);
    assertStrictEquals(orderRecord.assembledByMembershipId, undefined);
    assertStrictEquals(orderRecord.lockedByMembershipId, undefined);
    assertStrictEquals(orderRecord.assembledAt, undefined);
    assertStrictEquals(orderRecord.updatedAt, undefined);
    assertStrictEquals(orderRecord.partialOrderReason, undefined);
    assertStrictEquals(orderRecord.refillRequestId, undefined);
    assertStrictEquals(orderRecord.paymentId, undefined);

    // ---- Item slim view: only payment-relevant fields.
    assertStrictEquals(info.items.length, 1);
    const itemKeys = Object.keys(info.items[0]).sort();
    assertEquals(itemKeys, [
      "dispensedMedicationName",
      "id",
      "isGenericSubstitution",
      "patientChoice",
      "prescriptionItemId",
      "quantity",
      "status",
      "unavailableReason",
      "unitPrice",
    ]);

    const itemRecord = info.items[0] as unknown as Record<string, unknown>;
    assertStrictEquals(itemRecord.stockItemId, undefined);
    assertStrictEquals(itemRecord.dispensedMedicationCode, undefined);
    assertStrictEquals(itemRecord.reimbursementRate, undefined);
    assertStrictEquals(itemRecord.createdAt, undefined);
  },
});

