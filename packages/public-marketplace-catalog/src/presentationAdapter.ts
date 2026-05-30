import type { CatalogProduct } from "./types";
import { getCatalogComplianceState } from "./catalogCompliance";
import type { CatalogBrowseProduct } from "./browseLogic";

export type CatalogPresentationModel = {
  id: string;
  title: string;
  subtitle?: string;
  description?: string;
  imageUrl?: string;
  category?: string;
  brand?: string;
  badges?: { id: string; label: string; tone?: "default" | "warning" | "destructive" | "success" | "muted" }[];
  priceLabel?: string | null;
  availabilityLabel?: string | null;
  regulatoryBadges?: { id: string; label: string; tone?: "default" | "warning" | "destructive" | "success" | "muted" }[];
};

export function mapCatalogProductToPresentation(
  product: CatalogBrowseProduct,
): CatalogPresentationModel {
  const compliance = getCatalogComplianceState(product);

  return {
    id: product.id,
    title: product.name,
    subtitle: product.brand ? `by ${product.brand}` : undefined,
    description: product.description,
    imageUrl: product.image || undefined,
    category: product.category,
    brand: product.brand,
    badges: [
      { id: "subcategory", label: product.subcategory, tone: "muted" },
      ...(product.type ? [{ id: "type", label: product.type, tone: "muted" as const }] : []),
    ],
    priceLabel: compliance.canAddToCart ? `€${product.price.toFixed(2)}` : "Reference",
    availabilityLabel:
      product.stock > 10 ? "In Stock" : product.stock > 0 ? `Only ${product.stock} left` : "Out of stock",
    regulatoryBadges: compliance.isReferenceOnly
      ? [{ id: "reference-only", label: "Reference only", tone: "warning" }]
      : undefined,
  };
}
