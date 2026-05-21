import type { CatalogPresentationModel } from "@mediloop/catalog-ui";
import {
  type CatalogProduct,
  getCatalogComplianceState,
} from "./catalogCompliance";

export type WebsiteCatalogProduct = CatalogProduct & { subcategory: string };

export function mapWebsiteProductToPresentation(
  product: WebsiteCatalogProduct,
): CatalogPresentationModel {
  const compliance = getCatalogComplianceState(product);

  return {
    id: product.id,
    title: product.name,
    subtitle: product.brand ? `by ${product.brand}` : undefined,
    description: product.description,
    imageUrl: product.image,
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
