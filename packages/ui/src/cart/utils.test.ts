import { describe, expect, it } from "vitest";

import { getShoppingCartCount, getShoppingCartTotal, toShoppingCartLine } from "./utils";

describe("cart utils", () => {
  it("totals quantity lines and maps legacy rows", () => {
    const lines = [
      toShoppingCartLine({
        id: "1",
        name: "Vitamin C",
        price: 9.99,
        quantity: 2,
        image_url: "https://example.com/vitamin-c.jpg",
      }),
    ];

    expect(getShoppingCartTotal(lines)).toBe(19.98);
    expect(getShoppingCartCount(lines)).toBe(2);
    expect(lines[0]?.imageUrl).toBe("https://example.com/vitamin-c.jpg");
  });
});
