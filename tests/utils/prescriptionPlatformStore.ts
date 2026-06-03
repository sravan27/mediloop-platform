/**
 * In-memory store + service wiring for prescription-platform lifecycle
 * integration tests (stabilization / E2E hardening PR).
 *
 * All repositories are fakes backed by this store so a single
 * `runPlatformLifecycle()` call can exercise the real service
 * orchestrators end-to-end without Postgres.
 */

import type { QueryRunner } from "../../backend/shared/services/transaction.ts";
import {
  type PrescriptionActor,
  PrescriptionService,
  type WithTransactionFn,
} from "../../backend/modules/prescriptions/services/prescriptionService.ts";
import { PrescriptionRoutingService } from "../../backend/modules/prescriptions/services/prescriptionRoutingService.ts";
import { PharmacyInboxService } from "../../backend/modules/prescriptions/services/pharmacyInboxService.ts";
import { PharmacyPreparationService } from "../../backend/modules/prescriptions/services/pharmacyPreparationService.ts";
import { PharmacyOrderAssemblyService } from "../../backend/modules/prescriptions/services/pharmacyOrderAssemblyService.ts";
import { OrderPaymentService } from "../../backend/modules/prescriptions/services/orderPaymentService.ts";
import { PaymentWebhookService } from "../../backend/modules/prescriptions/services/paymentWebhookService.ts";
import { PackagingService } from "../../backend/modules/prescriptions/services/packagingService.ts";
import { DeliveryScanService } from "../../backend/modules/prescriptions/services/deliveryScanService.ts";
import {
  emptyUserProfileHints,
  passthroughEnrichPrescription,
  passthroughEnrichPrescriptions,
} from "./prescriptionTestHelpers.ts";
import type { DeliveryScanCaller } from "../../backend/modules/prescriptions/services/deliveryScanService.ts";
import type {
  Delivery,
  Package,
  PaymentProviderRecord,
  PharmacyInboxItem,
  PharmacyInboxStatus,
  PharmacyOrder,
  PharmacyOrderItem,
  PharmacyOrderStatus,
  PharmacyStockItem,
  Prescription,
  PrescriptionItem,
  PrescriptionStatus,
  RecurringPrescriptionPlan,
  RefillRequest,
} from "../../backend/modules/prescriptions/types/index.ts";
import type { PaymentWebhookInput } from "../../backend/modules/prescriptions/types/index.ts";

// ---------------------------------------------------------------------------
// Stable IDs (valid UUID v4 shapes for service validators)
// ---------------------------------------------------------------------------

export const PLATFORM_IDS = {
  RX_ID: "11111111-1111-4111-8111-111111111111",
  RX_ITEM_ID: "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa",
  PATIENT_ID: "22222222-2222-4222-8222-222222222222",
  DOCTOR_ID: "33333333-3333-4333-8333-333333333333",
  PROF_TENANT: "44444444-4444-4444-8444-444444444444",
  DOCTOR_MEMBERSHIP: "55555555-5555-4555-8555-555555555555",
  PHARMACY_TENANT: "66666666-6666-4666-8666-666666666666",
  OTHER_PHARMACY: "77777777-7777-4777-8777-777777777777",
  PATIENT_MEMBERSHIP: "cccccccc-cccc-4ccc-8ccc-cccccccccccc",
  PHARMACIST_ID: "dddddddd-dddd-4ddd-8ddd-dddddddddddd",
  PHARMACIST_MEMBERSHIP: "eeeeeeee-eeee-4eee-8eee-eeeeeeeeeeee",
  INBOX_ID: "99999999-9999-4999-8999-999999999999",
  ORDER_ID: "10101010-1010-4101-8101-101010101010",
  ORDER_ITEM_ID: "20202020-2020-4020-8202-202020202020",
  STOCK_ID: "30303030-3030-4030-8303-303030303030",
  PAYMENT_RECORD_ID: "40404040-4040-4040-8444-404040404040",
  PACKAGE_ID: "50505050-5050-4050-8505-505050505050",
  DELIVERY_ID: "60606060-6060-4060-8606-606060606060",
  PLAN_ID: "70707070-7070-4070-8707-707070707070",
  PROVIDER_ID: "80808080-8080-4080-8808-808080808080",
} as const;

export const PRIVACY_DENY_KEYS = [
  "rawToken",
  "qrPayload",
  "token",
  "officialPrescriptionQrPayloadRef",
  "officialPrescriptionId",
  "medicationName",
  "medicationCode",
  "clinicalContext",
  "prescriptionId",
  "patientAddress",
  "deliveryAddress",
  "street",
  "postalCode",
] as const;

export interface OutboxCapture {
  eventType: string;
  aggregateId: string;
  payload: Record<string, unknown>;
}

export interface LifecycleStage {
  name: string;
  status: string;
}

