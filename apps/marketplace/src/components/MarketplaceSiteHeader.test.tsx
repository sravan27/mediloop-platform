/* @vitest-environment jsdom */
import { describe, expect, it } from "vitest";
import { render, screen } from "@testing-library/react";
import { MarketplaceSiteHeader } from "./MarketplaceSiteHeader";

describe("MarketplaceSiteHeader", () => {
  it("renders navigation links", () => {
    render(<MarketplaceSiteHeader />);
    expect(screen.getByTestId("marketplace-nav-products").getAttribute("href")).toBe(
      "/products",
    );
    expect(screen.getByTestId("marketplace-nav-categories").getAttribute("href")).toBe(
      "/categories",
    );
    expect(screen.getByTestId("marketplace-nav-cart").getAttribute("href")).toBe("/cart");
    expect(screen.getByTestId("marketplace-nav-website").getAttribute("href")).toContain(
      "localhost:3001",
    );
    expect(screen.getByTestId("marketplace-nav-developers").getAttribute("href")).toContain(
      "localhost:3003",
    );
  });
});
