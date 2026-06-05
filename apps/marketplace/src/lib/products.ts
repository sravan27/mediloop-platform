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
  const { products, apiBase } = await loadPublicProducts();
  const product = findCatalogProductById(products, productId);
  if (!product) return null;

  const listingUuid =
    /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
  if (listingUuid.test(product.id)) {
    try {
      await fetch(
        `${apiBase}/api/public/marketplace/listings/${encodeURIComponent(product.id)}`,
        { cache: "no-store" },
      );
    } catch {
      // View tracking is best-effort and must not block product pages.
    }
  }

  return { product, siblings: products };
}

export type { CatalogProduct };
