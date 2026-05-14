/* @vitest-environment jsdom */
/**
 * Frontend PR 4 — tests for the cancel-draft confirmation modal.
 *
 *   - clicking Cancel without a reason surfaces a local error
 *     and does NOT call onConfirm
 *   - submitting with a reason calls onConfirm with the trimmed text
 *   - a server-side errorMessage prop renders inline
 *   - the modal does not show "Cancel draft" when closed
 */
import React from "react";
import { describe, expect, it, vi } from "vitest";
import { render, screen, fireEvent, waitFor } from "@testing-library/react";

import { CancelDraftModal } from "./CancelDraftModal";

describe("CancelDraftModal", () => {
  it("does not render its content while closed", () => {
    render(
      <CancelDraftModal open={false} onClose={() => {}} onConfirm={() => {}} />,
    );
    expect(screen.queryByTestId("cancel-draft-modal")).toBeNull();
  });

  it("blocks confirm when the reason field is empty", async () => {
    const onConfirm = vi.fn();
    render(
      <CancelDraftModal open onClose={() => {}} onConfirm={onConfirm} />,
    );
    fireEvent.click(screen.getByRole("button", { name: "Cancel draft" }));
    await waitFor(() => {
      expect(
        document.querySelector("[data-error-field=cancellationReason]"),
      ).not.toBeNull();
    });
    expect(onConfirm).not.toHaveBeenCalled();
  });

  it("calls onConfirm with the trimmed reason when provided", async () => {
    const onConfirm = vi.fn().mockResolvedValue(undefined);
    render(
      <CancelDraftModal open onClose={() => {}} onConfirm={onConfirm} />,
    );
    fireEvent.change(screen.getByLabelText(/Reason for cancelling/i), {
      target: { value: "  switched to a different medication  " },
    });
    fireEvent.click(screen.getByRole("button", { name: "Cancel draft" }));
    await waitFor(() => {
      expect(onConfirm).toHaveBeenCalledWith(
        "switched to a different medication",
      );
    });
  });

  it("renders the server error message when provided", () => {
    render(
      <CancelDraftModal
        open
        onClose={() => {}}
        onConfirm={() => {}}
        errorMessage="This prescription has already moved past the draft stage and can no longer be edited."
      />,
    );
    expect(
      screen.getByText(/past the draft stage/i),
    ).toBeInTheDocument();
  });
});
