import { describe, expect, it } from "vitest";
import {
  assertCompliantCopy,
  displayStatusLabel,
  resolveDisplayStatus,
} from "./lib/orderStatusCopy.ts";
import { derivePaymentUx, assertNoSensitivePaymentLeak } from "./lib/paymentUx.ts";
import { buildOrderTimeline, shouldPollOrderStatus } from "./lib/orderTimeline.ts";
import type { OrderPaymentInfo } from "./api/prescriptionOrdersApi.ts";

describe("orderStatusCopy compliance", () => {
  it("uses pharmacy-centric wording, not marketplace purchase language", () => {
    const labels = [
      displayStatusLabel("awaiting_payment"),
      displayStatusLabel("awaiting_pharmacy_preparation"),
      displayStatusLabel("paid"),
    ];
    for (const label of labels) {
      assertCompliantCopy(label);
      expect(label.toLowerCase()).not.toContain("buy prescription");
      expect(label.toLowerCase()).not.toContain("checkout");
    }
  });

  it("maps backend statuses to patient display buckets", () => {
    expect(resolveDisplayStatus("awaiting_payment", "pending", null)).toBe(
      "awaiting_payment",
    );
    expect(resolveDisplayStatus("awaiting_payment", "failed", null)).toBe(
      "payment_failed",
    );
    expect(resolveDisplayStatus("out_for_delivery")).toBe("in_transit");
    expect(resolveDisplayStatus("partially_delivered")).toBe(
      "partially_fulfilled",
    );
    expect(resolveDisplayStatus("draft")).toBe("awaiting_pharmacy_preparation");
  });
});

describe("paymentUx", () => {
  const baseOrder = {
    id: "o1",
    prescriptionId: "p1",
    pharmacyTenantId: "t1",
    status: "awaiting_payment" as const,
    totalAmount: 20,
    reimbursedAmount: 5,
    patientDueAmount: 15,
    currencyCode: "EUR",
    lockedForPaymentAt: "2026-01-01T00:00:00Z",
    paidAt: null,
    cancelledAt: null,
    cancellationReason: null,
    createdAt: "2026-01-01T00:00:00Z",
  };

  it("shows pay CTA only with a live pending session", () => {
    const info: OrderPaymentInfo = {
      order: baseOrder,
      items: [],
      paymentSession: {
        orderId: "o1",
        paymentRecordId: "pr1",
        provider: "stripe",
        status: "pending",
        amount: 15,
        currencyCode: "EUR",
        checkoutUrl: "https://checkout.stripe.com/c/pay/cs_test_abc",
        expiresAt: new Date(Date.now() + 3600_000).toISOString(),
        createdAt: "2026-01-01T00:00:00Z",
      },
    };
    const ux = derivePaymentUx(info);
    expect(ux.showPayCta).toBe(true);
    expect(ux.showRenewCta).toBe(false);
  });

  it("hides payment CTAs once paid", () => {
    const info: OrderPaymentInfo = {
      order: { ...baseOrder, status: "paid", paidAt: "2026-01-02T00:00:00Z" },
      items: [],
      paymentSession: null,
    };
    const ux = derivePaymentUx(info);
    expect(ux.showPayCta).toBe(false);
    expect(ux.showRenewCta).toBe(false);
  });

  it("offers renew when session expired", () => {
    const info: OrderPaymentInfo = {
      order: baseOrder,
      items: [],
      paymentSession: {
        orderId: "o1",
        paymentRecordId: "pr1",
        provider: "stripe",
        status: "pending",
        amount: 15,
        currencyCode: "EUR",
        checkoutUrl: "https://checkout.stripe.com/c/pay/cs_test_abc",
        expiresAt: "2020-01-01T00:00:00Z",
        createdAt: "2026-01-01T00:00:00Z",
      },
    };
    const ux = derivePaymentUx(info);
    expect(ux.showRenewCta).toBe(true);
    expect(ux.showPayCta).toBe(false);
  });

  it("rejects sensitive tokens in serialized payloads", () => {
    expect(() =>
      assertNoSensitivePaymentLeak({ sk_live: "secret" })
    ).toThrow();
    expect(() =>
      assertNoSensitivePaymentLeak({
        checkoutUrl: "https://checkout.stripe.com/test",
      })
    ).not.toThrow();
  });
});

describe("orderTimeline", () => {
  it("polls while awaiting payment or in transit", () => {
    expect(shouldPollOrderStatus("awaiting_payment")).toBe(true);
    expect(shouldPollOrderStatus("out_for_delivery")).toBe(true);
    expect(shouldPollOrderStatus("delivered")).toBe(false);
  });

  it("builds a timeline with a current step", () => {
    const steps = buildOrderTimeline({
      id: "o1",
      pharmacyTenantId: "t1",
      patientId: "u1",
      status: "awaiting_payment",
      partialOrderReason: null,
      createdAt: "2026-01-01T00:00:00Z",
      updatedAt: "2026-01-01T00:00:00Z",
      assembledAt: null,
      lockedForPaymentAt: "2026-01-02T00:00:00Z",
      paidAt: null,
      cancelledAt: null,
      cancellationReason: null,
    });
    expect(steps.some((s) => s.state === "current")).toBe(true);
    expect(steps.find((s) => s.id === "awaiting_payment")?.label).toContain(
      "Payment requested",
    );
  });
});
