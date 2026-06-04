/* @vitest-environment jsdom */
import { describe, expect, it } from "vitest";
import { render, screen } from "@testing-library/react";
import { MarketplaceAuthNav } from "./MarketplaceAuthNav";

describe("MarketplaceAuthNav", () => {
  it("shows sign-in links when unauthenticated", () => {
    render(
      <MarketplaceAuthNav
        session={{ authenticated: false }}
        dashboardSignupUrl="http://localhost:3000/signup"
      />,
    );
    expect(screen.getByTestId("marketplace-nav-signin").getAttribute("href")).toBe(
      "/auth/sso-start?returnTo=/products",
    );
    expect(screen.getByTestId("marketplace-nav-signup").getAttribute("href")).toBe(
      "http://localhost:3000/signup",
    );
  });

  it("shows account and sign out when authenticated", () => {
    render(
      <MarketplaceAuthNav
        session={{
          authenticated: true,
          user: {
            id: "u1",
            email: "shopper@example.com",
            displayName: "Shopper",
          },
        }}
        dashboardSignupUrl="http://localhost:3000/signup"
      />,
    );
    expect(screen.getByTestId("marketplace-nav-account")).toBeTruthy();
    expect(screen.getByTestId("marketplace-nav-signout")).toBeTruthy();
    expect(screen.queryByTestId("marketplace-nav-signin")).toBeNull();
  });
});
