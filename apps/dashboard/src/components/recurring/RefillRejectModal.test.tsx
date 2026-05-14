/* @vitest-environment jsdom */
/**
 * Frontend PR 8 — `RefillRejectModal` tests.
 *
 * Pins the safety contract:
 *   - reason is required before submit
 *   - server-side `missing_rejection_reason` field-error is rendered
 *     next to the textarea, not as a generic banner
 *   - generic server errors render in the page-level error banner
 *   - keep wording neutral — no "non-compliant" / "missed medication"
 *     / "alarm" copy
 */
import { beforeEach, describe, expect, it, vi, afterEach } from "vitest";
import {
  cleanup,
  fireEvent,
  render,
  screen,
  waitFor,
} from "@testing-library/react";

import { RefillRejectModal } from "./RefillRejectModal";

beforeEach(() => {
  cleanup();
});
afterEach(() => {
  cleanup();
});

describe("RefillRejectModal", () => {
  it("requires a non-empty reason before calling onConfirm", async () => {
    const onConfirm = vi.fn();
    render(
      <RefillRejectModal
        open
        onClose={() => {}}
        onConfirm={onConfirm}
      />,
    );
    fireEvent.click(screen.getByTestId("refill-reject-confirm"));
    await waitFor(() => {
      expect(
        screen.getByTestId("rejection-reason-error").textContent ?? "",
      ).toMatch(/clinical reason/i);
    });
    expect(onConfirm).not.toHaveBeenCalled();
  });

  it("submits the trimmed reason", async () => {
    const onConfirm = vi.fn();
    render(
      <RefillRejectModal
        open
        onClose={() => {}}
        onConfirm={onConfirm}
      />,
    );
    fireEvent.change(screen.getByTestId("rejection-reason"), {
      target: { value: "  follow-up consult needed  " },
    });
    fireEvent.click(screen.getByTestId("refill-reject-confirm"));
    await waitFor(() => {
      expect(onConfirm).toHaveBeenCalledWith("follow-up consult needed");
    });
  });

  it("renders server-side reasonFieldError next to the textarea", () => {
    render(
      <RefillRejectModal
        open
        reasonFieldError="Server says reason is too short."
        onClose={() => {}}
        onConfirm={vi.fn()}
      />,
    );
    expect(screen.getByTestId("rejection-reason-error").textContent ?? "")
      .toContain("Server says reason is too short.");
  });

  it("renders a generic server error in the page-level banner", () => {
    render(
      <RefillRejectModal
        open
        errorMessage="The refill could not be rejected — backend conflict."
        onClose={() => {}}
        onConfirm={vi.fn()}
      />,
    );
    expect(screen.getByTestId("refill-reject-error").textContent ?? "")
      .toMatch(/backend conflict/i);
  });

  it("uses neutral, non-accusatory copy", () => {
    render(
      <RefillRejectModal
        open
        onClose={() => {}}
        onConfirm={vi.fn()}
      />,
    );
    const body = document.body.textContent ?? "";
    expect(body).not.toMatch(/non[- ]compliant/i);
    expect(body).not.toMatch(/missed medication/i);
    expect(body).not.toMatch(/bad patient/i);
    expect(body).not.toMatch(/alarm/i);
  });

  it("disables Cancel when submitting", () => {
    render(
      <RefillRejectModal
        open
        submitting
        onClose={() => {}}
        onConfirm={vi.fn()}
      />,
    );
    const cancel = screen.getByText("Keep request open") as HTMLButtonElement;
    expect(cancel.disabled).toBe(true);
    const confirm = screen.getByTestId("refill-reject-confirm") as HTMLButtonElement;
    expect(confirm.disabled).toBe(true);
    expect(confirm.textContent ?? "").toMatch(/rejecting/i);
  });
});
