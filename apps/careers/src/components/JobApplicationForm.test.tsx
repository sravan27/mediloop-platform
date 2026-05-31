/* @vitest-environment jsdom */
import { describe, expect, it, vi } from "vitest";
import { render, screen } from "@testing-library/react";
import { JobApplicationForm } from "./JobApplicationForm";

vi.mock("next/navigation", () => ({
  useRouter: () => ({ push: vi.fn() }),
}));

vi.mock("@/hooks/useCandidateSession", () => ({
  useCandidateSession: () => ({
    user: null,
    isAuthenticated: false,
    loading: false,
  }),
}));

vi.mock("sonner", () => ({
  toast: {
    error: vi.fn(),
    success: vi.fn(),
    info: vi.fn(),
  },
}));

describe("JobApplicationForm", () => {
  it("renders the full multi-step wizard from the website careers flow", () => {
    render(
      <JobApplicationForm
        jobId="job-123"
        jobTitle="Platform Engineer"
        onClose={vi.fn()}
      />,
    );

    expect(screen.getByText("Personal Information")).toBeTruthy();
    expect(screen.getByText("Documents")).toBeTruthy();
    expect(screen.getByText("Background")).toBeTruthy();
    expect(screen.getByText("Diversity")).toBeTruthy();
    expect(screen.getByText("About You")).toBeTruthy();
    expect(screen.getByText("Review")).toBeTruthy();
    expect(screen.getByText("Create Account")).toBeTruthy();
    expect(screen.getByText(/Step 1 of 7/)).toBeTruthy();
    expect(screen.getByRole("button", { name: /Next Step/i })).toBeTruthy();
  });
});
