import { describe, expect, it } from "vitest";
import { safeMarketplaceReturnTo } from "./safeReturnTo";

describe("safeMarketplaceReturnTo", () => {
  it("allows marketplace product paths", () => {
    expect(safeMarketplaceReturnTo("/products")).toBe("/products");
    expect(safeMarketplaceReturnTo("/products/abc-123")).toBe("/products/abc-123");
  });

  it("allows account and cart", () => {
    expect(safeMarketplaceReturnTo("/account")).toBe("/account");
    expect(safeMarketplaceReturnTo("/cart")).toBe("/cart");
  });

  it("rejects external URLs", () => {
    expect(safeMarketplaceReturnTo("https://evil.com")).toBe("/products");
    expect(safeMarketplaceReturnTo("//evil.com")).toBe("/products");
  });

  it("rejects javascript URLs", () => {
    expect(safeMarketplaceReturnTo("javascript:alert(1)")).toBe("/products");
  });

  it("uses custom fallback", () => {
    expect(safeMarketplaceReturnTo("https://evil.com", "/cart")).toBe("/cart");
  });
});
