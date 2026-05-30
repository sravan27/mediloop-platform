/* @vitest-environment jsdom */
import { describe, expect, it, vi } from "vitest";
import { render, screen } from "@testing-library/react";
import { CandidateAccountPanel } from "./CandidateAccountPanel";

vi.mock("@/lib/publicAppUrls", () => ({
  getWebsiteHomeUrl: () => "http://localhost:3001",
}));

vi.mock("@/components/SignOutButton", () => ({
  SignOutButton: () => <button data-testid="careers-sign-out-button">Sign out</button>,
}));

describe("CandidateAccountPanel", () => {
  it("shows authenticated candidate placeholder", () => {
    render(<CandidateAccountPanel email="candidate@example.com" />);
    expect(screen.getByTestId("careers-candidate-account-panel")).toBeTruthy();
    expect(screen.getByText("candidate@example.com")).toBeTruthy();
    expect(screen.getByText(/candidate_profiles/)).toBeTruthy();
  });
});
