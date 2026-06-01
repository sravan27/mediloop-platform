/**
 * Delivery operational workspace — unit tests (privacy, RBAC, transitions).
 */

import { assertEquals, assertRejects } from "https://deno.land/std@0.224.0/assert/mod.ts";
import { DeliveryOperationalService } from "../../../backend/modules/prescriptions/services/deliveryOperationalService.ts";
import type { DeliveryOperationalDbRow } from "../../../backend/modules/prescriptions/repositories/deliveryRepository.ts";
import type { Delivery } from "../../../backend/modules/prescriptions/types/delivery.ts";
import type { ResolvedActiveContext } from "../../../backend/modules/auth/types/activeContext.ts";
import { PrescriptionServiceError } from "../../../backend/modules/prescriptions/services/errors.ts";
import { noopRecordAuditEvent } from "../../utils/prescriptionTestHelpers.ts";

const PROVIDER_A = "11111111-1111-4111-8111-111111111111";
const PROVIDER_B = "22222222-2222-4222-8222-222222222222";
const TENANT_A = "33333333-3333-4333-8333-333333333333";
const DELIVERY_ID = "44444444-4444-4444-8444-444444444444";
const COURIER_USER = "99999999-9999-4999-8999-999999999999";

function fakeDelivery(overrides: Partial<Delivery> = {}): Delivery {
  const future = new Date(Date.now() + 7 * 86400000).toISOString();
  return {
    id: DELIVERY_ID,
    orderId: "55555555-5555-4555-8555-555555555555",
    packageId: "66666666-6666-4666-8666-666666666666",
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
    deliveryVerificationTokenHash: "abc",
    tokenExpiresAt: future,
    deliveryQrFileId: null,
    recipientType: "patient",
    recipientName: null,
    recipientVerifiedAt: null,
    pickedUpAt: null,
    deliveredAt: null,
    failedAt: null,
    failureReason: null,
    metadata: {
      medicationName: "SECRET_MED",
      prescriptionId: "SECRET_RX",
    },
    createdAt: "2026-05-19T10:00:00.000Z",
    updatedAt: "2026-05-19T10:00:00.000Z",
    ...overrides,
  };
}

function fakeRow(overrides: Partial<DeliveryOperationalDbRow> = {}): DeliveryOperationalDbRow {
  return {
    delivery: fakeDelivery(),
    packageReference: "PKG-TEST-01",
    packageStatus: "sealed",
    pharmacyTenantName: "Pharmacy Luxembourg",
    packageMetadata: {
      deliveryAreaLabel: "Luxembourg City",
      deliveryAddressLine: "12 Rue Example",
      medicationCode: "LEAK_SHOULD_NOT_APPEAR",
    },
    assignedCourierDisplayName: null,
    ...overrides,
  };
}

function activeContext(role: string): ResolvedActiveContext {
  return {
    tenantId: TENANT_A,
    membershipId: "77777777-7777-4777-8777-777777777777",
    tenantRole: role,
    source: "request_headers",
  };
}

function makeService(state: {
  rows?: DeliveryOperationalDbRow[];
  rowById?: DeliveryOperationalDbRow | null;
  linkStatus?: "active" | "pending" | "suspended";
  assignResult?: Delivery | null;
  inTransitResult?: Delivery | null;
  failedResult?: Delivery | null;
}) {
  const row = state.rowById ?? fakeRow();
  let currentRow = row;

  const governance = {
    requirePolicyAccepted: () => Promise.resolve(),
  };

  const courierRepo = {
    findByProviderAndUser: () =>
      Promise.resolve({
        id: "c1",
        deliveryProviderId: PROVIDER_A,
        userId: COURIER_USER,
        membershipId: null,
        displayName: "Test Courier",
        phone: null,
        status: "active" as const,
        handlingAckAt: null,
        createdAt: "",
        updatedAt: "",
      }),
  };

  const deliveryRepo = {
    assignToCourier: () => {
      const assigned = state.assignResult !== undefined
        ? state.assignResult
        : fakeDelivery({
          status: "assigned",
          deliveryProviderId: PROVIDER_A,
          assignedCourierUserId: COURIER_USER,
        });
      if (assigned) {
        currentRow = fakeRow({
          delivery: assigned,
          packageReference: row.packageReference,
          packageStatus: row.packageStatus,
          pharmacyTenantName: row.pharmacyTenantName,
          packageMetadata: row.packageMetadata,
        });
      }
      return Promise.resolve(assigned);
    },
    markInTransit: () => {
      if (state.inTransitResult === null) {
        return Promise.resolve(null);
      }
      const updated = state.inTransitResult ??
        fakeDelivery({
          status: "in_transit",
          deliveryProviderId: PROVIDER_A,
          pickedUpAt: "2026-05-19T11:00:00.000Z",
        });
      if (updated) {
        currentRow = fakeRow({ delivery: updated });
      }
      return Promise.resolve(updated);
    },
    markFailed: () =>
      Promise.resolve(
        state.failedResult ??
          fakeDelivery({ status: "failed", deliveryProviderId: PROVIDER_A }),
      ),
  };

  const operationalQuery = {
    findOperationalRowById: (id: string) =>
      Promise.resolve(id === DELIVERY_ID ? currentRow : null),
    listOperationalForProvider: () =>
      Promise.resolve(state.rows ?? [row]),
  };

  const providerTenantRepo = {
    findByTenantId: () =>
      Promise.resolve({
        tenantId: TENANT_A,
        deliveryProviderId: PROVIDER_A,
        status: state.linkStatus ?? "active",
      }),
  };

  return new DeliveryOperationalService(
    deliveryRepo as never,
    operationalQuery as never,
    providerTenantRepo as never,
    governance as never,
    courierRepo as never,
    undefined,
    { getCachedView: () => Promise.resolve({
      deliveryId: DELIVERY_ID,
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
    }) },
    noopRecordAuditEvent,
  );
}

