/**
 * Unit tests — NearbyPharmacyStockFinderService (PR2).
 */

import {
  assertEquals,
  assertRejects,
  assertStrictEquals,
} from "https://deno.land/std@0.224.0/assert/mod.ts";
import { NearbyPharmacyStockFinderService } from "../../../backend/modules/prescriptions/services/nearbyPharmacyStockFinderService.ts";
import { PrescriptionServiceError } from "../../../backend/modules/prescriptions/services/errors.ts";
import type { PrescriptionActor } from "../../../backend/modules/prescriptions/services/prescriptionService.ts";
import type { PharmacyOrder } from "../../../backend/modules/prescriptions/types/index.ts";
import type { PharmacyShortageNotification } from "../../../backend/modules/prescriptions/types/pharmacyShortageNotification.ts";
import type { QueryRunner } from "../../../backend/shared/services/transaction.ts";

const testOpts = { sanitizeResources: false, sanitizeOps: false } as const;

const NOTIF_ID = "44444444-4444-4444-8444-444444444444";
const PATIENT_ID = "22222222-2222-4222-8222-222222222222";
const OTHER_PATIENT = "33333333-3333-4333-8333-333333333333";
const PHARMACY_TENANT = "66666666-6666-4666-8666-666666666666";
const CANDIDATE_A = "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa";
const CANDIDATE_B = "bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb";
const RX_ID = "11111111-1111-4111-8111-111111111111";
const ORDER_ID = "55555555-5555-4555-8555-555555555555";
const ITEM_ID = "deadbeef-dead-4dea-8dea-deaddeaddead";

const PATIENT: PrescriptionActor = {
  userId: PATIENT_ID,
  role: "patient",
  tenantId: "",
  membershipId: "",
};

function acknowledgedNotification(
  overrides: Partial<PharmacyShortageNotification> = {},
): PharmacyShortageNotification {
  return {
    id: NOTIF_ID,
    pharmacyTenantId: PHARMACY_TENANT,
    prescriptionId: RX_ID,
    pharmacyOrderId: ORDER_ID,
    pharmacyOrderItemId: null,
    prescriptionItemId: ITEM_ID,
    patientUserId: PATIENT_ID,
    status: "acknowledged",
    reason: "out_of_stock",
    pharmacistMessage: null,
    expectedRestockDate: null,
    patientChoiceRequested: true,
    patientChoice: "request_other_pharmacy",
    sentAt: new Date().toISOString(),
    acknowledgedAt: new Date().toISOString(),
    createdByUserId: "pharmacist",
    createdAt: new Date().toISOString(),
    updatedAt: new Date().toISOString(),
    ...overrides,
  };
}

function buildService(overrides: Record<string, unknown> = {}) {
  const outboxEvents: unknown[] = [];
  const audits: unknown[] = [];

  const aggregates = overrides.aggregates ?? [
    {
      pharmacyTenantId: CANDIDATE_A,
      pharmacyName: "Pharmacy Alpha",
      addressSummary: "1 Main St",
      visitLat: 49.61,
      visitLng: 6.13,
      availableItemCount: 1,
      totalItemCount: 1,
    },
    {
      pharmacyTenantId: CANDIDATE_B,
      pharmacyName: "Pharmacy Beta",
      addressSummary: "2 Side St",
      visitLat: 49.62,
      visitLng: 6.14,
      availableItemCount: 0,
      totalItemCount: 1,
    },
  ];

  const service = new NearbyPharmacyStockFinderService(
    {
      findById: (id: string) =>
        Promise.resolve(
          id === NOTIF_ID
            ? (overrides.notification ?? acknowledgedNotification())
            : null,
        ),
    } as never,
    {
      listRemainingItemsForLookup: () =>
        Promise.resolve([
          {
            prescriptionItemId: ITEM_ID,
            medicationCode: "3400930000000",
            medicationCodeSystem: "cip13",
            medicationName: "Paracetamol",
          },
        ]),
      aggregateStockAcrossPharmacies: () => Promise.resolve(aggregates),
      findPharmacyAnchor: () => Promise.resolve({ lat: 49.6, lng: 6.12 }),
    } as never,
    {
      findById: (id: string) =>
        Promise.resolve(
          id === ORDER_ID
            ? ({
              id: ORDER_ID,
              patientId: PATIENT_ID,
              pharmacyTenantId: PHARMACY_TENANT,
              prescriptionId: RX_ID,
            } as PharmacyOrder)
            : null,
        ),
    } as never,
    {
      insertSuggested: () =>
        Promise.resolve({
          id: "cand-1",
          shortageNotificationId: NOTIF_ID,
          patientUserId: PATIENT_ID,
          candidatePharmacyTenantId: CANDIDATE_A,
          matchType: "all_items_available",
          status: "suggested",
          distanceKm: 1.2,
          createdAt: new Date().toISOString(),
          selectedAt: null,
        }),
      findSelectedByNotification: () => Promise.resolve(null),
      selectCandidate: () =>
        Promise.resolve({
          id: "cand-2",
          shortageNotificationId: NOTIF_ID,
          patientUserId: PATIENT_ID,
          candidatePharmacyTenantId: CANDIDATE_A,
          matchType: "all_items_available",
          status: "selected_by_patient",
          distanceKm: 1.2,
          createdAt: new Date().toISOString(),
          selectedAt: new Date().toISOString(),
        }),
    } as never,
    {
      appendEvent: (event: unknown) => {
        outboxEvents.push(event);
        return Promise.resolve();
      },
    } as never,
    (audit) => {
      audits.push(audit);
      return Promise.resolve();
    },
    async <T>(fn: (runner: QueryRunner) => Promise<T>) => fn({} as QueryRunner),
  );

  return { service, outboxEvents, audits };
}

