/**
 * Live GPS tracking — unit tests (privacy, RBAC, status gates).
 */

import { assertEquals, assertRejects } from "https://deno.land/std@0.224.0/assert/mod.ts";
import { DeliveryLocationTrackingService } from "../../../backend/modules/prescriptions/services/deliveryLocationTrackingService.ts";
import type { DeliveryOperationalDbRow } from "../../../backend/modules/prescriptions/repositories/deliveryRepository.ts";
import type { Delivery } from "../../../backend/modules/prescriptions/types/delivery.ts";
import type { DeliveryActor } from "../../../backend/modules/prescriptions/types/deliveryActor.ts";
import { PrescriptionServiceError } from "../../../backend/modules/prescriptions/services/errors.ts";
import {
  isDeliveryActiveForLocationTracking,
  validateCoordinates,
} from "../../../backend/modules/prescriptions/services/deliveryLocationTrackingRules.ts";

const PROVIDER_A = "11111111-1111-4111-8111-111111111111";
const TENANT_A = "33333333-3333-4333-8333-333333333333";
const DELIVERY_ID = "44444444-4444-4444-8444-444444444444";
const ORDER_ID = "55555555-5555-4555-8555-555555555555";
const COURIER_USER = "99999999-9999-4999-8999-999999999999";
const PATIENT_USER = "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa";
const OTHER_PATIENT = "bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb";
function fakeDelivery(overrides: Partial<Delivery> = {}): Delivery {
  const future = new Date(Date.now() + 7 * 86400000).toISOString();
  return {
    id: DELIVERY_ID,
    orderId: ORDER_ID,
    packageId: "66666666-6666-4666-8666-666666666666",
    deliveryProviderId: PROVIDER_A,
    assignedCourierUserId: COURIER_USER,
    assignedByUserId: null,
    assignedAt: "2026-05-19T11:00:00.000Z",
    assignmentConfirmedAt: "2026-05-19T11:05:00.000Z",
    serviceLevel: "same_day",
    promisedBy: future,
    slaAcceptedAt: "2026-05-19T11:00:00.000Z",
    slaStatus: "on_track",
    status: "in_transit",
    deliveryVerificationTokenHash: "abc",
    tokenExpiresAt: future,
    deliveryQrFileId: null,
    recipientType: "patient",
    recipientName: null,
    recipientVerifiedAt: null,
    pickedUpAt: "2026-05-19T12:00:00.000Z",
    deliveredAt: null,
    failedAt: null,
    failureReason: null,
    metadata: { medicationName: "SECRET" },
    createdAt: "2026-05-19T10:00:00.000Z",
    updatedAt: "2026-05-19T12:00:00.000Z",
    ...overrides,
  };
}

function fakeRow(overrides: Partial<DeliveryOperationalDbRow> = {}): DeliveryOperationalDbRow {
  return {
    delivery: fakeDelivery(),
    packageReference: "PKG-01",
    packageStatus: "picked_up",
    pharmacyTenantName: "Pharmacy A",
    packageMetadata: {
      deliveryAreaLabel: "City",
      medicationCode: "LEAK",
    },
    assignedCourierDisplayName: "Jean Dupont",
    ...overrides,
  };
}

function courierActor(): DeliveryActor {
  return {
    userId: COURIER_USER,
    role: "delivery_courier",
    deliveryTenantId: TENANT_A,
    deliveryProviderId: PROVIDER_A,
    membershipId: "77777777-7777-4777-8777-777777777777",
  };
}

function dispatcherActor(): DeliveryActor {
  return {
    ...courierActor(),
    role: "delivery_dispatcher",
    userId: "88888888-8888-4888-8888-888888888888",
  };
}

function makeService(state: {
  row?: DeliveryOperationalDbRow | null;
  patientId?: string;
}) {
  const row = state.row === undefined ? fakeRow() : state.row;
  const governance = { requirePolicyAccepted: () => Promise.resolve() };
  const operationalQuery = {
    findOperationalRowById: (id: string) =>
      Promise.resolve(id === DELIVERY_ID ? row : null),
  };
  const locationRepo = {
    insert: () =>
      Promise.resolve({
        latitude: 49.6,
        longitude: 6.1,
        accuracyMeters: 12,
        heading: null,
        speedMps: 3.5,
        recordedAt: "2026-05-19T12:30:00.000Z",
      }),
    findLatestByDeliveryId: () =>
      Promise.resolve({
        latitude: 49.6,
        longitude: 6.1,
        accuracyMeters: 12,
        heading: null,
        speedMps: null,
        recordedAt: "2026-05-19T12:30:00.000Z",
      }),
    listRecentByDeliveryId: () =>
      Promise.resolve([
        {
          latitude: 49.6,
          longitude: 6.1,
          accuracyMeters: 12,
          heading: null,
          speedMps: null,
          recordedAt: "2026-05-19T12:30:00.000Z",
        },
      ]),
  };
  const orderRepo = {
    findById: (orderId: string) =>
      Promise.resolve(
        orderId === ORDER_ID
          ? { id: ORDER_ID, patientId: state.patientId ?? PATIENT_USER }
          : null,
      ),
  };
  const routeEstimates = {
    refreshAfterLocationUpdate: () => Promise.resolve(),
    getPatientEtaSummary: () =>
      Promise.resolve({
        etaConfidence: "unavailable",
        etaStatus: "unavailable",
        estimatedArrivalAt: null,
        etaLabel: "ETA not available yet",
        remainingDurationSeconds: null,
      }),
  };

  return new DeliveryLocationTrackingService(
    operationalQuery as never,
    locationRepo as never,
    governance as never,
    orderRepo as never,
    routeEstimates as never,
  );
}

