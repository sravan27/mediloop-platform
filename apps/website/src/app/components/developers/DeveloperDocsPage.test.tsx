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
    expect(screen.getByText("Supplier API")).toBeTruthy();
    expect(screen.getByText(/POST \/api\/supplier\/catalog\/import/)).toBeTruthy();
  });

  it("renders code blocks on catalog import page", () => {
    renderAt("/developers/supplier-api/catalog-import");
    expect(screen.getByTestId("developer-code-blocks")).toBeTruthy();
    expect(screen.getByText("Sample payload")).toBeTruthy();
  });

  it("mobile docs navigation toggle works", async () => {
    const user = userEvent.setup();
    renderAt("/developers");
    await user.click(screen.getByTestId("developers-mobile-nav-toggle"));
    expect(screen.getAllByText("Getting started").length).toBeGreaterThan(0);
  });
});

