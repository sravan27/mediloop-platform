/* @vitest-environment jsdom */
import { describe, expect, it, vi } from "vitest";
import { render, screen } from "@testing-library/react";
import { JobApplicationPageView } from "./JobApplicationPageView";
import { getJobByIdentifier } from "@/lib/jobs";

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

describe("JobApplicationPageView", () => {
  it("renders the website application page layout and multi-step form", () => {
    const job = getJobByIdentifier("platform-engineer");
    expect(job).toBeTruthy();

    render(<JobApplicationPageView job={job!} />);

    expect(screen.getByText(/Apply for Platform Engineer/i)).toBeTruthy();
    expect(screen.getByText("Why Join Mediloop?")).toBeTruthy();
    expect(screen.getByText("Create Account")).toBeTruthy();
    expect(screen.getByRole("link", { name: /Back to Job Details/i })).toBeTruthy();
  });
});
