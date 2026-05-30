/* @vitest-environment jsdom */
import { describe, expect, it, vi } from "vitest";
import { render, screen } from "@testing-library/react";
import { ConsolePanel } from "./ConsolePanel";

vi.mock("@/lib/publicAppUrls", () => ({
  getWebsiteHomeUrl: () => "http://localhost:3001",
  getDashboardHomeUrl: () => "http://localhost:3000",
}));

vi.mock("@/components/SignOutButton", () => ({
  SignOutButton: () => <button data-testid="developers-sign-out-button">Sign out</button>,
}));

describe("ConsolePanel", () => {
  it("shows developer identity and supplier/API key placeholders", () => {
    render(<ConsolePanel email="dev@example.com" />);
    expect(screen.getByTestId("developers-console-panel")).toBeTruthy();
    expect(screen.getByText("dev@example.com")).toBeTruthy();
    expect(screen.getByTestId("link-supplier-account-placeholder")).toBeTruthy();
    expect(screen.getByText(/API keys are managed by the Mediloop backend\/Neon/)).toBeTruthy();
    expect(screen.getByText(/developer_profiles/)).toBeTruthy();
  });
});