export class PlatformStore {
  rx: Prescription | null = null;
  items: PrescriptionItem[] = [];
  inbox: PharmacyInboxItem | null = null;
  order: PharmacyOrder | null = null;
  orderItems: PharmacyOrderItem[] = [];
  paymentRecord: PaymentProviderRecord | null = null;
  pkg: Package | null = null;
  delivery: Delivery | null = null;
  /** Raw delivery QR — only set immediately after seal; cleared after read tests. */
  lastSealRawToken: string | null = null;
  recurringPlan: RecurringPrescriptionPlan | null = null;
  refillRequests: RefillRequest[] = [];
  outbox: OutboxCapture[] = [];
  stages: LifecycleStage[] = [];
}

function stubTx(): WithTransactionFn {
  const runner: QueryRunner = {
    query: () => Promise.resolve({ rows: [] as Record<string, unknown>[] }),
  };
  return async <T>(fn: (r: QueryRunner) => Promise<T>) => await fn(runner);
}

function fakeRx(overrides: Partial<Prescription> = {}): Prescription {
  return {
    id: PLATFORM_IDS.RX_ID,
    countryCode: "FR",
    patientId: PLATFORM_IDS.PATIENT_ID,
    animalId: null,
    prescriberUserId: PLATFORM_IDS.DOCTOR_ID,
    professionalTenantId: PLATFORM_IDS.PROF_TENANT,
    createdByMembershipId: PLATFORM_IDS.DOCTOR_MEMBERSHIP,
    prescriberType: "doctor",
    prescriptionType: "normal",
    recurrenceType: "recurring",
    status: "draft",
    secureControlStatus: "not_secure",
    officialSystemStatus: "not_submitted",
    prescriptionSecurityLevel: "internal",
    jurisdiction: "FR",
    officialSubmissionStatus: "unavailable",
    clinicalContext: "PRIVATE clinical note",
    officialPrescriptionId: "OFFICIAL-123",
    officialPrescriptionQrPayloadRef: "qr-payload-ref-secret",
    signedDocumentFileId: null,
    expiresAt: null,
    signedAt: null,
    cancelledAt: null,
    cancellationReason: null,
    createdAt: "2026-05-13T00:00:00.000Z",
    updatedAt: "2026-05-13T00:00:00.000Z",
    ...overrides,
  } as Prescription;
}

function fakeItem(overrides: Partial<PrescriptionItem> = {}): PrescriptionItem {
  return {
    id: PLATFORM_IDS.RX_ITEM_ID,
    prescriptionId: PLATFORM_IDS.RX_ID,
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
    genericGroupCode: "GRP-PARA",
    isControlledOrSecured: false,
    instructions: null,
    structuredDosage: null,
    createdAt: "2026-05-13T00:00:00.000Z",
    ...overrides,
  };
}

function fakeInbox(overrides: Partial<PharmacyInboxItem> = {}): PharmacyInboxItem {
  return {
    id: PLATFORM_IDS.INBOX_ID,
    prescriptionId: PLATFORM_IDS.RX_ID,
    pharmacyTenantId: PLATFORM_IDS.PHARMACY_TENANT,
    sentByUserId: PLATFORM_IDS.PATIENT_ID,
    routedByMembershipId: PLATFORM_IDS.PATIENT_MEMBERSHIP,
    patientId: PLATFORM_IDS.PATIENT_ID,
    status: "received",
    createdAt: "2026-05-13T02:00:00.000Z",
    viewedAt: null,
    acceptedAt: null,
    acceptedByMembershipId: null,
    rejectedAt: null,
    rejectedByMembershipId: null,
    rejectionReason: null,
    preparationStartedAt: null,
    preparationStartedByMembershipId: null,
    refillRequestId: null,
    updatedAt: "2026-05-13T02:00:00.000Z",
    ...overrides,
  } as PharmacyInboxItem;
}

