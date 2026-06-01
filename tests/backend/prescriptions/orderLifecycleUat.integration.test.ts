/**
 * UAT order lifecycle — minimal non-flaky guards (in-memory only, no live DB).
 *
 * Complements prescriptionPlatformLifecycle.test.ts (full harness; needs --allow-net).
 */

import {
  assert,
  assertEquals,
} from "https://deno.land/std@0.224.0/assert/mod.ts";
import { PrescriptionRoutingService } from "../../../backend/modules/prescriptions/services/prescriptionRoutingService.ts";
import { DeliveryScanService } from "../../../backend/modules/prescriptions/services/deliveryScanService.ts";
import { DeliveryOperationalService } from "../../../backend/modules/prescriptions/services/deliveryOperationalService.ts";
import { RefillApprovalService } from "../../../backend/modules/prescriptions/services/refillApprovalService.ts";
import type { DeliveryOperationalDbRow } from "../../../backend/modules/prescriptions/repositories/deliveryRepository.ts";
import type {
  Delivery,
  Package,
  PharmacyInboxItem,
  Prescription,
  RecurringPrescriptionPlan,
  RefillRequest,
} from "../../../backend/modules/prescriptions/types/index.ts";
import type { PrescriptionActor } from "../../../backend/modules/prescriptions/services/prescriptionService.ts";
import type { ResolvedActiveContext } from "../../../backend/modules/auth/types/activeContext.ts";
import {
  activeDeliveryCourier,
  activeDeliveryProviderProfile,
  noopRecordAuditEvent,
} from "../../utils/prescriptionTestHelpers.ts";
import type { QueryRunner } from "../../../backend/shared/services/transaction.ts";

const testOpts = { sanitizeResources: false, sanitizeOps: false } as const;

// ---------------------------------------------------------------------------
// 1. Routing → pharmacy inbox
// ---------------------------------------------------------------------------

const RX_ID = "11111111-1111-4111-8111-111111111111";
const PATIENT_ID = "22222222-2222-4222-8222-222222222222";
const PHARMACY = "66666666-6666-4666-8666-666666666666";

const PATIENT_ACTOR: PrescriptionActor = {
  userId: PATIENT_ID,
  role: "patient",
  tenantId: "44444444-4444-4444-8444-444444444444",
  membershipId: "55555555-5555-4555-8555-555555555555",
};

function fakeRx(): Prescription {
  return {
    id: RX_ID,
    countryCode: "FR",
    patientId: PATIENT_ID,
    animalId: null,
    prescriberUserId: "33333333-3333-4333-8333-333333333333",
    professionalTenantId: "44444444-4444-4444-8444-444444444444",
    createdByMembershipId: "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa",
    prescriberType: "doctor",
    prescriptionType: "normal",
    recurrenceType: "one_off",
    status: "signed",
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
    updatedAt: "2026-05-13T01:00:00.000Z",
  };
}

Deno.test(
  "UAT: route-to-pharmacy creates pharmacy inbox row for pharmacist workflow",
  testOpts,
  async () => {
    const inboxCreates: Array<Record<string, unknown>> = [];

    const service = new PrescriptionRoutingService(
      { findById: () => Promise.resolve(fakeRx()) } as never,
      {
        create: (input: Record<string, unknown>) => {
          inboxCreates.push(input);
          return Promise.resolve({
            id: "inbox-1",
            prescriptionId: RX_ID,
            pharmacyTenantId: PHARMACY,
            status: "received",
            refillRequestId: null,
          } as PharmacyInboxItem);
        },
        findByPrescriptionAndPharmacy: () => Promise.resolve(null),
        findActiveAcceptedRow: () => Promise.resolve(null),
      } as never,
      { findPreferredPharmacyTenantId: () => Promise.resolve(null) } as never,
      {
        isActivePharmacyTenant: (id: string) =>
          Promise.resolve(id === PHARMACY),
      } as never,
      {
        appendEvent: () => Promise.resolve({ id: "outbox-1" }),
      } as never,
      () => Promise.resolve(),
      async <T>(fn: (r: QueryRunner) => Promise<T>) =>
        await fn({
          query: () => Promise.resolve({ rows: [] }),
        } as QueryRunner),
    );

    const result = await service.routeToPharmacy(PATIENT_ACTOR, RX_ID, {
      pharmacyTenantId: PHARMACY,
    });

    assertEquals(result.pharmacyTenantId, PHARMACY);
    assertEquals(inboxCreates.length, 1);
    assertEquals(inboxCreates[0].pharmacyTenantId, PHARMACY);
    assertEquals(inboxCreates[0].refillRequestId ?? null, null);
  },
);

