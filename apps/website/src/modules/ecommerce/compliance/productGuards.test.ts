import { describe, expect, it } from "vitest";
import {
  canProductBeAddedToCart,
  canProductBePubliclyListed,
} from "./productGuards";
import { DEFAULT_PATIENT_BUYER } from "../product-catalog/catalogCompliance";

describe("public marketplace regulated medicines", () => {
  it("does not list prescription-required products", () => {
    expect(
      canProductBePubliclyListed({
        visibility: "public_marketplace",
        regulationType: "prescription_required",
        marketplaceDisplayMode: "reference_only",
      }),
    ).toBe(false);
  });

  it("does not list secured prescription products", () => {
    expect(
      canProductBePubliclyListed({
        visibility: "public_marketplace",
        regulationType: "secured_prescription_required",
      }),
    ).toBe(false);
  });

  it("blocks add-to-cart for prescription products", () => {
    expect(
      canProductBeAddedToCart(
        {
          visibility: "public_marketplace",
          regulationType: "prescription_required",
        },
        DEFAULT_PATIENT_BUYER,
      ),
    ).toBe(false);
  });

  it("allows OTC wellness listing and cart", () => {
    const input = {
      visibility: "public_marketplace" as const,
      regulationType: "wellness" as const,
      marketplaceDisplayMode: "purchasable" as const,
    };
    expect(canProductBePubliclyListed(input)).toBe(true);
    expect(canProductBeAddedToCart(input, DEFAULT_PATIENT_BUYER)).toBe(true);
  });
});
