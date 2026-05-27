import type { CatalogPresentationModel } from "@mediloop/catalog-ui";
import { complianceStatusLabel } from "@/services/pharmacyMarketplaceApi";
import type { ApiPharmacyMarketplaceProduct } from "@/services/pharmacyMarketplaceProductsApi";
import type { MarketplaceComplianceStatus } from "@/services/pharmacyMarketplaceApi";

const REGULATION_LABELS: Record<string, string> = {
  otc: "OTC",
  parapharmacy: "Parapharmacy",
  wellness: "Wellness",
  medical_device: "Medical device",
  wearable: "Wearable",
  cosmetic: "Cosmetic",
  fitness: "Fitness",
  supplement: "Supplement",
  other: "Other",
};

export function marketplaceProductItemKey(item: ApiPharmacyMarketplaceProduct): string {
  return item.stockItemId;
}

export function mapMarketplaceProductToPresentation(
  item: ApiPharmacyMarketplaceProduct,
): CatalogPresentationModel {
  const badges: CatalogPresentationModel["badges"] = [];

  if (item.isLowStock) {
    badges.push({ id: "low-stock", label: "Low stock", tone: "warning" });
  }

  if (item.isPubliclyVisible) {
    badges.push({ id: "visible", label: "Public", tone: "success" });
  } else {
    badges.push({ id: "hidden", label: "Hidden", tone: "muted" });
  }

  if (item.regulatoryType) {
    badges.push({
      id: "regulation",
      label: REGULATION_LABELS[item.regulatoryType] ?? item.regulatoryType,
      tone: "muted",
    });
  }

  if (item.categoryLabel) {
    badges.push({ id: "category", label: item.categoryLabel, tone: "muted" });
  }

  if (item.complianceStatus && item.complianceStatus !== "eligible") {
    badges.push({
      id: "compliance",
      label: complianceStatusLabel(item.complianceStatus as MarketplaceComplianceStatus),
      tone: "warning",
    });
  }

  const stockLabel =
    item.quantityAvailable <= 0
      ? "Out of stock"
      : `${item.quantityAvailable} in stock`;

  const priceLabel =
    item.publicPrice != null
      ? `€${item.publicPrice}`
      : item.salePrice != null
        ? `€${item.salePrice.toFixed(2)}`
        : null;

  return {
    id: item.stockItemId,
    title: item.publicTitle || item.medicationName,
    subtitle: item.publicSubtitle ?? item.catalogDisplayName ?? undefined,
    description: `${item.medicationCodeSystem}:${item.medicationCode} · ${stockLabel}`,
    category: item.categoryLabel ?? "Marketplace product",
    priceLabel,
    badges,
    metadata: {
      Stock: stockLabel,
      Inventory: item.stockItemId.slice(0, 8),
      Listing: item.hasListing ? "Configured" : "Draft",
    },
  };
}
