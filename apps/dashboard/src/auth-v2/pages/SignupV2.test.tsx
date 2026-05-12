/* @vitest-environment jsdom */
/**
 * Slice 9-followup — `SignupV2` page tests.
 *
 * Pre-rewrite the page had a stateful "step 2" (`WorkplaceSelection`)
 * that fired Supabase calls after a successful registration. The new
 * page is a thin shell around `SignupFormV2`, so what we want to lock
 * down here is:
 *   - the page renders the new form (not the old WorkplaceSelection),
 *   - the practice-invite alert only shows when `?invite=...` is
 *     present in the URL,
 *   - there is no `step === "workplace"` branch lurking anywhere.
 *
 * `SignupFormV2` is mocked because we already have dedicated tests for
 * its email→fields transition.
 */
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { render, screen } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";

vi.mock("../components/SignupFormV2", () => ({
  SignupFormV2: () => <div data-testid="signup-form-v2">form</div>,
}));

import SignupV2 from "./SignupV2";

const renderAt = (initialPath: string) =>
  render(
    <MemoryRouter initialEntries={[initialPath]}>
      <SignupV2 />
    </MemoryRouter>,
  );

describe("SignupV2 page (Slice 9-followup)", () => {
  beforeEach(() => {
    vi.spyOn(console, "log").mockImplementation(() => {});
  });

  afterEach(() => {
    vi.restoreAllMocks();
  });

  it("renders SignupFormV2 and the standard headings", () => {
    renderAt("/signup");
    expect(screen.getByText(/create an account/i)).toBeInTheDocument();
    expect(screen.getByTestId("signup-form-v2")).toBeInTheDocument();
    // The login back-link is part of the page footer.
    expect(
      screen.getByRole("link", { name: /^login$/i }),
    ).toBeInTheDocument();
  });

  it("does NOT show the practice-invite alert without ?invite=...", () => {
    renderAt("/signup");
    expect(screen.queryByText(/practice invitation/i)).toBeNull();
  });

  it("shows the practice-invite alert when ?invite=... is present", () => {
    renderAt("/signup?invite=abc-123");
    expect(screen.getByText(/practice invitation/i)).toBeInTheDocument();
  });

  it("does NOT render any 'workplace selection' / 'select your pharmacy' copy from the legacy step-2", () => {
    renderAt("/signup");
    expect(screen.queryByText(/select your workplace/i)).toBeNull();
    expect(screen.queryByText(/select your pharmacy/i)).toBeNull();
  });
});
