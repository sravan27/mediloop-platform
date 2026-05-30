import type { CatalogProduct } from "./types";
import { filterPublicCatalogProducts } from "./catalogCompliance";

export type CatalogBrowseProduct = CatalogProduct & { subcategory: string };

export type CatalogBrowseFilters = {
  searchTerm?: string;
  category?: string | null;
  subcategory?: string | null;
  type?: string | null;
  brand?: string | null;
};

export type CatalogSortKey = "newest" | "name" | "price-asc" | "price-desc" | "popular";

export function normalizeBrowseProduct(product: CatalogProduct): CatalogBrowseProduct {
  return {
    ...product,
    subcategory: product.subcategory ?? product.category,
  };
}

export function filterAndSortCatalogProducts(
  products: CatalogBrowseProduct[],
  filters: CatalogBrowseFilters,
  sortBy: CatalogSortKey,
): CatalogBrowseProduct[] {
  let filtered = filterPublicCatalogProducts(products).map(normalizeBrowseProduct);

  const searchTerm = filters.searchTerm?.trim().toLowerCase();
  if (searchTerm) {
    filtered = filtered.filter(
      (product) =>
        product.name.toLowerCase().includes(searchTerm) ||
        product.description.toLowerCase().includes(searchTerm) ||
        product.category.toLowerCase().includes(searchTerm) ||
        product.subcategory.toLowerCase().includes(searchTerm) ||
        product.type.toLowerCase().includes(searchTerm),
    );
  }

  if (filters.category) {
    filtered = filtered.filter((product) => product.category === filters.category);
  }
  if (filters.subcategory) {
    filtered = filtered.filter((product) => product.subcategory === filters.subcategory);
  }
  if (filters.type) {
    filtered = filtered.filter((product) => product.type === filters.type);
  }
  if (filters.brand) {
    filtered = filtered.filter((product) => product.brand === filters.brand);
  }

  const sorted = [...filtered];
  switch (sortBy) {
    case "name":
      sorted.sort((a, b) => a.name.localeCompare(b.name));
      break;
    case "price-asc":
      sorted.sort((a, b) => a.price - b.price);
      break;
    case "price-desc":
      sorted.sort((a, b) => b.price - a.price);
      break;
    case "popular":
      sorted.sort((a, b) => b.stock - a.stock);
      break;
    case "newest":
    default:
      sorted.sort((a, b) => (b.createdAt?.getTime() || 0) - (a.createdAt?.getTime() || 0));
      break;
  }

  return sorted;
}

export function paginateCatalogProducts<T>(
  products: T[],
  currentPage: number,
  itemsPerPage: number,
): { pageItems: T[]; totalPages: number; startIndex: number; endIndex: number } {
  const totalPages = Math.max(1, Math.ceil(products.length / itemsPerPage));
  const startIndex = (currentPage - 1) * itemsPerPage;
  const endIndex = startIndex + itemsPerPage;
  return {
    pageItems: products.slice(startIndex, endIndex),
    totalPages,
    startIndex,
    endIndex,
  };
}

export function countCatalogProductsMatching(
  products: CatalogBrowseProduct[],
  category?: string,
  subcategory?: string,
  type?: string,
): number {
  return products.filter((product) => {
    if (category && product.category !== category) return false;
    if (subcategory && product.subcategory !== subcategory) return false;
    if (type && product.type !== type) return false;
    return true;
  }).length;
}

export function findCatalogProductById(
  products: CatalogProduct[],
  productId: string,
): CatalogBrowseProduct | undefined {
  const decoded = decodeURIComponent(productId);
  const match = products.find((product) => product.id === decoded);
  return match ? normalizeBrowseProduct(match) : undefined;
}

export function uniqueCatalogCategories(products: CatalogProduct[]): string[] {
  return [...new Set(products.map((product) => product.category).filter(Boolean))].sort();
}

export function uniqueCatalogBrands(products: CatalogProduct[]): string[] {
  return [...new Set(products.map((product) => product.brand).filter(Boolean))].sort();
}
