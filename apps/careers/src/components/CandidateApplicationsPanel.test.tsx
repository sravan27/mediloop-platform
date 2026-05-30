/* @vitest-environment jsdom */
import { describe, expect, it, vi } from "vitest";
import { render, screen } from "@testing-library/react";
import { CandidateApplicationsPanel } from "./CandidateApplicationsPanel";

vi.mock("@/components/SignOutButton", () => ({
  SignOutButton: () => <button data-testid="careers-sign-out-button">Sign out</button>,
}));

describe("CandidateApplicationsPanel", () => {
  it("shows applications placeholder for authenticated candidate", () => {
    render(<CandidateApplicationsPanel email="candidate@example.com" />);
    expect(screen.getByTestId("careers-candidate-applications-panel")).toBeTruthy();
    expect(screen.getByText(/Application tracking is a placeholder/)).toBeTruthy();
  });
});
