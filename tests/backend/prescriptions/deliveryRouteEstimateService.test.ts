/**
 * Route / ETA service — mock provider, privacy, patient access.
 */

import { assertEquals, assertRejects } from "https://deno.land/std@0.224.0/assert/mod.ts";
import { DeliveryRouteEstimateService } from "../../../backend/modules/prescriptions/services/deliveryRouteEstimateService.ts";
import type { DeliveryOperationalDbRow } from "../../../backend/modules/prescriptions/repositories/deliveryRepository.ts";
import type { DeliveryRouteEstimateRow } from "../../../backend/modules/prescriptions/repositories/deliveryRouteEstimateRepository.ts";
import type { Delivery } from "../../../backend/modules/prescriptions/types/delivery.ts";
import { PrescriptionServiceError } from "../../../backend/modules/prescriptions/services/errors.ts";
import { MockDeliveryRoutingProvider } from "../../../backend/modules/prescriptions/services/routing/mockDeliveryRoutingProvider.ts";

const DELIVERY_ID = "44444444-4444-4444-8444-444444444444";
const ORDER_ID = "55555555-5555-4555-8555-555555555555";
const PROVIDER_A = "11111111-1111-4111-8111-111111111111";
const TENANT_A = "33333333-3333-4333-8333-333333333333";
const PATIENT = "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa";
const OTHER = "bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb";
function fakeDelivery(overrides: Partial<Delivery> = {}): Delivery {
  const future = new Date(Date.now() + 86400000).toISOString();
  return {
    id: DELIVERY_ID,
    orderId: ORDER_ID,
    packageId: "66666666-6666-4666-8666-666666666666",
    deliveryProviderId: PROVIDER_A,
    assignedCourierUserId: "99999999-9999-4999-8999-999999999999",
    assignedByUserId: null,
    assignedAt: "2026-05-19T11:00:00.000Z",
    assignmentConfirmedAt: "2026-05-19T11:05:00.000Z",
    serviceLevel: "standard_24h",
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

function fakeRow(): DeliveryOperationalDbRow {
  return {
    delivery: fakeDelivery(),
    packageReference: "PKG-01",
    packageStatus: "picked_up",
    pharmacyTenantName: "Pharmacy",
    packageMetadata: {
      pickupLatitude: 49.61,
      pickupLongitude: 6.13,
      deliveryLatitude: 49.82,
      deliveryLongitude: 6.13,
      medicationCode: "LEAK",
    },
    assignedCourierDisplayName: "Jean",
  };
}

function makeService(opts?: { routingFails?: boolean }) {
  const row = fakeRow();
  let stored: DeliveryRouteEstimateRow | null = null;

  const estimateRepo = {
    findByDeliveryId: () => Promise.resolve(stored),
    upsert: (input: {
      deliveryId: string;
      estimatedDistanceMeters: number;
      estimatedDurationSeconds: number;
      estimatedArrivalAt: string;
      etaConfidence: string;
      etaStatus: string;
      routingProvider: string;
      routePolyline: string | null;
      origin: { latitude: number; longitude: number };
      destination: { latitude: number; longitude: number };
    }) => {
      const now = new Date().toISOString();
      stored = {
        deliveryId: input.deliveryId,
        originLatitude: input.origin.latitude,
        originLongitude: input.origin.longitude,
        destinationLatitude: input.destination.latitude,
        destinationLongitude: input.destination.longitude,
        estimatedDistanceMeters: input.estimatedDistanceMeters,
        estimatedDurationSeconds: input.estimatedDurationSeconds,
        estimatedArrivalAt: input.estimatedArrivalAt,
        etaConfidence: input.etaConfidence as "estimated",
        etaStatus: input.etaStatus as "on_track",
        routingProvider: input.routingProvider,
        routePolyline: input.routePolyline,
        computedAt: now,
        updatedAt: now,
      };
      return Promise.resolve(stored);
    },
    upsertUnavailable: (deliveryId: string) => {
      const now = new Date().toISOString();
      stored = {
        deliveryId,
        originLatitude: 0,
        originLongitude: 0,
        destinationLatitude: 0,
        destinationLongitude: 0,
        estimatedDistanceMeters: 0,
        estimatedDurationSeconds: 0,
        estimatedArrivalAt: now,
        etaConfidence: "unavailable",
        etaStatus: "unavailable",
        routingProvider: "mock",
        routePolyline: null,
        computedAt: now,
        updatedAt: now,
      };
      return Promise.resolve(stored);
    },
  };

  const routing = opts?.routingFails
    ? {
      name: "mock" as const,
      getRoute: () => Promise.reject(new Error("routing down")),
    }
    : new MockDeliveryRoutingProvider();

  const orderRepo = {
    findById: (orderId: string) =>
      Promise.resolve(
        orderId === ORDER_ID
          ? { id: ORDER_ID, patientId: PATIENT }
          : null,
      ),
  };

  const svc = new DeliveryRouteEstimateService(
    {
      findOperationalRowById: (id: string) =>
        Promise.resolve(id === DELIVERY_ID ? row : null),
    } as never,
    estimateRepo as never,
    { findLatestByDeliveryId: () => Promise.resolve(null) } as never,
    { requirePolicyAccepted: () => Promise.resolve() } as never,
    routing as never,
    orderRepo as never,
  );

  return svc;
}

const dispatcherActor = {
  userId: "u1",
  role: "delivery_dispatcher",
  deliveryTenantId: TENANT_A,
  deliveryProviderId: PROVIDER_A,
  membershipId: "m1",
};

Deno.test("mock provider returns ETA estimate", async () => {
  const svc = makeService();
  const view = await svc.getRouteEstimateForProvider(
    dispatcherActor,
    DELIVERY_ID,
    { forceRefresh: true },
  );
  assertEquals(view.etaConfidence, "estimated");
  assertEquals(view.estimatedDistanceMeters != null, true);
  const json = JSON.stringify(view);
  assertEquals(json.includes("medication"), false);
  assertEquals(json.includes("prescription"), false);
});

Deno.test("routing failure returns unavailable", async () => {
  const svc = makeService({ routingFails: true });
  const view = await svc.getRouteEstimateForProvider(
    dispatcherActor,
    DELIVERY_ID,
    { forceRefresh: true },
  );
  assertEquals(view.etaConfidence, "unavailable");
});

Deno.test("patient can read own ETA", async () => {
  const svc = makeService();
  await svc.getRouteEstimateForProvider(dispatcherActor, DELIVERY_ID, {
    forceRefresh: true,
  });
  const eta = await svc.getPatientEtaSummary(PATIENT, DELIVERY_ID);
  assertEquals(eta.etaConfidence, "estimated");
  assertEquals(eta.etaLabel?.includes("approximately"), true);
});

Deno.test("other patient blocked", async () => {
  const svc = makeService();
  await assertRejects(
    () => svc.getPatientEtaSummary(OTHER, DELIVERY_ID),
    PrescriptionServiceError,
    "not found",
  );
});
