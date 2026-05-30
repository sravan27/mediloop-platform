/* @vitest-environment jsdom */
import { describe, expect, it, vi } from "vitest";
import { render, screen } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import {
  CareersTransitionPage,
  DevelopersTransitionPage,
  JobDetailsTransitionPage,
  MarketplaceTransitionPage,
  ProductDetailTransitionPage,
} from "./PublicAppTransitionPage";

vi.mock("../../lib/legacyAppRedirects", () => ({
  getDevelopersAppUrlForWebsitePath: (path: string) =>
    `http://localhost:3003/docs-mapped${path.replace("/developers", "") || ""}`,
  getCareersAppUrlForWebsitePath: (path: string) =>
    `http://localhost:3005${path === "/careers" ? "" : path}`,
  getMarketplaceAppUrlForWebsitePath: (path: string) =>
    path.startsWith("/products/")
      ? `http://localhost:3004${path}`
      : "http://localhost:3004/products",
}));

describe("PublicAppTransitionPage", () => {
  it("developers transition links to developers app", () => {
    render(
      <MemoryRouter initialEntries={["/developers/supplier-api"]}>
        <DevelopersTransitionPage />
      </MemoryRouter>,
    );
    const link = screen.getByTestId("website-developers-transition-continue-link");
    expect(link.getAttribute("href")).toContain("localhost:3003");
  });

  it("careers transition links to careers app", () => {
    render(
      <MemoryRouter initialEntries={["/careers"]}>
        <CareersTransitionPage />
      </MemoryRouter>,
    );
    const link = screen.getByTestId("website-careers-transition-continue-link");
    expect(link.getAttribute("href")).toBe("http://localhost:3005");
  });

  it("job details transition links to careers job route", () => {
    render(
      <MemoryRouter initialEntries={["/jobs/platform-engineer"]}>
        <JobDetailsTransitionPage />
      </MemoryRouter>,
    );
    const link = screen.getByTestId("website-job-transition-continue-link");
    expect(link.getAttribute("href")).toBe("http://localhost:3005/jobs/platform-engineer");
  });

  it("marketplace transition links to marketplace products", () => {
    render(
      <MemoryRouter initialEntries={["/products"]}>
        <MarketplaceTransitionPage />
      </MemoryRouter>,
    );
    const link = screen.getByTestId("website-marketplace-transition-continue-link");
    expect(link.getAttribute("href")).toBe("http://localhost:3004/products");
  });

  it("product detail transition links to marketplace product route", () => {
    render(
      <MemoryRouter initialEntries={["/products/listing-abc"]}>
        <ProductDetailTransitionPage />
      </MemoryRouter>,
    );
    const link = screen.getByTestId("website-product-detail-transition-continue-link");
    expect(link.getAttribute("href")).toBe("http://localhost:3004/products/listing-abc");
  });
});