// ---------------------------------------------------------------------------
// 2. Refill approval → pharmacy inbox linkage
// ---------------------------------------------------------------------------

const TENANT = "11111111-1111-4111-8111-111111111111";
const REQUEST_ID = "33333333-3333-4333-8333-333333333333";
const PLAN_ID = "44444444-4444-4444-8444-444444444444";
const ITEM_ID = "66666666-6666-4666-8666-666666666666";

const DOCTOR: PrescriptionActor = {
  userId: "doc-1",
  role: "doctor",
  tenantId: TENANT,
  membershipId: "mem-doc-1",
};

Deno.test(
  "UAT: refill approval inserts pharmacy inbox with refill_request_id",
  testOpts,
  async () => {
    let inboxInsertSql = 0;

    const requestRepo = {
      findById: () =>
        Promise.resolve({
          id: REQUEST_ID,
          recurringPlanId: PLAN_ID,
          prescriptionItemId: ITEM_ID,
          patientId: PATIENT_ID,
          triggeredBy: "patient",
          status: "pending_doctor_approval",
          pharmacyTenantId: PHARMACY,
          resultingOrderId: null,
          doctorDecisionUserId: null,
          doctorDecisionAt: null,
          doctorRejectionReason: null,
          securedArtifactId: null,
          reviewStatus: "pending_review",
          reviewNote: null,
          reviewedByUserId: null,
          reviewedByMembershipId: null,
          reviewedAt: null,
          followUpRequestedAt: null,
          manualReviewRequiredAt: null,
          createdAt: "2026-05-14T00:00:00.000Z",
          updatedAt: "2026-05-14T00:00:00.000Z",
        } as RefillRequest),
      markApproved: () =>
        Promise.resolve({ id: REQUEST_ID, status: "approved" } as RefillRequest),
      markSentToPharmacy: () =>
        Promise.resolve({
          id: REQUEST_ID,
          status: "sent_to_pharmacy",
        } as RefillRequest),
      markRejected: () => Promise.resolve(null),
    };

    const planRepo = {
      findById: () =>
        Promise.resolve({
          id: PLAN_ID,
          prescriptionId: RX_ID,
          prescriptionItemId: ITEM_ID,
          patientId: PATIENT_ID,
          cycleType: "days_supply",
          cycleDays: 30,
          totalAllowedRefills: 5,
          refillsUsed: 0,
          startDate: "2026-05-13",
          endDate: null,
          nextEligibleRefillDate: null,
          status: "active",
          requiresDoctorApprovalEachTime: true,
          securedRefillMode: "off",
          notes: null,
          lastReminderSentAt: null,
          lastReminderDueDate: null,
          createdAt: "2026-05-13T08:00:00.000Z",
          updatedAt: "2026-05-13T08:00:00.000Z",
        } as RecurringPrescriptionPlan),
      bumpRefillsUsed: () =>
        Promise.resolve({ id: PLAN_ID, refillsUsed: 1, status: "active" } as RecurringPrescriptionPlan),
    };

    const rxRepo = {
      findById: () =>
        Promise.resolve({
          ...fakeRx(),
          id: RX_ID,
          professionalTenantId: TENANT,
          recurrenceType: "recurring",
        } as Prescription),
    };

    const fakeRunner = {
      query: (sql: string) => {
        if (sql.includes("INSERT INTO pharmacy_prescription_inbox")) {
          inboxInsertSql++;
          assert(sql.includes("refill_request_id"), "inbox SQL must link refill");
          return Promise.resolve({ rows: [{ id: "inbox-1" }] });
        }
        return Promise.resolve({ rows: [] });
      },
    };

    const service = new RefillApprovalService(
      requestRepo as never,
      planRepo as never,
      rxRepo as never,
      {} as never,
      { findPreferredPharmacyTenantId: () => Promise.resolve(null) } as never,
      {
        appendEvent: () => Promise.resolve(undefined as unknown),
      } as never,
      async <T>(fn: (r: typeof fakeRunner) => Promise<T>) => await fn(fakeRunner),
      {
        hasSourceSecuredArtifact: () => Promise.resolve(false),
        mintOnApprove: () => Promise.resolve(null),
      } as never,
      () => Promise.resolve(),
    );

    await service.approveRequest(DOCTOR, REQUEST_ID, {
      pharmacyTenantId: PHARMACY,
    });

    assertEquals(inboxInsertSql, 1);
  },
);

