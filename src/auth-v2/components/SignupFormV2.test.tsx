/* @vitest-environment jsdom */
/**
 * Slice 9-followup — `SignupFormV2` tests.
 *
 * The point of this rewrite is that Slice 9a's `workplaceKind` toggle
 * now actually reaches the registration call. The two things we need
 * to lock down here are:
 *   1. The form is a real two-step (email → fields) UI: typing email
 *      and clicking Continue must mount `SignupFieldsV2` with that
 *      email pre-filled. The Back button must take you back to step 1
 *      with the email preserved.
 *   2. There is no longer any "step 2 workplace selection" path — the
 *      old `WorkplaceSelection` was a Supabase-backed dead branch.
 *
 * `SignupFieldsV2` is mocked because we already cover its
 * `workplaceKind` forwarding in
 * `usePasswordSignupV2.workplaceKind.test.tsx`. What we want to pin
 * here is the parent contract.
 */
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";

const toastMock = vi.fn();
const signupFieldsSpy = vi.fn();

vi.mock("@/hooks/use-toast", () => ({
  useToast: () => ({ toast: toastMock }),
}));

vi.mock("./SignupFieldsV2", () => ({
  SignupFieldsV2: (props: {
    email: string;
    onSuccess: () => void;
    onBack: () => void;
  }) => {
    signupFieldsSpy(props);
    return (
      <div data-testid="signup-fields-v2">
        <span data-testid="signup-fields-email">{props.email}</span>
        <button type="button" onClick={props.onBack}>
          fields-back
        </button>
        <button type="button" onClick={props.onSuccess}>
          fields-success
        </button>
      </div>
    );
  },
}));

vi.mock("./OAuthButtonsV2", () => ({
  OAuthButtonsV2: () => <div data-testid="oauth-buttons">oauth</div>,
}));

import { SignupFormV2 } from "./SignupFormV2";

describe("SignupFormV2 (Slice 9-followup)", () => {
  beforeEach(() => {
    toastMock.mockReset();
    signupFieldsSpy.mockReset();
  });

  afterEach(() => {
    vi.restoreAllMocks();
  });

  it("renders the email step + OAuth buttons before any email is entered", () => {
    render(<SignupFormV2 />);
    expect(screen.getByLabelText(/^email$/i)).toBeInTheDocument();
    expect(
      screen.getByRole("button", { name: /continue with email/i }),
    ).toBeInTheDocument();
    expect(screen.getByTestId("oauth-buttons")).toBeInTheDocument();
    // Step 2 must NOT be rendered yet — that was the bug pre-rewrite.
    expect(screen.queryByTestId("signup-fields-v2")).toBeNull();
  });

  it("entering an email + Continue mounts SignupFieldsV2 with the email pre-filled", async () => {
    render(<SignupFormV2 />);

    await userEvent.type(screen.getByLabelText(/^email$/i), "doc@test.com");
    await userEvent.click(
      screen.getByRole("button", { name: /continue with email/i }),
    );

    const fields = await screen.findByTestId("signup-fields-v2");
    expect(fields).toBeInTheDocument();
    expect(screen.getByTestId("signup-fields-email").textContent).toBe(
      "doc@test.com",
    );
    // OAuth + email input gone now.
    expect(screen.queryByTestId("oauth-buttons")).toBeNull();
    expect(screen.queryByLabelText(/^email$/i)).toBeNull();
  });

  it("Back from the fields step returns to the email step with the email preserved", async () => {
    render(<SignupFormV2 />);

    await userEvent.type(screen.getByLabelText(/^email$/i), "doc@test.com");
    await userEvent.click(
      screen.getByRole("button", { name: /continue with email/i }),
    );
    await screen.findByTestId("signup-fields-v2");

    // The wrapper renders its own "Back to email" button, plus the mock
    // exposes a "fields-back" button that calls onBack. Click the wrapper's.
    await userEvent.click(
      screen.getByRole("button", { name: /back to email/i }),
    );

    // Back at step 1, with email preserved.
    const emailInput = screen.getByLabelText(/^email$/i) as HTMLInputElement;
    expect(emailInput).toBeInTheDocument();
    expect(emailInput.value).toBe("doc@test.com");
  });

  it("submitting the email step with no email shows a destructive toast and stays on step 1", async () => {
    render(<SignupFormV2 />);

    // We bypass the browser's native required-field block by submitting
    // through the form's submit pathway via the button while the input
    // is empty — userEvent will trigger native validation though, so
    // we instead clear and call submit on the form directly.
    const form = screen.getByLabelText(/^email$/i).closest("form");
    expect(form).not.toBeNull();
    // Trigger the submit handler directly so we don't hit native
    // `required` validation.
    form!.dispatchEvent(new Event("submit", { cancelable: true, bubbles: true }));

    // Still on step 1 — toast should have been called with destructive variant.
    expect(toastMock).toHaveBeenCalledWith(
      expect.objectContaining({ variant: "destructive" }),
    );
    expect(screen.queryByTestId("signup-fields-v2")).toBeNull();
  });

  it("trims whitespace around the email before forwarding to SignupFieldsV2", async () => {
    render(<SignupFormV2 />);

    await userEvent.type(
      screen.getByLabelText(/^email$/i),
      "   spaced@test.com   ",
    );
    await userEvent.click(
      screen.getByRole("button", { name: /continue with email/i }),
    );

    expect(screen.getByTestId("signup-fields-email").textContent).toBe(
      "spaced@test.com",
    );
  });

  it("calls onSuccess when SignupFieldsV2 reports a successful registration", async () => {
    const onSuccess = vi.fn();
    render(<SignupFormV2 onSuccess={onSuccess} />);

    await userEvent.type(screen.getByLabelText(/^email$/i), "doc@test.com");
    await userEvent.click(
      screen.getByRole("button", { name: /continue with email/i }),
    );
    await screen.findByTestId("signup-fields-v2");

    // The mock exposes a button that calls the `onSuccess` prop.
    await userEvent.click(
      screen.getByRole("button", { name: /^fields-success$/ }),
    );
    expect(onSuccess).toHaveBeenCalledTimes(1);
  });
});
