/* @vitest-environment jsdom */
import { describe, expect, it, vi } from "vitest";
import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { BecomeAPartnerPage } from "./BecomeAPartnerPage";

vi.mock("../contexts/LanguageContext", () => ({
  useLanguage: () => ({ t: (k: string) => k }),
}));

vi.mock("../../lib/navigation/providerNav", () => ({
  buildSupplierPortalLoginUrl: () => "http://localhost:3000/login",
}));

describe("BecomeAPartnerPage", () => {
  it("API documentation CTA points to supplier API docs", async () => {
    const user = userEvent.setup();
    render(<BecomeAPartnerPage />);
    await user.click(screen.getByTestId("become-partner-api-docs-link"));
    expect(window.location.href.includes("#/developers/supplier-api")).toBe(true);
  });
});