// ---------------------------------------------------------------------------
// 3. Delivery scan response privacy (post–pharmacy prep handoff)
// ---------------------------------------------------------------------------

function fakeDelivery(): Delivery {
  const future = new Date(Date.now() + 86400000).toISOString();
  return {
    id: "44444444-4444-4444-8444-444444444444",
    orderId: "55555555-5555-4555-8555-555555555555",
    packageId: "66666666-6666-4666-8666-666666666666",
    deliveryProviderId: "11111111-1111-4111-8111-111111111111",
    assignedCourierUserId: null,
    assignedByUserId: null,
    assignedAt: null,
    assignmentConfirmedAt: null,
    serviceLevel: null,
    promisedBy: null,
    slaAcceptedAt: null,
    slaStatus: null,
    status: "picked_up",
    deliveryVerificationTokenHash: "hash",
    tokenExpiresAt: future,
    deliveryQrFileId: null,
    recipientType: "patient",
    recipientName: null,
    recipientVerifiedAt: null,
    pickedUpAt: "2026-05-19T11:00:00.000Z",
    deliveredAt: null,
    failedAt: null,
    failureReason: null,
    metadata: {},
    createdAt: "2026-05-19T10:00:00.000Z",
    updatedAt: "2026-05-19T11:00:00.000Z",
  };
}

function fakePackage(): Package {
  return {
    id: "66666666-6666-4666-8666-666666666666",
    orderId: "55555555-5555-4555-8555-555555555555",
    pharmacyTenantId: PHARMACY,
    packageReference: "PKG-UAT-01",
    status: "picked_up",
    packedByUserId: null,
    sealedAt: "2026-05-19T10:00:00.000Z",
    tamperEvidentSealCode: null,
    temperatureRequirement: "room_temperature",
    metadata: {},
    createdAt: "2026-05-19T10:00:00.000Z",
    updatedAt: "2026-05-19T11:00:00.000Z",
  };
}

