
import { useState, useEffect } from "react";
import { Card } from "@/components/ui/card";
import { ProductFilters } from "./ProductFilters";
import { ProductSort } from "./ProductSort";
import { ProductGrid } from "./ProductGrid";
import { ProductSearchBar } from "./ProductSearchBar";
import { ProductPagination } from "./ProductPagination";
import { useProductQuery } from "./product/ProductQueryProvider";
import { ProductUploader } from "./product/ProductUploader";

const ITEMS_PER_PAGE = 12;

export const ProductSearch = () => {
  const [searchTerm, setSearchTerm] = useState("");
  const [currentPage, setCurrentPage] = useState(1);
  const [filters, setFilters] = useState<{
    type?: string;
    category?: string;
    subcategory?: string;
    description?: string;
  }>({});
  const [sortBy, setSortBy] = useState("newest");

  const { data: productsData, isLoading } = useProductQuery({
    searchTerm,
    currentPage,
    filters,
    sortBy,
    itemsPerPage: ITEMS_PER_PAGE,
  });

  useEffect(() => {
    const handleFilterProducts = (
      event: CustomEvent<{
        type: string;
        category: string;
        subcategory: string;
        description: string;
      }>,
    ) => {
      setFilters({
        type: event.detail.type,
        category: event.detail.category,
        subcategory: event.detail.subcategory,
        description: event.detail.description,
      });
      setCurrentPage(1);
    };

    window.addEventListener(
      "filterProducts",
      handleFilterProducts as EventListener,
    );
    return () => {
      window.removeEventListener(
        "filterProducts",
        handleFilterProducts as EventListener,
      );
    };
  }, []);

  const handleFilterChange = (newFilters: {
    type?: string;
    category?: string;
    subcategory?: string;
    description?: string;
  }) => {
    setFilters(newFilters);
    setCurrentPage(1);
  };

  const total = productsData?.total ?? 0;

  return (
    <div className="flex flex-col lg:flex-row gap-8">
      <aside className="w-full lg:w-72 shrink-0">
        <Card className="p-6 sticky top-4 border-gray-200 shadow-sm space-y-6">
          <ProductFilters
            userRole={productsData?.userProfile?.role || null}
            onFilterChange={handleFilterChange}
          />
          {productsData?.userProfile?.role === "pharmacist" && (
            <ProductUploader />
          )}
        </Card>
      </aside>

      <div className="flex-1 min-w-0 space-y-6">
        <Card className="p-4 md:p-6 border-gray-200 shadow-sm">
          <div className="flex flex-col md:flex-row gap-4 md:items-center md:justify-between">
            <div className="flex-1 min-w-0">
              <ProductSearchBar
                value={searchTerm}
                onChange={(value) => {
                  setSearchTerm(value);
                  setCurrentPage(1);
                }}
              />
            </div>
            <ProductSort
              onSortChange={(value) => {
                setSortBy(value);
                setCurrentPage(1);
              }}
            />
          </div>
          {!isLoading && total > 0 && (
            <p className="text-sm text-muted-foreground mt-3">
              {total} product{total === 1 ? "" : "s"} found
            </p>
          )}
        </Card>

        <ProductGrid
          products={productsData?.products || []}
          isLoading={isLoading}
          userRole={productsData?.userProfile?.role}
        />

        {productsData && productsData.total > ITEMS_PER_PAGE && (
          <ProductPagination
            currentPage={currentPage}
            totalPages={Math.ceil(productsData.total / ITEMS_PER_PAGE)}
            onPageChange={setCurrentPage}
          />
        )}
      </div>
    </div>
  );
};

