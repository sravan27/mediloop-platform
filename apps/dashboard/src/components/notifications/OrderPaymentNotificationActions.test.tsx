/* @vitest-environment jsdom */
import { describe, expect, it, vi, beforeEach, afterEach } from "vitest";
import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { MemoryRouter } from "react-router-dom";
import { OrderPaymentNotificationActions } from "./OrderPaymentNotificationActions";

const mockNavigate = vi.fn();
const openSpy = vi.fn();

vi.mock("react-router-dom", async (importOriginal) => {
  const actual = await importOriginal<typeof import("react-router-dom")>();
  return {
    ...actual,
    useNavigate: () => mockNavigate,
  };
});

describe("OrderPaymentNotificationActions", () => {
  beforeEach(() => {
    mockNavigate.mockReset();
    openSpy.mockReset();
    vi.stubGlobal("open", openSpy);
  });

  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it("navigates to order checkout when order id is present", async () => {
    const user = userEvent.setup();
    const onMarkRead = vi.fn().mockResolvedValue(undefined);

    render(
      <MemoryRouter>
        <OrderPaymentNotificationActions
          notificationId="n-pay-1"
          meta={{
            kind: "order.payment_request",
            orderId: "order-1",
            checkoutUrl: "https://checkout.stripe.test/cs_test_abc",
          }}
          userRole="patient"
          onMarkRead={onMarkRead}
        />
      </MemoryRouter>,
    );

    await user.click(screen.getByTestId("order-payment-notification-pay"));

    expect(onMarkRead).toHaveBeenCalledWith("n-pay-1");
    expect(mockNavigate).toHaveBeenCalledWith("/orders/order-1/status", {
      state: { preserveAuth: true, keepSidebar: true },
    });
    expect(openSpy).not.toHaveBeenCalled();
  });

  it("navigates to order status when checkout URL is missing", async () => {
    const user = userEvent.setup();
    const onMarkRead = vi.fn().mockResolvedValue(undefined);

    render(
      <MemoryRouter>
        <OrderPaymentNotificationActions
          notificationId="n-pay-2"
          meta={{
            eventType: "order.payment_requested",
            orderId: "order-2",
          }}
          userRole="patient"
          onMarkRead={onMarkRead}
        />
      </MemoryRouter>,
    );

    await user.click(screen.getByTestId("order-payment-notification-pay"));

    expect(onMarkRead).toHaveBeenCalledWith("n-pay-2");
    expect(mockNavigate).toHaveBeenCalledWith("/orders/order-2/status", {
      state: { preserveAuth: true, keepSidebar: true },
    });
  });

  it("navigates to order status from the secondary button", async () => {
    const user = userEvent.setup();
    const onMarkRead = vi.fn().mockResolvedValue(undefined);

    render(
      <MemoryRouter>
        <OrderPaymentNotificationActions
          notificationId="n-pay-4"
          meta={{
            kind: "order.payment_request",
            orderId: "order-4",
            checkoutUrl: "https://checkout.stripe.test/cs_test_xyz",
          }}
          userRole="patient"
          onMarkRead={onMarkRead}
        />
      </MemoryRouter>,
    );

    await user.click(screen.getByTestId("order-payment-notification-status"));

    expect(onMarkRead).toHaveBeenCalledWith("n-pay-4");
    expect(mockNavigate).toHaveBeenCalledWith("/orders/order-4/status", {
      state: { preserveAuth: true, keepSidebar: true },
    });
  });

  it("does not render for pharmacist role", () => {
    render(
      <MemoryRouter>
        <OrderPaymentNotificationActions
          notificationId="n-pay-3"
          meta={{
            kind: "order.payment_request",
            orderId: "order-3",
            checkoutUrl: "https://checkout.stripe.test/cs_test_xyz",
          }}
          userRole="pharmacist"
          onMarkRead={vi.fn()}
        />
      </MemoryRouter>,
    );

    expect(screen.queryByTestId("order-payment-notification-pay")).toBeNull();
  });
});
