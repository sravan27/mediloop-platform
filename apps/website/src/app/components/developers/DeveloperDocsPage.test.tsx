/* @vitest-environment jsdom */
import { describe, expect, it } from "vitest";
import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { MemoryRouter } from "react-router-dom";
import { DeveloperDocsPage } from "./DeveloperDocsPage";

function renderAt(path: string) {
  return render(
    <MemoryRouter initialEntries={[path]}>
      <DeveloperDocsPage />
    </MemoryRouter>,
  );
}

describe("DeveloperDocsPage", () => {
  it("renders supplier api docs route", () => {
    renderAt("/developers/supplier-api");
    expect(screen.getByRole("heading", { level: 1, name: "Supplier API overview" })).toBeTruthy();
    expect(screen.getByText(/POST \/api\/supplier\/catalog\/import/)).toBeTruthy();
  });

  it("renders marketplace publishing docs with flow and examples", () => {
    renderAt("/developers/supplier-api/marketplace-publishing");
    expect(
      screen.getByText("Supplier marketplace publishing API"),
    ).toBeTruthy();
    expect(screen.getByTestId("marketplace-flow-diagram")).toBeTruthy();
    expect(screen.getByTestId("developer-code-blocks")).toBeTruthy();
    expect(screen.getByText("Publish-guard blocked_rx")).toBeTruthy();
    expect(screen.getByText(/B2B catalog ≠ public marketplace/)).toBeTruthy();
    expect(screen.getByTestId("doc-callout-warning")).toBeTruthy();
  });

  it("sidebar includes Marketplace publishing under Supplier API", () => {
    renderAt("/developers/supplier-api/marketplace-publishing");
    expect(screen.getAllByText("Marketplace publishing").length).toBeGreaterThan(0);
    expect(screen.queryByText(/Marketplace publishing \(soon\)/i)).toBeNull();
  });

  it("links between supplier API doc pages work", () => {
    renderAt("/developers/supplier-api/marketplace-publishing");
    const related = screen.getByTestId("marketplace-related-doc-links");
    expect(related.querySelector('a[href="/developers/supplier-api/catalog-import"]')).toBeTruthy();
    expect(related.querySelector('a[href="/developers/supplier-api/api-keys"]')).toBeTruthy();
  });

  it("renders code blocks on catalog import page", () => {
    renderAt("/developers/supplier-api/catalog-import");
    expect(screen.getByTestId("developer-code-blocks")).toBeTruthy();
    expect(screen.getByText("Sample payload")).toBeTruthy();
  });

  it("changelog documents marketplace publishing release", () => {
    renderAt("/developers/changelog");
    expect(screen.getByText(/Supplier marketplace publishing foundation/)).toBeTruthy();
    expect(screen.getByText(/public marketplace integration/i)).toBeTruthy();
  });

  it("mobile docs navigation toggle works", async () => {
    const user = userEvent.setup();
    renderAt("/developers");
    await user.click(screen.getByTestId("developers-mobile-nav-toggle"));
    const nav = screen.getByTestId("developers-mobile-nav");
    expect(nav).toBeTruthy();
    expect(screen.getAllByText("Marketplace publishing").length).toBeGreaterThan(0);
  });

  it("links developer login to developers app /login", () => {
    renderAt("/developers");
    const link = screen.getByTestId("developer-docs-login-link");
    expect(link.getAttribute("href")).toBe("http://localhost:3003/login");
  });
});