function fakeOrder(overrides: Partial<PharmacyOrder> = {}): PharmacyOrder {
  return {
    id: PLATFORM_IDS.ORDER_ID,
    prescriptionId: PLATFORM_IDS.RX_ID,
    refillRequestId: null,
    pharmacyTenantId: PLATFORM_IDS.PHARMACY_TENANT,
    createdByMembershipId: PLATFORM_IDS.PHARMACIST_MEMBERSHIP,
    patientId: PLATFORM_IDS.PATIENT_ID,
    status: "draft",
    partialOrderReason: null,
    paymentId: null,
    totalAmount: 75,
    reimbursedAmount: 0,
    patientDueAmount: 75,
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

function fakeOrderItem(overrides: Partial<PharmacyOrderItem> = {}): PharmacyOrderItem {
  return {
    id: PLATFORM_IDS.ORDER_ITEM_ID,
    orderId: PLATFORM_IDS.ORDER_ID,
    prescriptionItemId: PLATFORM_IDS.RX_ITEM_ID,
    stockItemId: PLATFORM_IDS.STOCK_ID,
    dispensedMedicationCode: "MED-EXACT",
    dispensedMedicationName: "Doliprane 1000mg",
    isGenericSubstitution: false,
    quantity: 30,
    unitPrice: 2.5,
    reimbursementRate: null,
    status: "dispensed",
    unavailableReason: null,
    patientChoice: null,
    createdAt: "2026-05-13T04:30:00.000Z",
    ...overrides,
  };
}

function fakeStock(overrides: Partial<PharmacyStockItem> = {}): PharmacyStockItem {
  return {
    id: PLATFORM_IDS.STOCK_ID,
    pharmacyTenantId: PLATFORM_IDS.PHARMACY_TENANT,
    medicationCatalogId: null,
    medicationCode: "MED-EXACT",
    medicationCodeSystem: "CIS",
    medicationName: "Doliprane 1000mg",
    activeSubstance: "paracetamol",
    genericGroupCode: "GRP-PARA",
    quantityAvailable: 100,
    quantityReserved: 0,
    reorderThreshold: 10,
    reorderQuantity: 50,
    availabilityStatus: "in_stock",
    supplierReference: null,
    expiryDate: null,
    batchNumber: null,
    unitCost: 1,
    salePrice: 2.5,
    reimbursementRate: null,
    createdAt: "2026-05-01T00:00:00.000Z",
    updatedAt: "2026-05-01T00:00:00.000Z",
    ...overrides,
  } as PharmacyStockItem;
}

function fakePlan(): RecurringPrescriptionPlan {
  return {
    id: PLATFORM_IDS.PLAN_ID,
    prescriptionId: PLATFORM_IDS.RX_ID,
    prescriptionItemId: PLATFORM_IDS.RX_ITEM_ID,
    patientId: PLATFORM_IDS.PATIENT_ID,
    cycleType: "monthly",
    cycleDays: null,
    totalAllowedRefills: 6,
    refillsUsed: 1,
    startDate: "2026-05-01",
    endDate: null,
    nextEligibleRefillDate: "2026-06-01",
    status: "active",
    requiresDoctorApprovalEachTime: true,
    securedRefillMode: "inherit",
    notes: null,
    lastReminderSentAt: null,
    lastReminderDueDate: null,
    createdAt: "2026-05-01T00:00:00.000Z",
    updatedAt: "2026-05-01T00:00:00.000Z",
  } as RecurringPrescriptionPlan;
}

function fakePackage(overrides: Partial<Package> = {}): Package {
  return {
    id: PLATFORM_IDS.PACKAGE_ID,
    orderId: PLATFORM_IDS.ORDER_ID,
    pharmacyTenantId: PLATFORM_IDS.PHARMACY_TENANT,
    packageReference: "PKG-2026-LIFE01",
    status: "created",
    packedByUserId: null,
    sealedAt: null,
    tamperEvidentSealCode: null,
    temperatureRequirement: "room_temperature",
    metadata: {},
    createdAt: "2026-05-13T05:30:00.000Z",
    updatedAt: "2026-05-13T05:30:00.000Z",
    ...overrides,
  };
}

function fakeDelivery(overrides: Partial<Delivery> = {}): Delivery {
  const future = new Date(Date.now() + 14 * 24 * 60 * 60 * 1000).toISOString();
  return {
    id: PLATFORM_IDS.DELIVERY_ID,
    orderId: PLATFORM_IDS.ORDER_ID,
    packageId: PLATFORM_IDS.PACKAGE_ID,
    deliveryProviderId: null,
    assignedCourierUserId: null,
    assignedByUserId: null,
    assignedAt: null,
    assignmentConfirmedAt: null,
    serviceLevel: null,
    promisedBy: null,
    slaAcceptedAt: null,
    slaStatus: null,
    status: "pending_assignment",
    deliveryVerificationTokenHash: "pending-hash",
    tokenExpiresAt: future,
    deliveryQrFileId: null,
    recipientType: "patient",
    recipientName: null,
    recipientVerifiedAt: null,
    pickedUpAt: null,
    deliveredAt: null,
    failedAt: null,
    failureReason: null,
    metadata: {},
    createdAt: "2026-05-13T06:00:00.000Z",
    updatedAt: "2026-05-13T06:00:00.000Z",
    ...overrides,
  };
}

export interface PlatformHarness {
  store: PlatformStore;
  actors: {
    doctor: PrescriptionActor;
    patient: PrescriptionActor;
    pharmacist: PrescriptionActor;
    otherPharmacist: PrescriptionActor;
    deliveryCaller: DeliveryScanCaller;
  };
  prescriptionService: PrescriptionService;
  routingService: PrescriptionRoutingService;
  inboxService: PharmacyInboxService;
  preparationService: PharmacyPreparationService;
  assemblyService: PharmacyOrderAssemblyService;
  paymentService: OrderPaymentService;
  webhookService: PaymentWebhookService;
  packagingService: PackagingService;
  deliveryService: DeliveryScanService;
}

export function buildPlatformHarness(store: PlatformStore): PlatformHarness {
  const tx = stubTx();
  const appendOutbox = (
    input: {
      eventType: string;
      aggregateId: string;
      payload?: Record<string, unknown>;
    },
    _runner?: QueryRunner,
  ) => {
    store.outbox.push({
      eventType: input.eventType,
      aggregateId: input.aggregateId,
      payload: input.payload ?? {},
    });
    return Promise.resolve({ id: `outbox-${store.outbox.length}` });
  };

  const prescriptionRepo = {
    createDraft: (input: unknown) => {
      store.rx = fakeRx({
        status: "draft",
        patientId: (input as { patientId: string }).patientId,
        countryCode: (input as { countryCode: "FR" }).countryCode,
      });
      return Promise.resolve(store.rx);
    },
    findById: (id: string) =>
      Promise.resolve(store.rx?.id === id ? store.rx : null),
    listItems: (id: string) =>
      Promise.resolve(
        store.rx?.id === id ? store.items : [],
      ),
    addItem: (input: unknown) => {
      const row = fakeItem({
        prescriptionId: (input as { prescriptionId: string }).prescriptionId,
        medicationCode: (input as { medicationCode: string }).medicationCode,
        medicationName: (input as { medicationName: string }).medicationName,
        prescribedQuantity: (input as { prescribedQuantity: number })
          .prescribedQuantity,
      });
      store.items = [row];
      return Promise.resolve(row);
    },
    updateDraft: () => Promise.resolve(store.rx),
    markValidated: (id: string) => {
      if (!store.rx || store.rx.id !== id) return Promise.resolve(null);
      store.rx = { ...store.rx, status: "clinically_validated" as PrescriptionStatus };
      return Promise.resolve(store.rx);
    },
    markSigned: (id: string, signedAt: string) => {
      if (!store.rx || store.rx.id !== id) return Promise.resolve(null);
      store.rx = {
        ...store.rx,
        status: "signed" as PrescriptionStatus,
        signedAt,
      };
      return Promise.resolve(store.rx);
    },
    markSentToPharmacy: (id: string) => {
      if (!store.rx || store.rx.id !== id) return Promise.resolve(null);
      store.rx = { ...store.rx, status: "sent_to_pharmacy" as PrescriptionStatus };
      return Promise.resolve(store.rx);
    },
  };

  const snapshotRepo = {
    create: () => Promise.resolve({ id: "snap-1" }),
  };

  const prescriptionService = new PrescriptionService(
    prescriptionRepo as never,
    { appendEvent: appendOutbox } as never,
    () => Promise.resolve(),
    tx,
    snapshotRepo as never,
    passthroughEnrichPrescriptions,
    passthroughEnrichPrescription,
    () => Promise.resolve(true),
  );

  const routingService = new PrescriptionRoutingService(
    prescriptionRepo as never,
    {
      findByPrescriptionAndPharmacy: () => Promise.resolve(null),
      findActiveAcceptedRow: () => Promise.resolve(null),
      create: (_input: unknown) => {
        store.inbox = fakeInbox({ status: "received" });
        return Promise.resolve(store.inbox);
      },
    } as never,
    {
      findPreferredPharmacyTenantId: () =>
        Promise.resolve(PLATFORM_IDS.PHARMACY_TENANT),
    } as never,
    {
      isActivePharmacyTenant: (id: string) =>
        Promise.resolve(id === PLATFORM_IDS.PHARMACY_TENANT),
    } as never,
    { appendEvent: appendOutbox } as never,
    () => Promise.resolve(),
    tx,
  );

  const inboxRepo = {
    findById: (id: string) =>
      Promise.resolve(store.inbox?.id === id ? store.inbox : null),
    markAccepted: (
      id: string,
      input: { acceptedAt: string; acceptedByMembershipId: string | null },
    ) => {
      if (!store.inbox || store.inbox.id !== id) return Promise.resolve(null);
      store.inbox = {
        ...store.inbox,
        status: "accepted" as PharmacyInboxStatus,
        acceptedAt: input.acceptedAt,
        acceptedByMembershipId: input.acceptedByMembershipId,
      };
      return Promise.resolve(store.inbox);
    },
    markPreparing: (
      id: string,
      input: { preparationStartedAt: string; preparationStartedByMembershipId: string | null },
    ) => {
      if (!store.inbox || store.inbox.id !== id) return Promise.resolve(null);
      store.inbox = {
        ...store.inbox,
        status: "preparing" as PharmacyInboxStatus,
        preparationStartedAt: input.preparationStartedAt,
        preparationStartedByMembershipId: input.preparationStartedByMembershipId,
      };
      return Promise.resolve(store.inbox);
    },
  };

  const inboxService = new PharmacyInboxService(
    inboxRepo as never,
    prescriptionRepo as never,
    { appendEvent: appendOutbox } as never,
    () => Promise.resolve(),
    tx,
  );

  const preparationStockRepo = {
    findExactByMedicationCodes: () => Promise.resolve([fakeStock()]),
    findGenericAlternatives: () => Promise.resolve([]),
    findPendingSupplierOrderInfo: () => Promise.resolve(new Map()),
  };

  const preparationRefillRepo = {
    findById: () => Promise.resolve(null),
  };
  const preparationSecuredArtifactRepo = {
    findActiveByPrescriptionId: () => Promise.resolve(null),
  };

  const preparationDocumentTrustService = {
    buildTrustPanelForInbox: () => Promise.resolve(null),
    buildTrustSummaryForInbox: () => Promise.resolve(null),
  };

  const preparationService = new PharmacyPreparationService(
    inboxRepo as never,
    prescriptionRepo as never,
    preparationStockRepo as never,
    preparationRefillRepo as never,
    preparationSecuredArtifactRepo as never,
    preparationDocumentTrustService as never,
    { appendEvent: () => Promise.resolve() } as never,
    async () => {},
    tx,
  );

  const orderRepo = {
    findOpenByPrescriptionAndPharmacy: (
      prescriptionId: string,
      pharmacyTenantId: string,
    ) =>
      Promise.resolve(
        store.order &&
            store.order.prescriptionId === prescriptionId &&
            store.order.pharmacyTenantId === pharmacyTenantId
          ? store.order
          : null,
      ),
    createDraft: () => {
      store.order = fakeOrder({ status: "draft" });
      store.orderItems = [];
      return Promise.resolve(store.order);
    },
    upsertItem: (_orderId: string, line: { quantity: number; unitPrice?: number }) => {
      const item = fakeOrderItem({
        quantity: line.quantity,
        unitPrice: line.unitPrice ?? 2.5,
        status: "dispensed",
      });
      store.orderItems = [item];
      return Promise.resolve(item);
    },
    stampAssembled: (orderId: string) => {
      if (!store.order || store.order.id !== orderId) return Promise.resolve(null);
      store.order = {
        ...store.order,
        status: "draft" as PharmacyOrderStatus,
        assembledAt: new Date().toISOString(),
        assembledByMembershipId: PLATFORM_IDS.PHARMACIST_MEMBERSHIP,
      };
      return Promise.resolve(store.order);
    },
    findById: (id: string) =>
      Promise.resolve(store.order?.id === id ? store.order : null),
    listItems: (id: string) =>
      Promise.resolve(store.order?.id === id ? store.orderItems : []),
    lockForPayment: (
      orderId: string,
      lock: {
        totalAmount: number;
        patientDueAmount: number;
        reimbursedAmount?: number;
        currencyCode?: string;
        lockedByMembershipId?: string | null;
      },
    ) => {
      if (!store.order || store.order.id !== orderId) return Promise.resolve(null);
      store.order = {
        ...store.order,
        status: "awaiting_payment" as PharmacyOrderStatus,
        lockedForPaymentAt: new Date().toISOString(),
        totalAmount: lock.totalAmount,
        patientDueAmount: lock.patientDueAmount,
        reimbursedAmount: lock.reimbursedAmount ?? 0,
        currencyCode: lock.currencyCode ?? "EUR",
        lockedByMembershipId: lock.lockedByMembershipId ?? null,
      };
      return Promise.resolve(store.order);
    },
    markPaid: (orderId: string, paymentRecordId: string) => {
      if (!store.order || store.order.id !== orderId) return Promise.resolve(null);
      store.order = {
        ...store.order,
        status: "paid" as PharmacyOrderStatus,
        paidAt: new Date().toISOString(),
        paymentId: paymentRecordId,
      };
      return Promise.resolve(store.order);
    },
    setItemUnitPriceIfMissing: () => Promise.resolve(undefined),
    setItemStockAssignment: () => Promise.resolve(undefined),
  };

  const assemblyService = new PharmacyOrderAssemblyService(
    inboxRepo as never,
    prescriptionRepo as never,
    orderRepo as never,
    { upsertForAssembly: () => Promise.resolve() } as never,
    {
      findExactByMedicationCodes: () => Promise.resolve([fakeStock()]),
      findGenericAlternatives: () => Promise.resolve([]),
      findByIds: () => Promise.resolve([fakeStock()]),
    } as never,
    { appendEvent: appendOutbox } as never,
    () => Promise.resolve(),
    tx,
  );

  const paymentRecordRepo = {
    create: (input: unknown) => {
      const row = {
        id: PLATFORM_IDS.PAYMENT_RECORD_ID,
        orderId: PLATFORM_IDS.ORDER_ID,
        patientId: PLATFORM_IDS.PATIENT_ID,
        pharmacyTenantId: PLATFORM_IDS.PHARMACY_TENANT,
        provider: "stripe",
        providerRecordId: "cs_test_lifecycle",
        providerRecordKind: "checkout_session",
        status: "pending",
        amount: 75,
        refundedAmount: 0,
        currencyCode: "EUR",
        metadata: {},
        authorizedAt: null,
        succeededAt: null,
        failedAt: null,
        cancelledAt: null,
        refundedAt: null,
        createdAt: new Date().toISOString(),
        updatedAt: new Date().toISOString(),
        ...(input as object),
      } as PaymentProviderRecord;
      store.paymentRecord = row;
      return Promise.resolve(row);
    },
    findOpenForOrder: () => Promise.resolve(store.paymentRecord),
    findOpenByProviderRecordId: (
      _provider: string,
      providerRecordId: string,
    ) =>
      Promise.resolve(
        store.paymentRecord?.providerRecordId === providerRecordId
          ? store.paymentRecord
          : null,
      ),
    markSucceeded: (id: string) => {
      if (!store.paymentRecord || store.paymentRecord.id !== id) {
        return Promise.resolve(null);
      }
      store.paymentRecord = { ...store.paymentRecord, status: "succeeded" };
      return Promise.resolve(store.paymentRecord);
    },
  };

  const paymentProvider = {
    provider: "stripe" as const,
    createCheckoutSession: () =>
      Promise.resolve({
        provider: "stripe" as const,
        providerRecordId: "cs_test_lifecycle",
        checkoutUrl: "https://stripe.test/cs_lifecycle",
        expiresAt: new Date(Date.now() + 3600_000).toISOString(),
      }),
  };

  const stockRepo = {
    findExactByMedicationCodes: () => Promise.resolve([fakeStock()]),
    findByIds: (_tenantId: string, ids: string[]) => {
      const map = new Map<string, PharmacyStockItem>();
      for (const id of ids) {
        map.set(id, fakeStock({ id }));
      }
      return Promise.resolve(map);
    },
    reserveQuantity: (stockItemId: string, _tenantId: string, quantity: number) =>
      Promise.resolve({
        ...fakeStock({ id: stockItemId }),
        quantityAvailable: 100 - quantity,
        quantityReserved: quantity,
      }),
    reserveForOrderLine: () => Promise.resolve(fakeStock()),
  };

  const stockMovementRepo = {
    recordReservation: () => Promise.resolve(),
    recordDispensedMovement: () => Promise.resolve(),
    recordReleasedMovement: () => Promise.resolve(),
  };

  const reimbursementLedgerRepo = {
    create: () =>
      Promise.resolve({
        id: "ledger-integration",
        orderId: PLATFORM_IDS.ORDER_ID,
        prescriptionId: PLATFORM_IDS.RX_ID,
        stripePaymentIntentId: null,
        stripeCheckoutSessionId: "cs_test",
        claimReference: null,
        totalAmount: 0,
        stripePatientAmount: 0,
        cnsClaimedAmount: 0,
        coveredAmount: 0,
        patientDueAmount: 0,
        status: "checkout_pending",
        createdAt: new Date().toISOString(),
        updatedAt: new Date().toISOString(),
      }),
    findLatestByOrderId: () => Promise.resolve(null),
  };

  const paymentService = new OrderPaymentService(
    paymentProvider as never,
    inboxRepo as never,
    prescriptionRepo as never,
    orderRepo as never,
    stockRepo as never,
    paymentRecordRepo as never,
    reimbursementLedgerRepo as never,
    stockMovementRepo as never,
    { appendEvent: appendOutbox } as never,
    () => Promise.resolve(),
    tx,
    () => {},
  );

  const webhookService = new PaymentWebhookService(
    {
      tryInsertReceived: () =>
        Promise.resolve({
          inserted: true,
          row: {
            eventId: "evt_lifecycle",
            eventType: "checkout.session.completed",
            provider: "stripe",
            status: "received",
            rawPayload: {},
            attemptCount: 0,
            lastError: null,
            receivedAt: new Date().toISOString(),
            processedAt: null,
            updatedAt: new Date().toISOString(),
          },
        }),
      markProcessed: () => Promise.resolve(),
      markFailed: () => Promise.resolve(),
    } as never,
    paymentRecordRepo as never,
    orderRepo as never,
    {
      finalizeReservation: () => Promise.resolve({ id: "mov-1" }),
      releaseReservation: () => Promise.resolve(null),
    } as never,
    stockMovementRepo as never,
    { appendEvent: appendOutbox } as never,
    tx,
    () => {},
  );

  const packageRepo = {
    findByOrderId: () => Promise.resolve(store.pkg),
    findById: (id: string) =>
      Promise.resolve(store.pkg?.id === id ? store.pkg : null),
    create: () => {
      store.pkg = fakePackage({ status: "created" });
      return Promise.resolve(store.pkg);
    },
    markSealed: () => {
      store.pkg = fakePackage({
        status: "sealed",
        sealedAt: new Date().toISOString(),
        packedByUserId: PLATFORM_IDS.PHARMACIST_ID,
      });
      return Promise.resolve(store.pkg);
    },
    transitionStatus: (input: { expectedStatus: string; newStatus: string }) => {
      if (!store.pkg || store.pkg.status !== input.expectedStatus) {
        return Promise.resolve(null);
      }
      store.pkg = { ...store.pkg, status: input.newStatus as Package["status"] };
      return Promise.resolve(store.pkg);
    },
  };

  const deliveryRepo = {
    create: (input: {
      deliveryVerificationTokenHash: string;
      tokenExpiresAt: string;
    }) => {
      store.delivery = fakeDelivery({
        deliveryVerificationTokenHash: input.deliveryVerificationTokenHash,
        tokenExpiresAt: input.tokenExpiresAt,
      });
      return Promise.resolve(store.delivery);
    },
    findByTokenHash: (hash: string) =>
      Promise.resolve(
        store.delivery?.deliveryVerificationTokenHash === hash
          ? store.delivery
          : null,
      ),
    findById: (id?: string) =>
      Promise.resolve(
        store.delivery && (!id || store.delivery.id === id)
          ? store.delivery
          : null,
      ),
    findByPackageId: () => Promise.resolve(store.delivery),
    markPickedUp: () => {
      if (!store.delivery) return Promise.resolve(null);
      store.delivery = {
        ...store.delivery,
        status: "picked_up",
        deliveryProviderId: PLATFORM_IDS.PROVIDER_ID,
        pickedUpAt: new Date().toISOString(),
      };
      return Promise.resolve(store.delivery);
    },
    markDelivered: (input: { recipientName?: string | null }) => {
      if (!store.delivery) return Promise.resolve(null);
      store.delivery = {
        ...store.delivery,
        status: "delivered",
        deliveredAt: new Date().toISOString(),
        recipientName: input.recipientName ?? "Patient",
      };
      return Promise.resolve(store.delivery);
    },
    markFailed: () => Promise.resolve(null),
    markReturnedToPharmacy: () => Promise.resolve(null),
  };

  const packagingService = new PackagingService(
    packageRepo as never,
    deliveryRepo as never,
    orderRepo as never,
    { appendEvent: appendOutbox } as never,
    tx,
    () => "PKG-2026-LIFE01",
  );

  const deliveryService = new DeliveryScanService(
    deliveryRepo as never,
    packageRepo as never,
    {
      log: () => Promise.resolve(),
      listByDeliveryId: () => Promise.resolve([]),
    } as never,
    { appendEvent: appendOutbox } as never,
    tx,
    {
      findById: () =>
        Promise.resolve({
          id: PLATFORM_IDS.PROVIDER_ID,
          name: "Platform Test Provider",
          legalName: "Platform Test Provider",
          tradingName: null,
          contactEmail: null,
          contactPhone: null,
          businessRegistrationNumber: null,
          operatingCountries: ["LU"],
          serviceAreas: [],
          onboardingStatus: "active",
          policyAcceptedAt: "2026-01-01T00:00:00.000Z",
          policyAcceptedByUserId: null,
          policyVersion: "1",
        }),
    },
    {
      findByProviderAndUser: (_providerId: string, userId: string) =>
        Promise.resolve({
          id: "courier-1",
          deliveryProviderId: PLATFORM_IDS.PROVIDER_ID,
          userId,
          membershipId: null,
          displayName: "Courier",
          phone: null,
          status: "active",
          handlingAckAt: null,
          createdAt: "",
          updatedAt: "",
        }),
    },
  );

  const actors = {
    doctor: {
      userId: PLATFORM_IDS.DOCTOR_ID,
      role: "doctor",
      tenantId: PLATFORM_IDS.PROF_TENANT,
      membershipId: PLATFORM_IDS.DOCTOR_MEMBERSHIP,
    },
    patient: {
      userId: PLATFORM_IDS.PATIENT_ID,
      role: "patient",
      tenantId: "patient-tenant-0000-0000-000000000000",
      membershipId: PLATFORM_IDS.PATIENT_MEMBERSHIP,
    },
    pharmacist: {
      userId: PLATFORM_IDS.PHARMACIST_ID,
      role: "pharmacist",
      tenantId: PLATFORM_IDS.PHARMACY_TENANT,
      membershipId: PLATFORM_IDS.PHARMACIST_MEMBERSHIP,
    },
    otherPharmacist: {
      userId: "other-pharmacist",
      role: "pharmacist",
      tenantId: PLATFORM_IDS.OTHER_PHARMACY,
      membershipId: "other-mem",
    },
    deliveryCaller: {
      providerId: PLATFORM_IDS.PROVIDER_ID,
      apiKeyId: "key-1",
    },
  };

  return {
    store,
    actors,
    prescriptionService,
    routingService,
    inboxService,
    preparationService,
    assemblyService,
    paymentService,
    webhookService,
    packagingService,
    deliveryService,
  };
}

export type LifecycleStopAfter =
  | "seal_package"
  | "delivery_complete";

export async function runPlatformLifecycle(
  harness: PlatformHarness,
  options: { stopAfter?: LifecycleStopAfter } = {},
): Promise<PlatformStore> {
  const { store, actors } = harness;
  const s = store;

  const draft = await harness.prescriptionService.createDraft(actors.doctor, {
    countryCode: "FR",
    patientId: PLATFORM_IDS.PATIENT_ID,
    prescriptionType: "normal",
    recurrenceType: "recurring",
  });
  s.stages.push({ name: "create_draft", status: draft.status });

  await harness.prescriptionService.addItem(actors.doctor, PLATFORM_IDS.RX_ID, {
    medicationCode: "MED-EXACT",
    medicationCodeSystem: "CIS",
    medicationName: "Doliprane 1000mg",
    prescribedQuantity: 30,
    unit: "tablet",
  });
  s.stages.push({ name: "add_item", status: "draft" });

  const validated = await harness.prescriptionService.validate(
    actors.doctor,
    PLATFORM_IDS.RX_ID,
  );
  s.stages.push({ name: "validate", status: validated.status });

  const signed = await harness.prescriptionService.sign(
    actors.doctor,
    PLATFORM_IDS.RX_ID,
  );
  s.stages.push({ name: "sign", status: signed.status });

  const routed = await harness.routingService.routeToPharmacy(
    actors.patient,
    PLATFORM_IDS.RX_ID,
    { pharmacyTenantId: PLATFORM_IDS.PHARMACY_TENANT },
  );
  s.stages.push({ name: "route_pharmacy", status: routed.status });

  const accepted = await harness.inboxService.accept(
    actors.pharmacist,
    PLATFORM_IDS.INBOX_ID,
  );
  s.stages.push({ name: "pharmacy_accept", status: accepted.status });

  const preparing = await harness.preparationService.startPreparation(
    actors.pharmacist,
    PLATFORM_IDS.INBOX_ID,
  );
  s.stages.push({ name: "start_preparation", status: preparing.inbox.status });

  const assembled = await harness.assemblyService.assembleOrder(
    actors.pharmacist,
    PLATFORM_IDS.INBOX_ID,
    {
      items: [{
        prescriptionItemId: PLATFORM_IDS.RX_ITEM_ID,
        fulfilmentKind: "exact",
        quantity: 30,
      }],
    },
  );
  s.stages.push({ name: "assemble_order", status: assembled.order.status });

  await harness.paymentService.lockForPayment(
    actors.pharmacist,
    PLATFORM_IDS.INBOX_ID,
    {},
  );
  s.stages.push({ name: "lock_payment", status: s.order?.status ?? "" });

  const webhookInput: PaymentWebhookInput = {
    eventId: "evt_lifecycle_paid",
    eventType: "checkout.session.completed",
    rawEvent: {
      id: "evt_lifecycle_paid",
      type: "checkout.session.completed",
      data: { object: { metadata: { order_id: PLATFORM_IDS.ORDER_ID } } },
    },
    object: {
      id: "cs_test_lifecycle",
      metadata: { order_id: PLATFORM_IDS.ORDER_ID },
      payment_intent: "pi_lifecycle",
    },
  };
  const paid = await harness.webhookService.handleEvent(webhookInput);
  s.stages.push({ name: "stripe_paid", status: paid.outcome });

  const pkg = await harness.packagingService.createPackage(
    actors.pharmacist,
    PLATFORM_IDS.ORDER_ID,
    {},
  );
  s.stages.push({ name: "create_package", status: pkg.status });

  const sealed = await harness.packagingService.sealPackage(
    actors.pharmacist,
    PLATFORM_IDS.PACKAGE_ID,
    {},
  );
  s.stages.push({ name: "seal_package", status: sealed.package.status });
  s.lastSealRawToken = sealed.rawToken;

  if (options.stopAfter === "seal_package") {
    return s;
  }

  const rawToken = sealed.rawToken;
  await harness.deliveryService.handleScan(actors.deliveryCaller, {
    token: rawToken,
    intent: "pickup",
  });
  s.stages.push({ name: "delivery_pickup", status: s.delivery?.status ?? "" });

  await harness.deliveryService.handleScan(actors.deliveryCaller, {
    token: rawToken,
    intent: "deliver",
    recipientName: "Patient",
  });
  s.stages.push({ name: "delivery_complete", status: s.delivery?.status ?? "" });

  if (options.stopAfter === "delivery_complete") {
    return s;
  }

  return s;
}

export function seedRecurringPlan(store: PlatformStore): RecurringPrescriptionPlan {
  const plan = fakePlan();
  store.recurringPlan = plan;
  return plan;
}

/** Deep-clone a recurring plan snapshot for before/after comparisons. */
export function snapshotRecurringPlan(
  plan: RecurringPrescriptionPlan,
): RecurringPrescriptionPlan {
  return structuredClone(plan);
}

/** Recursively scan JSON for forbidden privacy keys or mlp- token prefixes. */
export function assertNoPrivacyLeaks(
  value: unknown,
  label = "response",
): void {
  const json = JSON.stringify(value);
  for (const key of PRIVACY_DENY_KEYS) {
    if (json.includes(`"${key}"`)) {
      throw new Error(`${label} leaked forbidden key: ${key}`);
    }
  }
  if (/mlp-[A-Za-z0-9_-]{8,}/.test(json)) {
    throw new Error(`${label} leaked raw delivery token (mlp- prefix)`);
  }
  if (json.includes("qr-payload-ref-secret") || json.includes("OFFICIAL-123")) {
    throw new Error(`${label} leaked official prescription reference`);
  }
  if (json.includes("PRIVATE clinical note") || json.includes("Doliprane")) {
    throw new Error(`${label} leaked medication or clinical data`);
  }
}
