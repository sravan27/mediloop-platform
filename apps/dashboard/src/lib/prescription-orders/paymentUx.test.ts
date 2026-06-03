import { describe, expect, it } from "vitest";
import { derivePaymentUx } from "./paymentUx";
import type { OrderPaymentInfo } from "@/services/prescriptionOrdersApi";

describe("derivePaymentUx", () => {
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
      items: [
        {
          id: "i1",
          prescriptionItemId: "pi1",
          dispensedMedicationName: "Paracetamol 500mg",
          isGenericSubstitution: false,
          quantity: 2,
          unitPrice: 7.5,
          status: "confirmed",
          unavailableReason: null,
          patientChoice: null,
        },
      ],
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
    expect(ux.payLabel).toBe("Continue to secure payment");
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
});
