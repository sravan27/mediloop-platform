/* @vitest-environment jsdom */
/**
 * Frontend PR 6 — tests for the request-payment confirmation modal.
 *
 *   - closed → renders nothing
 *   - open + amount → formatted patient-due amount visible
 *   - open + no amount → "computed from basket lines" hint visible
 *   - error message renders as destructive banner
 *   - confirm fires onConfirm, cancel fires onClose
 *   - **never** shows the Stripe checkout URL or any QR / scan copy
 */
import React from "react";
import { describe, expect, it, vi } from "vitest";
import {
  cleanup,
  fireEvent,
  render,
  screen,
} from "@testing-library/react";
import userEvent from "@testing-library/user-event";

import { RequestPaymentModal } from "./RequestPaymentModal";

function hasForbiddenCtas(): boolean {
  // Note: the modal intentionally mentions "Stripe" inside the
  // disclosure copy ("Stripe confirms the actual payment"). The
  // safety contract is that we do not render an actual Stripe
  // checkout URL or a delivery / QR scan CTA — never that the
  // word "Stripe" is banned from informational text.
  const re = /qr code|\bscan\b|delivery qr|https?:\/\/checkout/i;
  return re.test(document.body.textContent ?? "");
}

describe("RequestPaymentModal", () => {
  it("renders nothing while closed", () => {
    render(
      <RequestPaymentModal
        open={false}
        onClose={() => {}}
        onConfirm={() => {}}
      />,
    );
    expect(screen.queryByTestId("request-payment-modal")).toBeNull();
  });

  it("renders the formatted patient-due amount when supplied", () => {
    render(
      <RequestPaymentModal
        open
        patientDueAmount={12.5}
        currencyCode="EUR"
        onClose={() => {}}
        onConfirm={() => {}}
      />,
    );
    const amount = screen.getByTestId("request-payment-amount");
    expect(amount.textContent ?? "").toMatch(/12.5/);
    expect(hasForbiddenCtas()).toBe(false);
    cleanup();
  });

  it("renders the 'computed from basket lines' hint when amount is missing", () => {
    render(
      <RequestPaymentModal
        open
        onClose={() => {}}
        onConfirm={() => {}}
      />,
    );
    expect(
      screen.getByTestId("request-payment-no-amount"),
    ).toBeInTheDocument();
  });

  it("renders a destructive error banner when errorMessage is supplied", () => {
    render(
      <RequestPaymentModal
        open
        errorMessage="missing_price: at least one line has no unit price"
        onClose={() => {}}
        onConfirm={() => {}}
      />,
    );
    expect(screen.getByTestId("request-payment-error")).toHaveTextContent(
      /missing_price/i,
    );
  });

  it("fires onConfirm and onClose", async () => {
    const onConfirm = vi.fn();
    const onClose = vi.fn();
    const user = userEvent.setup();
    render(
      <RequestPaymentModal
        open
        onClose={onClose}
        onConfirm={onConfirm}
      />,
    );
    await user.click(screen.getByTestId("request-payment-confirm"));
    expect(onConfirm).toHaveBeenCalledTimes(1);
    await user.click(screen.getByRole("button", { name: /cancel/i }));
    expect(onClose).toHaveBeenCalled();
  });

  it("disables confirm while submitting", () => {
    render(
      <RequestPaymentModal
        open
        submitting
        onClose={() => {}}
        onConfirm={() => {}}
      />,
    );
    const confirm = screen.getByTestId(
      "request-payment-confirm",
    ) as HTMLButtonElement;
    expect(confirm.disabled).toBe(true);
    expect(confirm.textContent).toMatch(/requesting/i);
  });

  it("never renders a checkout URL, delivery QR, or scan CTA", () => {
    render(
      <RequestPaymentModal
        open
        patientDueAmount={12}
        currencyCode="EUR"
        onClose={() => {}}
        onConfirm={() => {}}
      />,
    );
    expect(hasForbiddenCtas()).toBe(false);
  });
});
