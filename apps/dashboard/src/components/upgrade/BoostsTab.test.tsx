/* @vitest-environment jsdom */
import { describe, it, expect, vi, beforeEach } from "vitest";
import { render, screen } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { BoostsTab } from "./BoostsTab";

vi.mock("@/hooks/auth/useAuth", () => ({
  useAuth: () => ({ profile: { role: "pharmacist" } }),
}));

vi.mock("@/services/boostProductsApi", () => ({
  listBoostProducts: vi.fn(),
  formatBoostPrice: (cents: number) => `€${(cents / 100).toFixed(2)}`,
  formatBillingPeriod: () => "per month",
  labelBadgeVariant: () => "default" as const,
}));

import { listBoostProducts } from "@/services/boostProductsApi";

const sampleProducts = [
  {
    id: "1",
    key: "featured_pharmacy_profile",
    name: "Featured Pharmacy",
    description: "Safe visibility within eligible results only.",
    ownerType: "pharmacy" as const,
    targetEntityType: "pharmacy",
    campaignType: "featured_profile",
    visibilityTemplateKey: "featured_pharmacy_profile",
    label: "featured" as const,
    priceCents: 4900,
    currency: "EUR",
    billingPeriod: "month" as const,
    durationDays: 30,
    boostWeight: 1.1,
    metadata: {},
  },
];

function renderTab() {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  return render(
    <QueryClientProvider client={client}>
      <BoostsTab />
    </QueryClientProvider>,
  );
}

describe("BoostsTab", () => {
  beforeEach(() => {
    vi.mocked(listBoostProducts).mockReset();
  });

  it("loads Neon boost products and shows activation coming soon", async () => {
    vi.mocked(listBoostProducts).mockResolvedValue(sampleProducts);
    renderTab();
    expect(await screen.findByText("Featured Pharmacy")).toBeInTheDocument();
    expect(screen.getByText("Pharmacy boosts")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: /activation coming soon/i })).toBeDisabled();
    expect(listBoostProducts).toHaveBeenCalled();
  });

  it("does not reference legacy top-position boosts", async () => {
    vi.mocked(listBoostProducts).mockResolvedValue(sampleProducts);
    renderTab();
    await screen.findByText("Featured Pharmacy");
    expect(screen.queryByText(/top position boost/i)).not.toBeInTheDocument();
    expect(screen.queryByText(/first position boost/i)).not.toBeInTheDocument();
  });
});
