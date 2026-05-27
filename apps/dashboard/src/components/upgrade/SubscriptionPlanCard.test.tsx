/* @vitest-environment jsdom */
import { describe, expect, it, vi } from "vitest";
import { render, screen, fireEvent } from "@testing-library/react";
import {
  MIN_PLAN_CARD_HEIGHT_PX,
  SubscriptionPlanCard,
} from "./SubscriptionPlanCard";

const samplePlan = {
  id: "1",
  key: "doctor_solo",
  name: "Solo",
  description: "Individual doctors",
  monthly_price_cents: 4900,
  annual_price_cents: null,
  status: "active",
  is_public: true,
  display_order: 1,
  target_role: "doctor",
  metadata: { target_role: "doctor" },
  displayFeatures: ["E-Prescription", "Patient Records", "Mobile App"],
  displayServices: ["Email Support"],
  technicalFeatures: [
    {
      key: "rate_limit_login",
      name: "Rate Limit Login",
      category: "rate_limiting",
      value_type: "json",
      value: '{"per_minute":10}',
    },
  ],
};

describe("SubscriptionPlanCard", () => {
  it("lists all marketing features without truncation", () => {
    render(
      <SubscriptionPlanCard
        plan={samplePlan}
        quantity={1}
        onQuantityChange={vi.fn()}
        onAddToCart={vi.fn()}
      />,
    );
    expect(screen.getByText("E-Prescription")).toBeTruthy();
    expect(screen.getByText("Patient Records")).toBeTruthy();
    expect(screen.queryByText(/more included/i)).toBeNull();
  });

  it("flips to show technical entitlements on the card back", () => {
    render(
      <SubscriptionPlanCard
        plan={samplePlan}
        rowSlotHeight={MIN_PLAN_CARD_HEIGHT_PX + 8}
        quantity={1}
        onQuantityChange={vi.fn()}
        onAddToCart={vi.fn()}
      />,
    );
    fireEvent.click(screen.getByRole("button", { name: /View technical entitlements/i }));
    expect(screen.getByText(/Rate Limit Login \(per minute: 10\)/i)).toBeTruthy();
    expect(screen.getByRole("button", { name: /Back to plan overview/i })).toBeTruthy();
    fireEvent.click(screen.getByRole("button", { name: /Back to plan overview/i }));
    expect(screen.getByText("E-Prescription")).toBeTruthy();
  });
});
