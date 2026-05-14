/* @vitest-environment jsdom */
/**
 * Frontend PR 1 — render tests for the prescription status badge.
 *
 * We assert:
 *   - known statuses map to a stable visible label
 *   - the rendered DOM carries `data-status` so future analytics /
 *     e2e selectors don't drift
 *   - unknown statuses render the raw string (forward-compat with new
 *     backend statuses, instead of blowing up)
 */
import React from "react";
import { describe, expect, it } from "vitest";
import { render, screen } from "@testing-library/react";

import { PrescriptionStatusBadge } from "./PrescriptionStatusBadge";

describe("PrescriptionStatusBadge", () => {
  it("renders 'Signed' for status=signed", () => {
    render(<PrescriptionStatusBadge status="signed" />);
    expect(screen.getByText("Signed")).toBeInTheDocument();
  });

  it("renders 'Cancelled' for status=cancelled", () => {
    render(<PrescriptionStatusBadge status="cancelled" />);
    expect(screen.getByText("Cancelled")).toBeInTheDocument();
  });

  it("exposes the raw status as a data attribute", () => {
    const { container } = render(<PrescriptionStatusBadge status="active" />);
    expect(container.querySelector("[data-status='active']")).not.toBeNull();
  });

  it("renders the raw value for unknown statuses (no crash)", () => {
    render(<PrescriptionStatusBadge status="future_status_x" />);
    expect(screen.getByText("future_status_x")).toBeInTheDocument();
  });
});
