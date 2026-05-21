import {
  CATALOG_COMPLIANCE_FIXTURES,
  type CatalogProduct,
  filterPublicCatalogProducts,
  normalizeCatalogProduct,
} from "./catalogCompliance.ts";
import { MOCK_PUBLIC_CATALOG_PRODUCTS } from "./mockPublicCatalogProducts.ts";

const DETAIL_CATALOG: Map<string, CatalogProduct> = new Map(
  [...MOCK_PUBLIC_CATALOG_PRODUCTS, ...CATALOG_COMPLIANCE_FIXTURES].map((p) => {
    const normalized = normalizeCatalogProduct(p);
    return [normalized.id, normalized];
  }),
);

export function getCatalogProductById(id: string): CatalogProduct | undefined {
  return DETAIL_CATALOG.get(id);
}

export function getPublicCatalogProductById(id: string): CatalogProduct | undefined {
  const product = getCatalogProductById(id);
  if (!product) return undefined;
  const listed = filterPublicCatalogProducts([product]);
  return listed[0];
}
