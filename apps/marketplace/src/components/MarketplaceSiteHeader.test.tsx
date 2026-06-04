/* @vitest-environment jsdom */
import { describe, expect, it } from "vitest";
import { render, screen } from "@testing-library/react";
import { MarketplaceAuthNav } from "./MarketplaceAuthNav";

describe("MarketplaceSiteHeader auth (via MarketplaceAuthNav)", () => {
  it("logout form posts to marketplace logout route", () => {
    render(
      <MarketplaceAuthNav
        session={{
          authenticated: true,
          user: { id: "1", email: "a@b.com", displayName: null },
        }}
        dashboardSignupUrl="http://localhost:3000/signup"
      />,
    );
    const form = screen.getByTestId("marketplace-nav-signout").closest("form");
    expect(form?.getAttribute("action")).toBe("/auth/logout");
    expect(form?.getAttribute("method")?.toLowerCase()).toBe("post");
  });
});
