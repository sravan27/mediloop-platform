import { describe, expect, it } from "vitest";
import {
  buildCatalogFieldVariants,
  mapCatalogItemToPrescriptionDraft,
} from "./catalogItemToPrescriptionDraft";
import type { PharmacyMedicationCatalogItem } from "@/services/pharmacyMedicationCatalogApi";

function sampleItem(
  overrides: Partial<PharmacyMedicationCatalogItem> = {},
): PharmacyMedicationCatalogItem {
  return {
    medicationCatalogId: "cat-1",
    code: "3400930000000",
    codeSystem: "CIP13",
    sourceSystem: "BDPM",
    normalizedDisplayName: "Doliprane 500 mg",
    brandName: "Doliprane",
    genericName: null,
    activeSubstance: "PARACETAMOL",
    strength: "500 mg",
    dosageForm: "comprimé",
    routeOfAdministration: "oral",
    packageUnitCount: 16,
    packageUnitType: "comprimé",
    atcCode: null,
    prescriptionRequired: true,
    securedPrescriptionRequired: false,
    controlledSubstanceFlag: false,
    isOtc: false,
    isParapharmacy: false,
    isMarketplaceEligible: false,
    marketplaceBlockReason: null,
    marketingAuthorizationStatus: null,
    country: "FR",
    language: null,
    prescribingHint: null,
    ...overrides,
  };
}

describe("mapCatalogItemToPrescriptionDraft", () => {
  it("fills code, name, quantity, and unit from catalog row", () => {
    const draft = mapCatalogItemToPrescriptionDraft(sampleItem());
    expect(draft.medicationCode).toBe("3400930000000");
    expect(draft.medicationCodeSystem).toBe("CIP13");
    expect(draft.medicationName).toContain("Doliprane");
    expect(draft.prescribedQuantity).toBe("16");
    expect(draft.unit).toBe("tablet");
  });

  it("exposes catalog posology hint without copying into structured free-text", () => {
    const draft = mapCatalogItemToPrescriptionDraft(
      sampleItem({
        prescribingHint:
          "Voie orale. Avaler avec un verre d'eau.",
      }),
    );
    expect(draft.prescribingHint).toContain("Voie orale");
    expect(draft.structured.freeTextInstructions).toBe("");
  });
});

describe("buildCatalogFieldVariants", () => {
  it("collects strength and pack variants from sibling search rows", () => {
    const selected = sampleItem({ strength: "500 mg", packageUnitCount: 16 });
    const sibling = sampleItem({
      medicationCatalogId: "cat-2",
      code: "3400930000001",
      strength: "1000 mg",
      packageUnitCount: 8,
    });
    const variants = buildCatalogFieldVariants(selected, [selected, sibling]);
    expect(variants.strengths).toEqual(["500 mg", "1000 mg"]);
    expect(variants.units.length).toBe(2);
  });
});
