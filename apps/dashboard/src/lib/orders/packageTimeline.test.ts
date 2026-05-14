/* @vitest-environment node */
import { describe, expect, it } from "vitest";

import { buildPackageTimeline } from "./packageTimeline";
import type {
  ApiDelivery,
  ApiPackage,
  ApiPharmacyPackageView,
} from "@/services/ordersApi";

function pkg(overrides: Partial<ApiPackage> = {}): ApiPackage {
  return {
    id: "pkg-1",
    orderId: "ord-1",
    pharmacyTenantId: "ph-1",
    packageReference: "PKG-ABC-001",
    status: "created",
    packedByUserId: null,
    sealedAt: null,
    tamperEvidentSealCode: null,
    temperatureRequirement: "ambient",
    metadata: {},
    createdAt: "2026-05-13T10:00:00Z",
    updatedAt: "2026-05-13T10:00:00Z",
    ...overrides,
  };
}

function delivery(overrides: Partial<ApiDelivery> = {}): ApiDelivery {
  return {
    id: "del-1",
    orderId: "ord-1",
    packageId: "pkg-1",
    deliveryProviderId: "carrier-1",
    status: "assigned",
    deliveryVerificationTokenHash: "abc",
    tokenExpiresAt: "2026-06-13T10:00:00Z",
    deliveryQrFileId: null,
    recipientType: "patient",
    recipientName: null,
    recipientVerifiedAt: null,
    pickedUpAt: null,
    deliveredAt: null,
    failedAt: null,
    failureReason: null,
    metadata: {},
    createdAt: "2026-05-13T10:00:00Z",
    updatedAt: "2026-05-13T10:00:00Z",
    ...overrides,
  };
}

function view(overrides: Partial<ApiPharmacyPackageView> = {}): ApiPharmacyPackageView {
  return {
    package: pkg(),
    delivery: null,
    ...overrides,
  };
}

describe("buildPackageTimeline", () => {
  it("package created, no delivery yet → first pending becomes current", () => {
    const steps = buildPackageTimeline(view());
    expect(steps[0]).toMatchObject({ id: "package_created", state: "done" });
    expect(steps[1]).toMatchObject({ id: "package_sealed", state: "current" });
  });

  it("package sealed + delivery assigned → both package stages done", () => {
    const steps = buildPackageTimeline(
      view({
        package: pkg({ status: "sealed", sealedAt: "2026-05-13T11:00:00Z" }),
        delivery: delivery({ status: "assigned" }),
      }),
    );
    const byId = Object.fromEntries(steps.map((s) => [s.id, s]));
    expect(byId.package_created.state).toBe("done");
    expect(byId.package_sealed.state).toBe("done");
    expect(byId.delivery_assigned.state).toBe("done");
    expect(byId.delivery_picked_up.state).toBe("current");
  });

  it("delivered → every stage done", () => {
    const steps = buildPackageTimeline(
      view({
        package: pkg({ status: "delivered", sealedAt: "x" }),
        delivery: delivery({
          status: "delivered",
          pickedUpAt: "2026-05-13T12:00:00Z",
          deliveredAt: "2026-05-13T13:00:00Z",
        }),
      }),
    );
    expect(steps.every((s) => s.state === "done")).toBe(true);
  });

  it("failed delivery → package stages preserved, failure marker appended", () => {
    const steps = buildPackageTimeline(
      view({
        package: pkg({ status: "sealed", sealedAt: "x" }),
        delivery: delivery({
          status: "failed",
          failedAt: "2026-05-13T14:00:00Z",
          failureReason: "recipient_absent",
        }),
      }),
    );
    const last = steps[steps.length - 1];
    expect(last.id).toBe("delivery_failed");
    expect(last.state).toBe("failed");
    expect(last.description).toBe("recipient_absent");
  });

  it("returned package → single failed step", () => {
    const steps = buildPackageTimeline(
      view({ package: pkg({ status: "returned" }) }),
    );
    expect(steps.length).toBe(1);
    expect(steps[0].id).toBe("package_returned");
    expect(steps[0].state).toBe("failed");
  });

  it("delivery is null → shows carrier-not-yet-assigned placeholder", () => {
    const steps = buildPackageTimeline(view());
    expect(steps.some((s) => s.id === "delivery_pending")).toBe(true);
  });
});
