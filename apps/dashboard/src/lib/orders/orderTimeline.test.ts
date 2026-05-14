/* @vitest-environment node */
import { describe, expect, it } from "vitest";

import { buildOrderTimeline } from "./orderTimeline";
import type { ApiOrderStatus } from "@/services/ordersApi";

function fakeOrder(overrides: Partial<ApiOrderStatus> = {}): ApiOrderStatus {
  return {
    id: "ord-1",
    pharmacyTenantId: "ph-1",
    patientId: "pat-1",
    status: "draft",
    partialOrderReason: null,
    createdAt: "2026-05-13T10:00:00Z",
    updatedAt: "2026-05-13T10:00:00Z",
    assembledAt: null,
    lockedForPaymentAt: null,
    paidAt: null,
    cancelledAt: null,
    cancellationReason: null,
    ...overrides,
  };
}

describe("buildOrderTimeline", () => {
  it("draft → first stage done, awaiting_payment is current, rest pending", () => {
    const steps = buildOrderTimeline(fakeOrder());
    const states = steps.map((s) => `${s.id}:${s.state}`);
    expect(states[0]).toBe("created:done");
    expect(states[1]).toBe("awaiting_payment:current");
    expect(states.slice(2).every((s) => s.endsWith(":pending"))).toBe(true);
  });

  it("paid → created/awaiting/paid done, preparing current", () => {
    const steps = buildOrderTimeline(
      fakeOrder({
        status: "paid",
        lockedForPaymentAt: "2026-05-13T10:30:00Z",
        paidAt: "2026-05-13T11:00:00Z",
      }),
    );
    const byId = Object.fromEntries(steps.map((s) => [s.id, s.state]));
    expect(byId.created).toBe("done");
    expect(byId.awaiting_payment).toBe("done");
    expect(byId.paid).toBe("done");
    expect(byId.preparing).toBe("current");
    expect(byId.out_for_delivery).toBe("pending");
    expect(byId.delivered).toBe("pending");
  });

  it("delivered → every stage done", () => {
    const steps = buildOrderTimeline(fakeOrder({ status: "delivered" }));
    expect(steps.every((s) => s.state === "done")).toBe(true);
  });

  it("cancelled → created stays done, every later stage is failed", () => {
    const steps = buildOrderTimeline(
      fakeOrder({
        status: "cancelled",
        cancellationReason: "patient declined",
      }),
    );
    expect(steps[0].state).toBe("done");
    for (const s of steps.slice(1)) {
      expect(s.state).toBe("failed");
      expect(s.description).toBe("patient declined");
    }
  });

  it("partially_delivered → delivered stage failed, prior stages done", () => {
    const steps = buildOrderTimeline(
      fakeOrder({
        status: "partially_delivered",
        partialOrderReason: "one item out of stock",
      }),
    );
    const byId = Object.fromEntries(steps.map((s) => [s.id, s]));
    expect(byId.preparing.state).toBe("done");
    expect(byId.out_for_delivery.state).toBe("done");
    expect(byId.delivered.state).toBe("failed");
    expect(byId.delivered.description).toBe("one item out of stock");
  });

  it("surfaces createdAt / lockedForPaymentAt / paidAt as timestamps", () => {
    const steps = buildOrderTimeline(
      fakeOrder({
        status: "paid",
        lockedForPaymentAt: "2026-05-13T10:30:00Z",
        paidAt: "2026-05-13T11:00:00Z",
      }),
    );
    expect(steps.find((s) => s.id === "created")?.timestamp).toBeTruthy();
    expect(
      steps.find((s) => s.id === "awaiting_payment")?.timestamp,
    ).toBeTruthy();
    expect(steps.find((s) => s.id === "paid")?.timestamp).toBeTruthy();
  });
});
