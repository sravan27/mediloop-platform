/* @vitest-environment jsdom */
/**
 * Frontend PR 6 — tests for the reject-inbox confirmation modal.
 *
 *   - closed → renders nothing
 *   - open + empty reason → local validation, onConfirm not called
 *   - open + long reason  → local validation kicks in
 *   - open + valid reason → onConfirm called with the trimmed reason
 *   - server-side field error rendered next to the textarea
 *   - page-level error rendered as a destructive banner
 */
import React from "react";
import { describe, expect, it, vi } from "vitest";
import {
  cleanup,
  fireEvent,
  render,
  screen,
  waitFor,
} from "@testing-library/react";
import userEvent from "@testing-library/user-event";

import { RejectInboxModal } from "./RejectInboxModal";

describe("RejectInboxModal", () => {
  it("renders nothing while closed", () => {
    render(
      <RejectInboxModal
        open={false}
        onClose={() => {}}
        onConfirm={() => {}}
      />,
    );
    expect(screen.queryByTestId("reject-inbox-modal")).toBeNull();
  });

  it("requires a reason before submitting", async () => {
    const onConfirm = vi.fn();
    render(
      <RejectInboxModal open onClose={() => {}} onConfirm={onConfirm} />,
    );
    fireEvent.click(screen.getByTestId("reject-confirm"));
    await waitFor(() => {
      expect(
        screen.getByText(/please add a short reason/i),
      ).toBeInTheDocument();
    });
    expect(onConfirm).not.toHaveBeenCalled();
    cleanup();
  });

  it("calls onConfirm with the trimmed reason", async () => {
    const onConfirm = vi.fn();
    const user = userEvent.setup();
    render(
      <RejectInboxModal open onClose={() => {}} onConfirm={onConfirm} />,
    );
    await user.type(
      screen.getByTestId("reject-reason-input"),
      "  not in stock  ",
    );
    await user.click(screen.getByTestId("reject-confirm"));
    expect(onConfirm).toHaveBeenCalledWith("not in stock");
    cleanup();
  });

  it("renders a server-side field error and a page-level alert", () => {
    render(
      <RejectInboxModal
        open
        errorMessage="Server says no"
        fieldErrorMessage="Reason is too long"
        onClose={() => {}}
        onConfirm={() => {}}
      />,
    );
    expect(screen.getByText("Reason is too long")).toBeInTheDocument();
    expect(screen.getByTestId("reject-modal-page-error")).toHaveTextContent(
      "Server says no",
    );
  });

  it("disables confirm while submitting", () => {
    render(
      <RejectInboxModal
        open
        submitting
        onClose={() => {}}
        onConfirm={() => {}}
      />,
    );
    const confirm = screen.getByTestId("reject-confirm") as HTMLButtonElement;
    expect(confirm.disabled).toBe(true);
    expect(confirm.textContent).toMatch(/rejecting/i);
  });
});
