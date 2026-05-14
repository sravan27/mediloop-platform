/* @vitest-environment jsdom */
/**
 * Frontend PR 5 — tests for the sign-confirmation modal.
 *
 *   - closed → renders nothing visible
 *   - open + flag off → shows the "Mediloop signature only" note
 *   - open + flag on  → hides the note (no "official submission" copy)
 *   - NEVER renders a QR (or canvas / img tagged as a QR) in either mode
 *   - error message renders when supplied
 *   - clicking confirm calls `onConfirm`; clicking cancel calls `onClose`
 */
import React from "react";
import { describe, expect, it, vi } from "vitest";
import {
  cleanup,
  fireEvent,
  render,
  screen,
} from "@testing-library/react";

import { SignConfirmationModal } from "./SignConfirmationModal";

function hasFakeQr(): boolean {
  // Defensive sweep — fail loud if anyone wires a QR component into
  // the sign modal in the future.
  const textHits = screen.queryAllByText(/qr/i);
  if (textHits.length > 0) return true;
  const dataHits = document.querySelectorAll<HTMLElement>(
    "[data-testid*=qr], [aria-label*='QR'], canvas, svg[data-qr]",
  );
  return dataHits.length > 0;
}

describe("SignConfirmationModal", () => {
  it("renders nothing while closed", () => {
    render(
      <SignConfirmationModal
        open={false}
        onClose={() => {}}
        onConfirm={() => {}}
      />,
    );
    expect(screen.queryByTestId("sign-confirmation-modal")).toBeNull();
  });

  it("shows the 'not enabled yet' note when the official flag is OFF", () => {
    render(
      <SignConfirmationModal
        open
        onClose={() => {}}
        onConfirm={() => {}}
        officialSubmissionEnabled={false}
      />,
    );
    expect(
      screen.getByTestId("official-submission-note"),
    ).toBeInTheDocument();
    expect(
      screen.getByText(/official prescription submission is not enabled yet/i),
    ).toBeInTheDocument();
    expect(hasFakeQr()).toBe(false);
    cleanup();
  });

  it("hides the disclosure when the official flag is ON, and still never renders a QR", () => {
    render(
      <SignConfirmationModal
        open
        onClose={() => {}}
        onConfirm={() => {}}
        officialSubmissionEnabled={true}
      />,
    );
    expect(
      screen.queryByTestId("official-submission-note"),
    ).toBeNull();
    expect(
      screen.queryByText(/official prescription submission is not enabled yet/i),
    ).toBeNull();
    expect(hasFakeQr()).toBe(false);
  });

  it("renders the error message and lets cancel/confirm fire", () => {
    const onConfirm = vi.fn();
    const onClose = vi.fn();
    render(
      <SignConfirmationModal
        open
        errorMessage="Server says no"
        onClose={onClose}
        onConfirm={onConfirm}
      />,
    );
    expect(screen.getByTestId("sign-modal-error")).toHaveTextContent(
      "Server says no",
    );

    fireEvent.click(screen.getByTestId("sign-confirm"));
    expect(onConfirm).toHaveBeenCalledTimes(1);

    fireEvent.click(screen.getByRole("button", { name: /cancel/i }));
    expect(onClose).toHaveBeenCalled();
  });

  it("disables the confirm button while submitting", () => {
    render(
      <SignConfirmationModal
        open
        submitting
        onClose={() => {}}
        onConfirm={() => {}}
      />,
    );
    const confirm = screen.getByTestId("sign-confirm") as HTMLButtonElement;
    expect(confirm.disabled).toBe(true);
    expect(confirm.textContent).toMatch(/signing/i);
  });
});
