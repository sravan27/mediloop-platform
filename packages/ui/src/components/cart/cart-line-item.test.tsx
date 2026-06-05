import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it, vi } from "vitest";

import { CartLineItem } from "./cart-line-item";

describe("CartLineItem", () => {
  it("renders product line with quantity controls", async () => {
    const user = userEvent.setup();
    const onUpdateQuantity = vi.fn();
    const onRemoveItem = vi.fn();

    render(
      <CartLineItem
        item={{
          id: "line-1",
          name: "Vitamin C 1000mg",
          price: 9.99,
          quantity: 2,
          category: "Wellness",
        }}
        onUpdateQuantity={onUpdateQuantity}
        onRemoveItem={onRemoveItem}
      />,
    );

    expect(screen.getByText("Vitamin C 1000mg")).toBeTruthy();
    expect(screen.getByText("Wellness")).toBeTruthy();
    expect(screen.getByText("€9.99")).toBeTruthy();
    expect(screen.getByText("2")).toBeTruthy();

    await user.click(screen.getByRole("button", { name: "Increase quantity" }));
    expect(onUpdateQuantity).toHaveBeenCalledWith("line-1", 3);
  });
});
