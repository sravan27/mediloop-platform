import { describe, expect, it } from "vitest";
import {
  buildMedicationCatalogFacetParams,
  buildMedicationCatalogSearchParams,
  medicationCatalogHasActiveFilters,
} from "./medicationCatalogBrowseLogic";

describe("medicationCatalogBrowseLogic", () => {
  it("maps catalogSegment to search params", () => {
    const params = buildMedicationCatalogSearchParams(
      { catalogSegment: "parapharmacy", search: "vitamin" },
      "name",
      "asc",
      1,
      20,
    );
    expect(params.catalogSegment).toBe("parapharmacy");
    expect(params.search).toBe("vitamin");
  });

  it("facet params exclude catalogSegment", () => {
    const params = buildMedicationCatalogFacetParams({
      catalogSegment: "pharmacy",
      country: "FR",
    });
    expect(params.catalogSegment).toBeUndefined();
    expect(params.country).toBe("FR");
  });

  it("detects active catalog segment filter", () => {
    expect(
      medicationCatalogHasActiveFilters({ catalogSegment: "pharmacy" }),
    ).toBe(true);
  });
});
