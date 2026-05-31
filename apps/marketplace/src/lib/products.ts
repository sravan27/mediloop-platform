import {
  fetchPublicMarketplaceCatalog,
  findCatalogProductById,
  normalizeBrowseProduct,
  type CatalogBrowseProduct,
  type CatalogProduct,
} from "@mediloop/public-marketplace-catalog";
import { getMediloopApiBase } from "./publicAppUrls";

export type LoadPublicProductsResult = {
  products: CatalogBrowseProduct[];
  error?: string;
  apiBase: string;
};

export async function loadPublicProducts(): Promise<LoadPublicProductsResult> {
  const apiBase = getMediloopApiBase();

  try {
    const catalog = await fetchPublicMarketplaceCatalog({ apiBase });
    const products = catalog.map((product) => normalizeBrowseProduct(product));

    return {
      products,
      apiBase,
      error:
        products.length === 0
          ? "No published marketplace listings returned from the API."
          : undefined,
    };
  } catch (error) {
    return {
      products: [],
      apiBase,
      error:
        error instanceof Error
          ? error.message
          : "Could not reach the Mediloop marketplace API.",
    };
  }
}

export async function loadPublicProductById(
  productId: string,
): Promise<{ product: CatalogBrowseProduct; siblings: CatalogBrowseProduct[] } | null> {
  const { products } = await loadPublicProducts();
  const product = findCatalogProductById(products, productId);
  if (!product) return null;
  return { product, siblings: products };
}

export type { CatalogProduct };
