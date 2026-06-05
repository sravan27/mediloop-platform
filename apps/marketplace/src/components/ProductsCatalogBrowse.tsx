"use client";

import {
  CatalogProductCard,
  CatalogBrowseLayout,
  CatalogFilterSidebar,
  CatalogPagination,
  CatalogProductGrid,
  CatalogSearchBar,
  CatalogSortSelect,
  CatalogViewToggle,
  type CatalogSortOption,
  type CatalogViewMode,
} from "@mediloop/catalog-ui";
import {
  filterAndSortCatalogProducts,
  getCatalogComplianceState,
  mapCatalogProductToPresentation,
  paginateCatalogProducts,
  uniqueCatalogBrands,
  uniqueCatalogCategories,
  type CatalogBrowseProduct,
  type CatalogSortKey,
} from "@mediloop/public-marketplace-catalog";
import { useEffect, useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import { useMarketplaceCart } from "@/context/MarketplaceCartContext";
import { MarketplaceSaveProductButton } from "@/components/MarketplaceSaveProductButton";

const SORT_OPTIONS: CatalogSortOption[] = [
  { value: "newest", label: "Newest First" },
  { value: "name", label: "Name (A-Z)" },
  { value: "price-asc", label: "Price: Low to High" },
  { value: "price-desc", label: "Price: High to Low" },
  { value: "popular", label: "Most Popular" },
];

const ITEMS_PER_PAGE = 12;

type ProductsCatalogBrowseProps = {
  products: CatalogBrowseProduct[];
};

function MarketplaceProductCard({
  product,
  viewMode,
  onNavigate,
}: {
  product: CatalogBrowseProduct;
  viewMode: CatalogViewMode;
  onNavigate: () => void;
}) {
  const { addItem } = useMarketplaceCart();
  const compliance = getCatalogComplianceState(product);
  const presentation = mapCatalogProductToPresentation(product);

  return (
    <CatalogProductCard
      item={presentation}
      viewMode={viewMode}
      onClick={onNavigate}
      topLeftAction={
        compliance.canAddToCart ? (
          <MarketplaceSaveProductButton listingId={product.id} className="relative" />
        ) : null
      }
      primaryAction={
        compliance.canAddToCart ? (
          <button
            type="button"
            className="rounded-md bg-ml-teal-600 px-3 py-1.5 text-sm font-medium text-white hover:bg-ml-teal-700"
            onClick={(event) => {
              event.stopPropagation();
              addItem({
                id: product.id,
                listingId: product.id,
                name: product.name,
                price: product.price,
                imageUrl: product.image,
                category: product.category,
              });
            }}
          >
            Add to cart
          </button>
        ) : (
          <span className="text-xs text-gray-500">Not for public sale</span>
        )
      }
    />
  );
}

export function ProductsCatalogBrowse({ products }: ProductsCatalogBrowseProps) {
  const router = useRouter();
  const [searchTerm, setSearchTerm] = useState("");
  const [sortBy, setSortBy] = useState<CatalogSortKey>("newest");
  const [viewMode, setViewMode] = useState<CatalogViewMode>("grid");
  const [currentPage, setCurrentPage] = useState(1);
  const [itemsPerPage, setItemsPerPage] = useState(ITEMS_PER_PAGE);
  const [selectedCategory, setSelectedCategory] = useState<string | null>(null);
  const [selectedBrand, setSelectedBrand] = useState<string | null>(null);

  const categories = useMemo(() => uniqueCatalogCategories(products), [products]);
  const brands = useMemo(() => uniqueCatalogBrands(products), [products]);

  const filteredProducts = useMemo(
    () =>
      filterAndSortCatalogProducts(
        products,
        {
          searchTerm,
          category: selectedCategory,
          brand: selectedBrand,
        },
        sortBy,
      ),
    [products, searchTerm, selectedCategory, selectedBrand, sortBy],
  );

  const { pageItems, totalPages } = paginateCatalogProducts(
    filteredProducts,
    currentPage,
    itemsPerPage,
  );

  useEffect(() => {
    setCurrentPage(1);
  }, [searchTerm, selectedCategory, selectedBrand, itemsPerPage, sortBy]);

  const hasActiveFilters = Boolean(selectedCategory || selectedBrand || searchTerm);

  return (
    <CatalogBrowseLayout
      sidebar={
        <CatalogFilterSidebar>
          <div className="space-y-6">
            <div>
              <h3 className="mb-3 text-sm font-semibold text-gray-900">Categories</h3>
              <ul className="space-y-2 text-sm">
                <li>
                  <button
                    type="button"
                    className={`w-full rounded-md px-3 py-2 text-left ${
                      !selectedCategory ? "bg-ml-teal-50 text-ml-teal-800" : "hover:bg-gray-50"
                    }`}
                    onClick={() => setSelectedCategory(null)}
                  >
                    All categories
                  </button>
                </li>
                {categories.map((category) => (
                  <li key={category}>
                    <button
                      type="button"
                      className={`w-full rounded-md px-3 py-2 text-left ${
                        selectedCategory === category
                          ? "bg-ml-teal-50 text-ml-teal-800"
                          : "hover:bg-gray-50"
                      }`}
                      onClick={() => setSelectedCategory(category)}
                    >
                      {category}
                    </button>
                  </li>
                ))}
              </ul>
            </div>
            {brands.length > 0 ? (
              <div>
                <h3 className="mb-3 text-sm font-semibold text-gray-900">Brands</h3>
                <ul className="space-y-2 text-sm">
                  <li>
                    <button
                      type="button"
                      className={`w-full rounded-md px-3 py-2 text-left ${
                        !selectedBrand ? "bg-ml-teal-50 text-ml-teal-800" : "hover:bg-gray-50"
                      }`}
                      onClick={() => setSelectedBrand(null)}
                    >
                      All brands
                    </button>
                  </li>
                  {brands.map((brand) => (
                    <li key={brand}>
                      <button
                        type="button"
                        className={`w-full rounded-md px-3 py-2 text-left ${
                          selectedBrand === brand
                            ? "bg-ml-teal-50 text-ml-teal-800"
                            : "hover:bg-gray-50"
                        }`}
                        onClick={() => setSelectedBrand(brand)}
                      >
                        {brand}
                      </button>
                    </li>
                  ))}
                </ul>
              </div>
            ) : null}
          </div>
        </CatalogFilterSidebar>
      }
    >
      <div className="space-y-6" data-testid="marketplace-products-catalog">
        <div className="rounded-2xl border border-gray-200 bg-white p-6 shadow-sm">
          <div className="flex flex-col gap-4 lg:flex-row">
            <CatalogSearchBar
              value={searchTerm}
              onChange={setSearchTerm}
              placeholder="Search products by name or category..."
            />
            <div className="flex gap-3">
              <CatalogSortSelect
                value={sortBy}
                onChange={(value) => setSortBy(value as CatalogSortKey)}
                options={SORT_OPTIONS}
              />
              <CatalogViewToggle value={viewMode} onChange={setViewMode} />
            </div>
          </div>
          {hasActiveFilters ? (
            <div className="mt-4 flex flex-wrap gap-2 border-t border-gray-200 pt-4 text-sm">
              {selectedCategory ? (
                <span className="rounded-full bg-ml-teal-50 px-3 py-1 text-ml-teal-800">
                  Category: {selectedCategory}
                </span>
              ) : null}
              {selectedBrand ? (
                <span className="rounded-full bg-ml-teal-50 px-3 py-1 text-ml-teal-800">
                  Brand: {selectedBrand}
                </span>
              ) : null}
              <button
                type="button"
                className="text-ml-teal-700 underline"
                onClick={() => {
                  setSelectedCategory(null);
                  setSelectedBrand(null);
                  setSearchTerm("");
                }}
              >
                Clear filters
              </button>
            </div>
          ) : null}
        </div>

        <p className="text-sm text-gray-600">{filteredProducts.length} products found</p>

        {filteredProducts.length === 0 ? (
          <div
            className="rounded-lg border border-dashed border-gray-300 bg-white p-10 text-center text-sm text-gray-600"
            data-testid="marketplace-products-empty"
          >
            No public listings match your filters.
          </div>
        ) : (
          <>
            <CatalogProductGrid viewMode={viewMode}>
              {pageItems.map((product) => (
                <div
                  key={product.id}
                  data-testid={`marketplace-product-card-${product.id}`}
                >
                  <MarketplaceProductCard
                    product={product}
                    viewMode={viewMode}
                    onNavigate={() =>
                      router.push(`/products/${encodeURIComponent(product.id)}`)
                    }
                  />
                </div>
              ))}
            </CatalogProductGrid>
            <CatalogPagination
              currentPage={currentPage}
              totalPages={totalPages}
              itemsPerPage={itemsPerPage}
              totalItems={filteredProducts.length}
              onPageChange={setCurrentPage}
              onPageSizeChange={setItemsPerPage}
            />
          </>
        )}
      </div>
    </CatalogBrowseLayout>
  );
}