Deno.test(
  "UAT: delivery scan success response stays minimal after prep handoff",
  testOpts,
  async () => {
    const delivered = fakeDelivery();
    delivered.status = "delivered";
    delivered.deliveredAt = "2026-05-19T12:00:00.000Z";

    const service = new DeliveryScanService(
      {
        findByTokenHash: () => Promise.resolve(fakeDelivery()),
        findById: () => Promise.resolve(delivered),
        markDelivered: () => Promise.resolve(delivered),
      } as never,
      {
        findById: () => Promise.resolve(fakePackage()),
        transitionStatus: () => Promise.resolve(fakePackage()),
      } as never,
      {
        log: () => Promise.resolve({ id: "scan-1" }),
      } as never,
      {
        appendEvent: () => Promise.resolve({ id: "evt-1" }),
      } as never,
      async <T>(fn: (r: { query: () => Promise<{ rows: Record<string, unknown>[] }> }) => Promise<T>) => {
        return await fn({
          query: () =>
            Promise.resolve({
              rows: [delivered as unknown as Record<string, unknown>],
            }),
        });
      },
      {
        findById: (providerId: string) =>
          Promise.resolve(activeDeliveryProviderProfile(providerId)),
      },
      {
        findByProviderAndUser: (providerId: string, userId: string) =>
          Promise.resolve(activeDeliveryCourier(providerId, userId)),
      },
    );

    const scan = await service.handleScan(
      { providerId: "11111111-1111-4111-8111-111111111111", apiKeyId: "key-1" },
      { token: "mlp-test-token", intent: "deliver", recipientType: "patient" },
    );

    const keys = Object.keys(scan).sort();
    assertEquals(keys, [
      "deliveryStatus",
      "packageReference",
      "recipientName",
      "recipientType",
      "transitionedAt",
    ]);
    const json = JSON.stringify(scan);
    assertEquals(json.includes("medication"), false);
    assertEquals(json.includes("prescription"), false);
    assertEquals(json.includes("orderId"), false);
  },
);

// ---------------------------------------------------------------------------
// 4. Delivery operational DTO privacy
// ---------------------------------------------------------------------------

function fakeDeliveryRow(): DeliveryOperationalDbRow {
  const future = new Date(Date.now() + 7 * 86400000).toISOString();
  return {
    delivery: {
      ...fakeDelivery(),
      status: "assigned",
      assignedCourierUserId: "user-1",
      metadata: { medicationName: "SECRET", prescriptionId: "RX-SECRET" },
    },
    packageReference: "PKG-UAT",
    packageStatus: "sealed",
    pharmacyTenantName: "Pharmacy Test",
    packageMetadata: { medicationCode: "LEAK" },
    assignedCourierDisplayName: null,
  };
}

Deno.test(
  "UAT: delivery operational list excludes medication and prescription fields",
  testOpts,
  async () => {
    const row = fakeDeliveryRow();
    const providerId = "11111111-1111-4111-8111-111111111111";
    const tenantId = "33333333-3333-4333-8333-333333333333";

    const service = new DeliveryOperationalService(
      {} as never,
      {
        listOperationalForProvider: () => Promise.resolve([row]),
      } as never,
      {
        findByTenantId: () =>
          Promise.resolve({
            tenantId,
            deliveryProviderId: providerId,
            status: "active",
          }),
      } as never,
      { requirePolicyAccepted: () => Promise.resolve() } as never,
      {} as never,
      undefined,
      {
        getCachedView: () => Promise.resolve({
          deliveryId: row.delivery.id,
          estimatedDistanceMeters: null,
          estimatedDurationSeconds: null,
          estimatedArrivalAt: null,
          etaConfidence: "unavailable",
          etaStatus: "unavailable",
          routingProvider: "unavailable",
          routePolyline: null,
          computedAt: null,
          etaLabel: null,
          remainingDistanceMeters: null,
          remainingDurationSeconds: null,
          navigation: null,
        }),
      },
      noopRecordAuditEvent,
    );

    const actor = await service.resolveActor(
      "user-1",
      "delivery_courier",
      {
        tenantId,
        membershipId: "77777777-7777-4777-8777-777777777777",
        tenantRole: "delivery_courier",
        userId: "user-1",
        source: "request_headers",
      } as ResolvedActiveContext,
    );

    const result = await service.list(actor, { queue: "all" });
    const json = JSON.stringify(result);
    assertEquals(json.includes("SECRET"), false);
    assertEquals(json.includes("LEAK"), false);
    assertEquals(json.includes("medicationName"), false);
    assertEquals(json.includes("prescriptionId"), false);
    assertEquals(result.items[0].packageReference, "PKG-UAT");
  },
);
