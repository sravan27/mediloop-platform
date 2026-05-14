/* @vitest-environment jsdom */
import React from "react";
import { describe, expect, it } from "vitest";
import { render, screen } from "@testing-library/react";

import { AvailabilityBadge } from "./AvailabilityBadge";

describe("AvailabilityBadge", () => {
  it("maps in_stock → 'In stock'", () => {
    render(<AvailabilityBadge tag="in_stock" />);
    expect(screen.getByText("In stock")).toBeInTheDocument();
  });

  it("maps partially_available → 'Insufficient stock'", () => {
    render(<AvailabilityBadge tag="partially_available" />);
    expect(screen.getByText("Insufficient stock")).toBeInTheDocument();
  });

  it("maps out_of_stock → 'Unavailable'", () => {
    render(<AvailabilityBadge tag="out_of_stock" />);
    expect(screen.getByText("Unavailable")).toBeInTheDocument();
  });

  it("maps discontinued_or_unavailable → 'Discontinued'", () => {
    render(<AvailabilityBadge tag="discontinued_or_unavailable" />);
    expect(screen.getByText("Discontinued")).toBeInTheDocument();
  });

  it("maps under_order → 'Under order'", () => {
    render(<AvailabilityBadge tag="under_order" />);
    expect(screen.getByText("Under order")).toBeInTheDocument();
  });

  it("maps generic_available → 'Generic available'", () => {
    render(<AvailabilityBadge tag="generic_available" />);
    expect(screen.getByText("Generic available")).toBeInTheDocument();
  });

  it("exposes the raw tag via data-availability", () => {
    const { container } = render(<AvailabilityBadge tag="in_stock" />);
    expect(
      container.querySelector("[data-availability='in_stock']"),
    ).not.toBeNull();
  });

  it("renders unknown tags verbatim (forward-compat)", () => {
    render(<AvailabilityBadge tag="future_tag_x" />);
    expect(screen.getByText("future_tag_x")).toBeInTheDocument();
  });
});