Deno.test("validateCoordinates rejects invalid lat/lng", () => {
  assertEquals(validateCoordinates(91, 0).ok, false);
  assertEquals(validateCoordinates(0, 181).ok, false);
  assertEquals(validateCoordinates(49.6, 6.1).ok, true);
});

Deno.test("isDeliveryActiveForLocationTracking requires confirmed assignment when assigned", () => {
  assertEquals(
    isDeliveryActiveForLocationTracking(
      fakeDelivery({ status: "assigned", assignmentConfirmedAt: null }),
    ),
    false,
  );
  assertEquals(
    isDeliveryActiveForLocationTracking(
      fakeDelivery({
        status: "assigned",
        assignmentConfirmedAt: "2026-05-19T11:00:00.000Z",
      }),
    ),
    true,
  );
  assertEquals(
    isDeliveryActiveForLocationTracking(fakeDelivery({ status: "delivered" })),
    false,
  );
});

Deno.test("assigned confirmed courier can post location", async () => {
  const svc = makeService({});
  const result = await svc.postCourierLocation(courierActor(), DELIVERY_ID, {
    latitude: 49.6117,
    longitude: 6.1319,
  });
  assertEquals(result.deliveryId, DELIVERY_ID);
  assertEquals(typeof result.latitude, "number");
  const json = JSON.stringify(result);
  assertEquals(json.includes("medication"), false);
  assertEquals(json.includes("prescription"), false);
});

Deno.test("unassigned courier blocked", async () => {
  const svc = makeService({
    row: fakeRow({
      delivery: fakeDelivery({ assignedCourierUserId: "other-courier-id" }),
    }),
  });
  await assertRejects(
    () =>
      svc.postCourierLocation(courierActor(), DELIVERY_ID, {
        latitude: 49.6,
        longitude: 6.1,
      }),
    PrescriptionServiceError,
    "not the assigned courier",
  );
});

Deno.test("wrong provider blocked", async () => {
  const svc = makeService({});
  const wrongProvider = {
    ...courierActor(),
    deliveryProviderId: "22222222-2222-4222-8222-222222222222",
  };
  await assertRejects(
    () =>
      svc.postCourierLocation(wrongProvider, DELIVERY_ID, {
        latitude: 49.6,
        longitude: 6.1,
      }),
    PrescriptionServiceError,
    "another provider",
  );
});

Deno.test("delivered delivery rejects new location", async () => {
  const svc = makeService({
    row: fakeRow({ delivery: fakeDelivery({ status: "delivered" }) }),
  });
  await assertRejects(
    () =>
      svc.postCourierLocation(courierActor(), DELIVERY_ID, {
        latitude: 49.6,
        longitude: 6.1,
      }),
    PrescriptionServiceError,
    "not allowed",
  );
});

Deno.test("invalid coordinates rejected", async () => {
  const svc = makeService({});
  await assertRejects(
    () =>
      svc.postCourierLocation(courierActor(), DELIVERY_ID, {
        latitude: 999,
        longitude: 6.1,
      }),
    PrescriptionServiceError,
    "latitude",
  );
});

Deno.test("patient can read own tracking", async () => {
  const svc = makeService({ patientId: PATIENT_USER });
  const view = await svc.getPatientTracking(PATIENT_USER, DELIVERY_ID);
  assertEquals(view.deliveryId, DELIVERY_ID);
  assertEquals(view.courierLabel, "Jean");
  assertEquals(view.lastLocation?.latitude, 49.6);
  const json = JSON.stringify(view);
  assertEquals(json.includes("medication"), false);
  assertEquals(json.includes("prescription"), false);
  assertEquals(json.includes("Dupont"), false);
});

Deno.test("other patient blocked", async () => {
  const svc = makeService({ patientId: PATIENT_USER });
  await assertRejects(
    () => svc.getPatientTracking(OTHER_PATIENT, DELIVERY_ID),
    PrescriptionServiceError,
    "not found",
  );
});

Deno.test("dispatcher can read latest location", async () => {
  const svc = makeService({});
  const latest = await svc.getLatestForProvider(dispatcherActor(), DELIVERY_ID);
  assertEquals(latest.trackingActive, true);
  assertEquals(latest.location?.latitude, 49.6);
});

Deno.test("courier cannot read location history", async () => {
  const svc = makeService({});
  await assertRejects(
    () => svc.getHistoryForProvider(courierActor(), DELIVERY_ID, 10),
    PrescriptionServiceError,
    "cannot read location history",
  );
});