Deno.test("delivery list returns logistics only — no medication/prescription keys", async () => {
  const service = makeService({});
  const actor = await service.resolveActor(
    "user-1",
    "delivery_courier",
    activeContext("delivery_courier"),
  );
  const result = await service.list(actor, { queue: "all" });
  assertEquals(result.items.length, 1);
  const json = JSON.stringify(result);
  assertEquals(json.includes("SECRET_MED"), false);
  assertEquals(json.includes("SECRET_RX"), false);
  assertEquals(json.includes("LEAK_SHOULD_NOT_APPEAR"), false);
  assertEquals(json.includes("medicationName"), false);
  assertEquals(json.includes("prescriptionId"), false);
  assertEquals(result.items[0].logistics.pharmacyPickupLabel, "Pharmacy Luxembourg");
  assertEquals(result.items[0].logistics.deliveryAreaLabel, "Luxembourg City");
});

Deno.test("wrong delivery provider cannot access assigned delivery", async () => {
  const service = makeService({
    rowById: fakeRow({
      delivery: fakeDelivery({
        deliveryProviderId: PROVIDER_B,
        status: "assigned",
      }),
    }),
  });
  const actor = await service.resolveActor(
    "user-1",
    "delivery_courier",
    activeContext("delivery_courier"),
  );
  await assertRejects(
    () => service.getById(actor, DELIVERY_ID),
    PrescriptionServiceError,
    "access",
  );
});

Deno.test("assign transitions pending_assignment to assigned", async () => {
  const service = makeService({});
  const actor = await service.resolveActor(
    "user-1",
    "delivery_dispatcher",
    activeContext("delivery_dispatcher"),
  );
  const detail = await service.assign(actor, DELIVERY_ID, {
    courierUserId: COURIER_USER,
    serviceLevel: "standard_24h",
  });
  assertEquals(detail.deliveryStatus, "assigned");
  assertEquals(detail.assignment.courierUserId, COURIER_USER);
});

Deno.test("mark in transit requires picked_up state", async () => {
  const service = makeService({
    inTransitResult: null,
    rowById: fakeRow({
      delivery: fakeDelivery({
        status: "assigned",
        deliveryProviderId: PROVIDER_A,
      }),
    }),
  });
  const actor = await service.resolveActor(
    "user-1",
    "delivery_courier",
    activeContext("delivery_courier"),
  );
  await assertRejects(
    () => service.markInTransit(actor, DELIVERY_ID),
    PrescriptionServiceError,
    "picked up",
  );
});

Deno.test("courier cannot mark failed", async () => {
  const service = makeService({
    rowById: fakeRow({
      delivery: fakeDelivery({
        status: "picked_up",
        deliveryProviderId: PROVIDER_A,
        pickedUpAt: "2026-05-19T11:00:00.000Z",
      }),
    }),
  });
  const actor = await service.resolveActor(
    "user-1",
    "delivery_courier",
    activeContext("delivery_courier"),
  );
  await assertRejects(
    () =>
      service.markFailed(actor, DELIVERY_ID, { failureReason: "patient_absent" }),
    PrescriptionServiceError,
    "dispatcher",
  );
});

Deno.test("manual pickup returns scan_required", () => {
  const service = makeService({});
  try {
    service.rejectScanBypass("pickup");
    throw new Error("expected scan_required");
  } catch (e) {
    assertEquals(e instanceof PrescriptionServiceError, true);
    assertEquals((e as PrescriptionServiceError).code, "scan_required");
  }
});
