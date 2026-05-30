/* @vitest-environment jsdom */
import { describe, expect, it, vi } from "vitest";
import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { DeveloperDocView } from "./DeveloperDocView";
import { getDocPage } from "@/lib/docRoutes";

vi.mock("@/lib/publicAppUrls", () => ({
  getWebsiteHomeUrl: () => "http://localhost:3001",
}));

describe("DeveloperDocView", () => {
  it("renders supplier api docs", () => {
    const page = getDocPage(["supplier-api"]);
    render(
      <DeveloperDocView
        page={page}
        slug={["supplier-api"]}
        loginUrl="http://localhost:3003/login"
      />,
    );
    expect(screen.getByRole("heading", { level: 1, name: "Supplier API overview" })).toBeTruthy();
    expect(screen.getByText(/POST \/api\/supplier\/catalog\/import/)).toBeTruthy();
  });

  it("renders marketplace publishing docs with flow and examples", () => {
    const page = getDocPage(["supplier-api", "marketplace-publishing"]);
    render(
      <DeveloperDocView
        page={page}
        slug={["supplier-api", "marketplace-publishing"]}
        loginUrl="http://localhost:3003/login"
      />,
    );
    expect(screen.getByText("Supplier marketplace publishing API")).toBeTruthy();
    expect(screen.getByTestId("marketplace-flow-diagram")).toBeTruthy();
    expect(screen.getByTestId("developer-code-blocks")).toBeTruthy();
    expect(screen.getByText(/B2B catalog ≠ public marketplace/)).toBeTruthy();
  });

  it("mobile docs navigation toggle works", async () => {
    const user = userEvent.setup();
    const page = getDocPage([]);
    render(
      <DeveloperDocView
        page={page}
        slug={[]}
        loginUrl="http://localhost:3003/login"
      />,
    );
    await user.click(screen.getByTestId("developers-mobile-nav-toggle"));
    expect(screen.getByTestId("developers-mobile-nav")).toBeTruthy();
  });

  it("links developer login", () => {
    const page = getDocPage([]);
    render(
      <DeveloperDocView
        page={page}
        slug={[]}
        loginUrl="http://localhost:3003/login"
      />,
    );
    expect(screen.getByTestId("developer-docs-login-link").getAttribute("href")).toBe(
      "http://localhost:3003/login",
    );
  });

  it("renders catalog import docs with code examples", () => {
    const page = getDocPage(["supplier-api", "catalog-import"]);
    render(
      <DeveloperDocView
        page={page}
        slug={["supplier-api", "catalog-import"]}
        loginUrl="http://localhost:3003/login"
      />,
    );
    expect(screen.getByRole("heading", { level: 1, name: "Catalog import API" })).toBeTruthy();
    expect(screen.getByText(/Sample payload/)).toBeTruthy();
  });

  it("renders changelog release notes", () => {
    const page = getDocPage(["changelog"]);
    render(
      <DeveloperDocView
        page={page}
        slug={["changelog"]}
        loginUrl="http://localhost:3003/login"
      />,
    );
    expect(screen.getByRole("heading", { level: 1, name: "Developer changelog" })).toBeTruthy();
    expect(screen.getByText(/Supplier marketplace publishing foundation/)).toBeTruthy();
  });

  it("renders authentication docs under supplier API path", () => {
    const page = getDocPage(["supplier-api", "authentication"]);
    render(
      <DeveloperDocView
        page={page}
        slug={["supplier-api", "authentication"]}
        loginUrl="http://localhost:3003/login"
      />,
    );
    expect(screen.getByRole("heading", { level: 1, name: "Authentication" })).toBeTruthy();
  });
});
