/* @vitest-environment jsdom */
import { describe, expect, it, vi } from "vitest";
import { render, screen } from "@testing-library/react";
import { MarketplaceWriteReviewForm } from "./MarketplaceWriteReviewForm";
import { MarketplaceBuyAgainButton } from "./MarketplaceBuyAgainButton";
import { MarketplaceCartCheckoutButton } from "./MarketplaceCartCheckoutButton";
import { MarketplaceComplianceNotice } from "./MarketplaceComplianceNotice";

vi.mock("next/navigation", () => ({
  useRouter: () => ({ push: vi.fn(), refresh: vi.fn() }),
}));

describe("Marketplace UI harmonization", () => {
  it("renders write review form with shared submit button", () => {
    render(
      <MarketplaceWriteReviewForm
        orderId="order-1"
        orderItemId="item-1"
        displayName="Vitamin C"
      />,
    );
    expect(screen.getByTestId("marketplace-write-review-form")).toBeTruthy();
    expect(screen.getByRole("button", { name: "Submit review" })).toBeTruthy();
    expect(screen.getByRole("alert")).toBeTruthy();
  });

  it("renders buy again with outline button", () => {
    render(<MarketplaceBuyAgainButton orderId="order-1" />);
    expect(screen.getByTestId("marketplace-buy-again")).toBeTruthy();
    expect(screen.getByRole("button", { name: "Buy again" })).toBeTruthy();
  });

  it("renders checkout button with shared primary styling", () => {
    render(<MarketplaceCartCheckoutButton />);
    expect(screen.getByTestId("marketplace-cart-checkout-button")).toBeTruthy();
    expect(screen.getByRole("button", { name: "Proceed to checkout" })).toBeTruthy();
  });

  it("renders compliance notice as shared alert", () => {
    render(<MarketplaceComplianceNotice />);
    expect(screen.getByTestId("marketplace-compliance-notice")).toBeTruthy();
    expect(screen.getByRole("alert")).toBeTruthy();
  });
});
