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
  it("includes Developers link pointing to developers app URL", () => {
    render(<Footer />);
    const link = screen.getByTestId("footer-developers-link");
    expect(link.getAttribute("href")).toBe("http://localhost:3003");
    expect(link.getAttribute("target")).toBe("_blank");
  });

  it("includes Careers link using configured careers URL", () => {
    render(<Footer />);
    const link = screen.getByTestId("footer-careers-link");
    expect(link.getAttribute("href")).toBe("http://localhost:3005");
    expect(link.getAttribute("target")).toBe("_blank");
  });
});

