import type { CatalogPresentationModel } from "@mediloop/catalog-ui";
import type { PharmacyMedicationCatalogItem } from "@/services/pharmacyMedicationCatalogApi";

export function mapMedicationCatalogItemToPresentation(
  item: PharmacyMedicationCatalogItem,
): CatalogPresentationModel {
  const subtitleParts = [
    item.activeSubstance ?? item.genericName,
    item.strength,
  ].filter(Boolean);

  const badges: CatalogPresentationModel["badges"] = [];
  if (item.sourceSystem) {
    badges.push({ id: "source", label: item.sourceSystem, tone: "muted" });
  }
  if (item.dosageForm) {
    badges.push({ id: "dosage-form", label: item.dosageForm, tone: "muted" });
  }
  if (item.atcCode) {
    badges.push({ id: "atc", label: item.atcCode, tone: "muted" });
  }
  if (item.country) {
    badges.push({ id: "country", label: item.country, tone: "muted" });
  }

  const regulatoryBadges: CatalogPresentationModel["regulatoryBadges"] = [];
  if (item.prescriptionRequired) {
    regulatoryBadges.push({
      id: "rx",
      label: "Prescription required",
      tone: "warning",
    });
  }
  if (item.securedPrescriptionRequired) {
    regulatoryBadges.push({
      id: "secured",
      label: "Secured prescription",
      tone: "destructive",
    });
  }
  if (item.controlledSubstanceFlag) {
    regulatoryBadges.push({
      id: "controlled",
      label: "Controlled",
      tone: "warning",
    });
  }
  if (item.isOtc) {
    regulatoryBadges.push({ id: "otc", label: "OTC", tone: "success" });
  }
  if (item.isParapharmacy) {
    regulatoryBadges.push({
      id: "parapharmacy",
      label: "Parapharmacy",
      tone: "muted",
    });
  }
  if (item.isMarketplaceEligible) {
    regulatoryBadges.push({
      id: "marketplace-eligible",
      label: "Marketplace eligible",
      tone: "success",
    });
  } else if (item.marketplaceBlockReason) {
    regulatoryBadges.push({
      id: "marketplace-blocked",
      label: `Marketplace blocked (${item.marketplaceBlockReason})`,
      tone: "destructive",
    });
  }

  return {
    id: item.medicationCatalogId,
    title: item.normalizedDisplayName || item.brandName || item.code,
    subtitle: subtitleParts.length > 0 ? subtitleParts.join(" · ") : undefined,
    description: `${item.codeSystem}:${item.code}`,
    category: item.sourceSystem ?? "Medication catalog",
    brand: item.brandName ?? undefined,
    badges,
    priceLabel: null,
    regulatoryBadges: regulatoryBadges.length > 0 ? regulatoryBadges : undefined,
    metadata: {
      Code: `${item.codeSystem}:${item.code}`,
      ...(item.routeOfAdministration
        ? { Route: item.routeOfAdministration }
        : {}),
      ...(item.marketingAuthorizationStatus
        ? { Authorization: item.marketingAuthorizationStatus }
        : {}),
    },
  };
}

export function medicationCatalogItemKey(item: PharmacyMedicationCatalogItem): string {
  return `${item.medicationCatalogId}:${item.codeSystem}:${item.code}`;
}
