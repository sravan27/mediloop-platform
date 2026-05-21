import type { CatalogBadge, CatalogPresentationModel } from "@mediloop/catalog-ui";
import type { ApiPharmacyStockListItem } from "@/services/pharmacyInventoryApi";

const EXPIRY_WARNING_DAYS = 30;

function daysUntil(dateOnly: string): number {
  const today = new Date();
  today.setHours(0, 0, 0, 0);
  const expiry = new Date(`${dateOnly}T00:00:00`);
  return Math.ceil((expiry.getTime() - today.getTime()) / (1000 * 60 * 60 * 24));
}

function expiryBadge(expiryDate: string | null): CatalogBadge | null {
  if (!expiryDate) return null;
  const days = daysUntil(expiryDate);
  if (days < 0) {
    return { id: "expired", label: "Expired", tone: "destructive" };
  }
  if (days <= EXPIRY_WARNING_DAYS) {
    return { id: "expiring", label: "Expiring soon", tone: "warning" };
  }
  return null;
}

export function mapInventoryItemToPresentation(
  item: ApiPharmacyStockListItem,
): CatalogPresentationModel {
  const badges: CatalogPresentationModel["badges"] = [];

  if (item.isLowStock) {
    badges.push({ id: "low-stock", label: "Low stock", tone: "warning" });
  }

  const expiry = expiryBadge(item.expiryDate);
  if (expiry) badges.push(expiry);

  if (item.batchNumber) {
    badges.push({ id: "batch", label: `Batch ${item.batchNumber}`, tone: "muted" });
  }

  if (item.medicationCatalogId) {
    badges.push({
      id: "databank",
      label: item.catalogDisplayName ?? "Linked to databank",
      tone: "success",
    });
  } else {
    badges.push({ id: "unlinked", label: "Not linked", tone: "muted" });
  }

  if (item.hasPendingSupplierOrder || item.availabilityStatus === "under_order") {
    badges.push({ id: "under-order", label: "Under order", tone: "muted" });
  }

  if (item.hasMarketplaceListing) {
    badges.push({ id: "marketplace", label: "On marketplace", tone: "success" });
  } else if (item.isMarketplaceEligible && !item.prescriptionRequired && !item.controlledSubstanceFlag) {
    badges.push({ id: "marketplace-eligible", label: "Marketplace eligible", tone: "muted" });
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

  const subtitleParts = [
    `${item.medicationCodeSystem}:${item.medicationCode}`,
    item.expiryDate ? `Expires ${item.expiryDate}` : null,
  ].filter(Boolean);

  return {
    id: item.id,
    title: item.medicationName,
    subtitle: subtitleParts.join(" · "),
    description:
      `Available ${item.quantityAvailable} · Reserved ${item.quantityReserved} · Reorder at ${item.reorderThreshold}`,
    category: "Pharmacy inventory",
    badges,
    priceLabel: `${item.quantityAvailable} on hand`,
    regulatoryBadges: regulatoryBadges.length > 0 ? regulatoryBadges : undefined,
    metadata: {
      Code: `${item.medicationCodeSystem}:${item.medicationCode}`,
      ...(item.batchNumber ? { Batch: item.batchNumber } : {}),
      ...(item.expiryDate ? { Expiry: item.expiryDate } : {}),
      ...(item.reorderThreshold != null
        ? { "Reorder at": String(item.reorderThreshold) }
        : {}),
    },
  };
}

export function inventoryItemKey(item: ApiPharmacyStockListItem): string {
  return item.id;
}