Deno.test("nearby lookup — no consent blocked", testOpts, async () => {
  const { service } = buildService({
    notification: acknowledgedNotification({
      patientChoice: "wait_for_restock",
    }),
  });

  try {
    await service.findNearbyPharmaciesForRemainingItems(PATIENT, NOTIF_ID);
    throw new Error("expected consent_required");
  } catch (err) {
    assertStrictEquals(err instanceof PrescriptionServiceError, true);
    assertStrictEquals(
      (err as PrescriptionServiceError).code,
      "consent_required",
    );
  }
});

Deno.test("nearby lookup — patient can lookup own notification", testOpts, async () => {
  const { service, outboxEvents } = buildService();

  const result = await service.findNearbyPharmaciesForRemainingItems(
    PATIENT,
    NOTIF_ID,
  );

  assertStrictEquals(result.notificationId, NOTIF_ID);
  assertEquals(result.allItemsAvailable.length, 1);
  assertStrictEquals(
    result.allItemsAvailable[0].pharmacyTenantId,
    CANDIDATE_A,
  );
  assertEquals(
    (outboxEvents[0] as { eventType: string }).eventType,
    "pharmacy.nearby_stock_lookup_performed",
  );
});

Deno.test("nearby lookup — other patient blocked", testOpts, async () => {
  const { service } = buildService();

  await assertRejects(
    () =>
      service.findNearbyPharmaciesForRemainingItems(
        { ...PATIENT, userId: OTHER_PATIENT },
        NOTIF_ID,
      ),
    PrescriptionServiceError,
    "does not exist",
  );
});

Deno.test("nearby lookup — original pharmacy excluded from candidates", testOpts, async () => {
  const { service } = buildService({
    aggregates: [
      {
        pharmacyTenantId: PHARMACY_TENANT,
        pharmacyName: "Original",
        addressSummary: null,
        visitLat: 49.6005,
        visitLng: 6.1205,
        availableItemCount: 1,
        totalItemCount: 1,
      },
      {
        pharmacyTenantId: CANDIDATE_A,
        pharmacyName: "Other",
        addressSummary: null,
        visitLat: 49.61,
        visitLng: 6.13,
        availableItemCount: 1,
        totalItemCount: 1,
      },
    ],
  });

  const result = await service.findNearbyPharmaciesForRemainingItems(
    PATIENT,
    NOTIF_ID,
  );

  assertEquals(
    result.allItemsAvailable.some((c) =>
      c.pharmacyTenantId === PHARMACY_TENANT
    ),
    false,
  );
});

Deno.test("nearby lookup — all-items pharmacy ranked before partial", testOpts, async () => {
  const { service } = buildService({
    aggregates: [
      {
        pharmacyTenantId: CANDIDATE_B,
        pharmacyName: "Partial only",
        addressSummary: null,
        visitLat: 49.6001,
        visitLng: 6.1201,
        availableItemCount: 0,
        totalItemCount: 1,
      },
      {
        pharmacyTenantId: CANDIDATE_A,
        pharmacyName: "Full stock",
        addressSummary: null,
        visitLat: 49.65,
        visitLng: 6.18,
        availableItemCount: 1,
        totalItemCount: 1,
      },
    ],
  });

  const result = await service.findNearbyPharmaciesForRemainingItems(
    PATIENT,
    NOTIF_ID,
    { includePartial: true },
  );

  assertStrictEquals(result.allItemsAvailable[0].pharmacyTenantId, CANDIDATE_A);
  assertEquals(result.partialItemsAvailable.length, 0);
});

Deno.test("nearby lookup — out-of-radius pharmacy excluded", testOpts, async () => {
  const { service } = buildService({
    aggregates: [
      {
        pharmacyTenantId: CANDIDATE_A,
        pharmacyName: "Far away",
        addressSummary: null,
        visitLat: 50.5,
        visitLng: 7.5,
        availableItemCount: 1,
        totalItemCount: 1,
      },
    ],
  });

  const result = await service.findNearbyPharmaciesForRemainingItems(
    PATIENT,
    NOTIF_ID,
    { radiusKm: 10 },
  );

  assertEquals(result.allItemsAvailable.length, 0);
  assertEquals(result.partialItemsAvailable.length, 0);
});

Deno.test("nearby lookup — private stock quantities not returned", testOpts, async () => {
  const { service } = buildService();

  const result = await service.findNearbyPharmaciesForRemainingItems(
    PATIENT,
    NOTIF_ID,
  );

  const candidate = result.allItemsAvailable[0];
  assertEquals("quantityAvailable" in (candidate as object), false);
  assertEquals("batchNumber" in (candidate as object), false);
  assertEquals("supplierReference" in (candidate as object), false);
  assertStrictEquals(typeof candidate.availableItemCount, "number");
});

Deno.test("select candidate — stores intent only", testOpts, async () => {
  const { service } = buildService();

  const result = await service.selectTransferCandidate(
    PATIENT,
    NOTIF_ID,
    CANDIDATE_A,
  );

  assertStrictEquals(result.candidatePharmacyTenantId, CANDIDATE_A);
});
