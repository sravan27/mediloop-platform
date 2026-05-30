import {
  fetchPublicMarketplaceCatalog,
  findCatalogProductById,
  normalizeBrowseProduct,
  type CatalogBrowseProduct,
  type CatalogProduct,
} from "@mediloop/public-marketplace-catalog";
import { getMediloopApiBase } from "./publicAppUrls";

export async function loadPublicProducts(): Promise<CatalogBrowseProduct[]> {
  const products = await fetchPublicMarketplaceCatalog({ apiBase: getMediloopApiBase() });
  return products.map((product) => normalizeBrowseProduct(product));
}

export async function loadPublicProductById(
  productId: string,
): Promise<{ product: CatalogBrowseProduct; siblings: CatalogBrowseProduct[] } | null> {
  const products = await loadPublicProducts();
  const product = findCatalogProductById(products, productId);
  if (!product) return null;
  return { product, siblings: products };
}

export type { CatalogProduct };
