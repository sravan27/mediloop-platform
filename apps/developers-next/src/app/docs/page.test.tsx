/* @vitest-environment jsdom */
import { describe, expect, it, vi } from "vitest";
import { render, screen } from "@testing-library/react";
import DocsIndexPage from "@/app/docs/page";

vi.mock("next/link", () => ({
  default: ({
    href,
    children,
    ...props
  }: {
    href: string;
    children: React.ReactNode;
  }) => (
    <a href={href} {...props}>
      {children}
    </a>
  ),
}));

describe("DocsIndexPage", () => {
  it("renders public docs without auth requirement", () => {
    render(<DocsIndexPage />);
    expect(screen.getByTestId("developers-docs-page")).toBeTruthy();
    expect(screen.getByRole("heading", { name: "Developer docs" })).toBeTruthy();
  });
});
