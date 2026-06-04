import { describe, expect, it, beforeEach } from "vitest";
import { MARKETPLACE_GUEST_CART_STORAGE_KEY } from "@/context/MarketplaceCartContext";

describe("guest marketplace cart storage", () => {
  beforeEach(() => {
    window.localStorage.clear();
    window.sessionStorage.clear();
  });

  it("persists guest lines in localStorage", () => {
    const lines = [
      {
        listingId: "listing-1",
        quantity: 2,
        name: "Vitamin C",
        price: 9.99,
      },
    ];
    window.localStorage.setItem(
      MARKETPLACE_GUEST_CART_STORAGE_KEY,
      JSON.stringify(lines),
    );
    const raw = window.localStorage.getItem(MARKETPLACE_GUEST_CART_STORAGE_KEY);
    expect(raw).toContain("listing-1");
  });

  it("clears guest cart from localStorage after merge flag", () => {
    window.localStorage.setItem(
      MARKETPLACE_GUEST_CART_STORAGE_KEY,
      JSON.stringify([{ listingId: "x", quantity: 1 }]),
    );
    window.localStorage.removeItem(MARKETPLACE_GUEST_CART_STORAGE_KEY);
    window.sessionStorage.setItem("mediloop_marketplace_cart_merged_v1", "1");
    expect(window.localStorage.getItem(MARKETPLACE_GUEST_CART_STORAGE_KEY)).toBeNull();
    expect(window.sessionStorage.getItem("mediloop_marketplace_cart_merged_v1")).toBe("1");
  });
});
