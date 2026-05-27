/**
 * Delivery chain-of-custody — policy, courier assignment, scan gates, handover.
 */

import { assertEquals, assertRejects } from "https://deno.land/std@0.224.0/assert/mod.ts";
import { buildHandoverStatus } from "../../../backend/modules/prescriptions/services/deliveryHandoverService.ts";
import type { Delivery } from "../../../backend/modules/prescriptions/types/delivery.ts";
import { PrescriptionServiceError } from "../../../backend/modules/prescriptions/services/errors.ts";
function baseDelivery(overrides: Partial<Delivery> = {}): Delivery {
  const future = new Date(Date.now() + 86400000).toISOString();
  return {
    id: "d1",
    orderId: "o1",
    packageId: "p1",
    deliveryProviderId: "prov1",
    assignedCourierUserId: "courier1",
    assignedByUserId: "admin1",
    assignedAt: new Date().toISOString(),
    assignmentConfirmedAt: null,
    serviceLevel: "standard_24h",
    promisedBy: future,
    slaAcceptedAt: new Date().toISOString(),
    slaStatus: "on_track",
    status: "assigned",
    deliveryVerificationTokenHash: "hash",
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
    createdAt: new Date().toISOString(),
    updatedAt: new Date().toISOString(),
    ...overrides,
  };
}

Deno.test("buildHandoverStatus warns when courier not confirmed", () => {
  const status = buildHandoverStatus(
    baseDelivery({ assignmentConfirmedAt: null }),
    "Jean Courier",
  );
  assertEquals(status.canHandOverToCourier, false);
  assertEquals(
    status.warningMessage,
    "Courier not authenticated/confirmed. Do not hand over package.",
  );
});

Deno.test("buildHandoverStatus allows handover when confirmed", () => {
  const status = buildHandoverStatus(
    baseDelivery({ assignmentConfirmedAt: new Date().toISOString() }),
    "Jean Courier",
  );
  assertEquals(status.canHandOverToCourier, true);
  assertEquals(status.warningMessage, null);
});

Deno.test("assertNoClinicalLeak rejects medication in operational payload", async () => {
  const { assertNoClinicalLeak } = await import(
    "../../../backend/modules/prescriptions/services/deliveryLogisticsMapper.ts"
  );
  try {
    assertNoClinicalLeak({
      logistics: { pharmacyPickupLabel: "Rx" },
      medicationName: "secret",
    } as Record<string, unknown>);
    throw new Error("expected leak error");
  } catch (e) {
    assertEquals(e instanceof Error, true);
    assertEquals(String(e).includes("delivery_operational_leak"), true);
  }
});

Deno.test("policy not accepted error code is stable", () => {
  const err = PrescriptionServiceError.forbidden(
    "delivery_policy_not_accepted",
    "policy required",
  );
  assertEquals(err.code, "delivery_policy_not_accepted");
});
