import { describe, expect, it } from "vitest";
import {
  applySearchBoostOrdering,
  sponsoredLabelForCatalogProduct,
} from "./marketplaceAds";

describe("marketplaceAds safety helpers", () => {
  const publicCatalog = [
    { id: "eligible-1", name: "Vitamin C" },
    { id: "eligible-2", name: "Omega-3" },
  ];

  it("does not inject ineligible listings into boosted search results", () => {
    const ineligibleListingId = "blocked-rx-listing";
    const boosted = applySearchBoostOrdering(
      publicCatalog,
      [ineligibleListingId, "eligible-2"],
      "omega",
    );

    expect(boosted.map((item) => item.id)).toEqual(["eligible-2", "eligible-1"]);
    expect(boosted.some((item) => item.id === ineligibleListingId)).toBe(false);
  });

  it("leaves category/search catalog order unchanged when only ineligible ids are sponsored", () => {
    const unchanged = applySearchBoostOrdering(
      publicCatalog,
      ["blocked-rx-listing"],
      "vitamin",
    );
    expect(unchanged.map((item) => item.id)).toEqual(["eligible-1", "eligible-2"]);
  });

  it("only exposes sponsored labels for products rendered from the public catalog", () => {
    const labels = new Map<string, "Sponsored">([
      ["blocked-rx-listing", "Sponsored"],
      ["eligible-1", "Sponsored"],
    ]);

    expect(sponsoredLabelForCatalogProduct("eligible-1", labels)).toBe("Sponsored");
    expect(sponsoredLabelForCatalogProduct("eligible-2", labels)).toBeUndefined();

    for (const product of publicCatalog) {
      const label = sponsoredLabelForCatalogProduct(product.id, labels);
      if (product.id === "eligible-1") {
        expect(label).toBe("Sponsored");
      } else {
        expect(label).toBeUndefined();
      }
    }
  });
});
