/* @vitest-environment jsdom */
import { describe, expect, it, vi } from "vitest";
import { render, screen } from "@testing-library/react";
import { Footer } from "./Footer";

vi.mock("figma:asset/d42e637aed9b95bedc02c3e1d6cca97f04e824fc.png", () => ({
  default: "logo.png",
}));

vi.mock("../contexts/LanguageContext", () => ({
  useLanguage: () => ({ t: (k: string) => k }),
}));

describe("Footer", () => {
  it("includes Developers link in footer navigation", () => {
    render(<Footer />);
    const link = screen.getByText("Developers").closest("a");
    expect(link?.getAttribute("href")).toBe("#/developers");
  });
});

