/* @vitest-environment jsdom */
import { describe, expect, it, vi } from "vitest";
import { render, screen } from "@testing-library/react";
import { BecomeAPartnerPage } from "./BecomeAPartnerPage";

vi.mock("../contexts/LanguageContext", () => ({
  useLanguage: () => ({ t: (k: string) => k }),
}));

vi.mock("../../lib/navigation/providerNav", () => ({
  buildSupplierPortalLoginUrl: () => "http://localhost:3000/login",
}));

describe("BecomeAPartnerPage", () => {
  it("API documentation CTA points to developers app supplier API docs", () => {
    render(<BecomeAPartnerPage />);
    const link = screen.getByTestId("become-partner-api-docs-link");
    expect(link.getAttribute("href")).toBe(
      "http://localhost:3003/docs/supplier-api",
    );
    expect(link.getAttribute("target")).toBe("_blank");
  });
});

