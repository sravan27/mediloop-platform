import { describe, expect, it } from "vitest";
import {
  buildMedicationCatalogFacetParams,
  buildMedicationCatalogSearchParams,
  medicationCatalogHasActiveFilters,
} from "./medicationCatalogBrowseLogic";

describe("medicationCatalogBrowseLogic", () => {
  it("maps catalogSubcategory to search params without segment", () => {
    const params = buildMedicationCatalogSearchParams(
      {
        catalogSegment: "pharmacy",
        catalogSubcategory: "prescription_medications",
      },
      "name",
      "asc",
      1,
      20,
    );
    expect(params.catalogSubcategory).toBe("prescription_medications");
    expect(params.catalogSegment).toBeUndefined();
  });

  it("facet params exclude category selection", () => {
    const params = buildMedicationCatalogFacetParams({
      catalogSegment: "parapharmacy",
      catalogSubcategory: "skincare",
      country: "FR",
    });
    expect(params.catalogSegment).toBeUndefined();
    expect(params.catalogSubcategory).toBeUndefined();
    expect(params.country).toBe("FR");
  });

  it("detects active subcategory filter", () => {
    expect(
      medicationCatalogHasActiveFilters({
        catalogSubcategory: "chronic_care",
      }),
    ).toBe(true);
  });
});
