/* @vitest-environment jsdom */
import { describe, expect, it } from "vitest";
import { render, screen } from "@testing-library/react";
import { PharmacyOrderKindBadge } from "./PharmacyOrderKindBadge";

describe("PharmacyOrderKindBadge", () => {
  it("renders refill badge", () => {
    render(<PharmacyOrderKindBadge refillRequestId="refill-1" />);
    expect(screen.getByTestId("pharmacy-order-kind-refill")).toHaveTextContent(
      "Refill",
    );
  });

  it("renders first prescription badge", () => {
    render(<PharmacyOrderKindBadge refillRequestId={null} />);
    expect(screen.getByTestId("pharmacy-order-kind-first")).toHaveTextContent(
      "First prescription",
    );
  });
});
