import {
  fetchPublicMarketplaceCatalog,
  type CatalogProduct,
} from "@mediloop/public-marketplace-catalog";
import { getMediloopApiBase } from "./publicAppUrls";

export async function loadPublicProducts(): Promise<CatalogProduct[]> {
  return fetchPublicMarketplaceCatalog({ apiBase: getMediloopApiBase() });
}
