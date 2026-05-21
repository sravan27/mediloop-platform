import { describe, expect, it } from "vitest";
import { mapMedicationCatalogItemToPresentation } from "./medicationCatalogPresentationAdapter";
import type { PharmacyMedicationCatalogItem } from "@/services/pharmacyMedicationCatalogApi";

const sample: PharmacyMedicationCatalogItem = {
  medicationCatalogId: "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa",
  code: "3400930000000",
  codeSystem: "CIP13",
  sourceSystem: "BDPM",
  normalizedDisplayName: "Doliprane 500 mg",
  brandName: "Doliprane",
  genericName: "Paracetamol",
  activeSubstance: "PARACETAMOL",
  strength: "500 mg",
  dosageForm: "comprimé",
  routeOfAdministration: "oral",
  packageUnitCount: 16,
  packageUnitType: "tablet",
  atcCode: "N02BE01",
  prescriptionRequired: true,
  securedPrescriptionRequired: false,
  controlledSubstanceFlag: false,
  isOtc: false,
  isParapharmacy: false,
  isMarketplaceEligible: false,
  marketplaceBlockReason: "prescription_required",
  marketingAuthorizationStatus: "authorized",
  country: "FR",
  language: "fr",
};

describe("mapMedicationCatalogItemToPresentation", () => {
  it("maps medication rows without marketplace price", () => {
    const presentation = mapMedicationCatalogItemToPresentation(sample);
    expect(presentation.title).toBe("Doliprane 500 mg");
    expect(presentation.subtitle).toContain("PARACETAMOL");
    expect(presentation.priceLabel).toBeNull();
  });

  it("maps source and regulatory badges", () => {
    const presentation = mapMedicationCatalogItemToPresentation({
      ...sample,
      securedPrescriptionRequired: true,
      controlledSubstanceFlag: true,
    });
    expect(presentation.badges?.some((badge) => badge.label === "BDPM")).toBe(true);
    expect(presentation.regulatoryBadges?.map((badge) => badge.label)).toEqual(
      expect.arrayContaining([
        "Prescription required",
        "Secured prescription",
        "Controlled",
      ]),
    );
  });
});
