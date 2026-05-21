/**
 * Pharmacy medication databank — national catalog lookup (BDPM / EMA, etc.).
 * Uses shared @mediloop/catalog-ui browse shell; compliance and stock actions stay here.
 */

import * as React from "react";
import { useNavigate } from "react-router-dom";
import { useQuery } from "@tanstack/react-query";
import { Filter, Package, X } from "lucide-react";
import {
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
import ProtectedRoute from "@/components/routing/ProtectedRoute";
import PharmacistLayout from "@/components/layout/PharmacistLayout";
import { usePharmacyOperationalApi } from "@/hooks/auth/useWorkspaceContext";
import { usePharmacyWorkspaceQueryScope } from "@/hooks/auth/useAutoPharmacyOperationalWorkspace";
import { Card } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  Sheet,
  SheetContent,
  SheetDescription,
  SheetHeader,
  SheetTitle,
  SheetTrigger,
} from "@/components/ui/sheet";
import { ErrorPanel } from "@/components/prescriptions/ErrorPanel";
import { LoadingPanel } from "@/components/prescriptions/LoadingPanel";
import { EmptyState } from "@/components/prescriptions/EmptyState";
import { AddToPharmacyStockModal } from "@/components/pharmacy/AddToPharmacyStockModal";
import { MedicationCatalogBrowseCard } from "@/components/pharmacy/MedicationCatalogBrowseCard";
import { MedicationCatalogFilterPanel } from "@/components/pharmacy/MedicationCatalogFilterPanel";
import {
  buildMedicationCatalogFacetParams,
  buildMedicationCatalogSearchParams,
  medicationCatalogHasActiveFilters,
  type MedicationCatalogBrowseFilters,
} from "@/lib/pharmacy/medicationCatalogBrowseLogic";
import {
  MEDICATION_CATALOG_CATEGORY_TREE,
  subcategoryLabel,
} from "@/lib/pharmacy/medicationCatalogCategoryTree";
import { medicationCatalogItemKey } from "@/lib/pharmacy/medicationCatalogPresentationAdapter";
import {
  fetchPharmacyMedicationCatalogFacets,
  searchPharmacyMedicationCatalog,
  type MedicationCatalogSortKey,
  type PharmacyMedicationCatalogItem,
} from "@/services/pharmacyMedicationCatalogApi";

const SORT_OPTIONS: CatalogSortOption[] = [
  { value: "name-asc", label: "Name (A-Z)" },
  { value: "name-desc", label: "Name (Z-A)" },
  { value: "substance-asc", label: "Active substance (A-Z)" },
  { value: "code-asc", label: "Code (A-Z)" },
];

const DEFAULT_FILTERS: MedicationCatalogBrowseFilters = {};

function parseSortValue(value: string): {
  sortBy: MedicationCatalogSortKey;
  sortDir: "asc" | "desc";
} {
  const [sortBy, sortDir] = value.split("-") as [MedicationCatalogSortKey, "asc" | "desc"];
  return { sortBy: sortBy ?? "name", sortDir: sortDir ?? "asc" };
}

export function PharmacyMedicationCatalogBrowsePage() {
  const navigate = useNavigate();
  const { enabled: apiEnabled } = usePharmacyOperationalApi();
  const workspaceScope = usePharmacyWorkspaceQueryScope();
  const [search, setSearch] = React.useState("");
  const [debouncedSearch, setDebouncedSearch] = React.useState("");
  const [filters, setFilters] = React.useState<MedicationCatalogBrowseFilters>(DEFAULT_FILTERS);
  const [sortValue, setSortValue] = React.useState("name-asc");
  const [viewMode, setViewMode] = React.useState<CatalogViewMode>("grid");
  const [currentPage, setCurrentPage] = React.useState(1);
  const [itemsPerPage, setItemsPerPage] = React.useState(20);
  const [mobileFiltersOpen, setMobileFiltersOpen] = React.useState(false);
  const [stockModalItem, setStockModalItem] =
    React.useState<PharmacyMedicationCatalogItem | null>(null);
  const [stockModalOpen, setStockModalOpen] = React.useState(false);

  React.useEffect(() => {
    const timer = setTimeout(() => setDebouncedSearch(search.trim()), 300);
    return () => clearTimeout(timer);
  }, [search]);

  React.useEffect(() => {
    setCurrentPage(1);
  }, [debouncedSearch, filters, sortValue, itemsPerPage]);

  const { sortBy, sortDir } = parseSortValue(sortValue);
  const hasActiveFilters = medicationCatalogHasActiveFilters({
    ...filters,
    search: debouncedSearch,
  });

  const browseFilters = { ...filters, search: debouncedSearch };
  const facetParams = buildMedicationCatalogFacetParams(browseFilters);
  const queryParams = buildMedicationCatalogSearchParams(
    browseFilters,
    sortBy,
    sortDir,
    currentPage,
    itemsPerPage,
  );

  const { data: facets, isLoading: facetsLoading } = useQuery({
    queryKey: [
      "pharmacy-medication-catalog-facets",
      workspaceScope?.tenantId,
      facetParams,
    ],
    queryFn: () => fetchPharmacyMedicationCatalogFacets(facetParams),
    enabled: apiEnabled,
  });

  const { data, isLoading, error } = useQuery({
    queryKey: [
      "pharmacy-medication-catalog",
      workspaceScope?.tenantId,
      queryParams,
    ],
    queryFn: () => searchPharmacyMedicationCatalog(queryParams),
    enabled: apiEnabled,
  });

  const totalPages = Math.max(1, Math.ceil((data?.total ?? 0) / itemsPerPage));

  const clearFilters = () => {
    setFilters(DEFAULT_FILTERS);
    setSearch("");
  };

  const filterPanel = (
    <MedicationCatalogFilterPanel
      filters={filters}
      onChange={setFilters}
      onClear={clearFilters}
      hasActiveFilters={medicationCatalogHasActiveFilters(filters)}
      facets={facets}
      facetsLoading={facetsLoading}
    />
  );

  const categoryLabel = filters.catalogSegment
    ? MEDICATION_CATALOG_CATEGORY_TREE.find((c) => c.segment === filters.catalogSegment)
        ?.label
    : null;
  const subcategoryDisplayLabel =
    filters.catalogSegment && filters.catalogSubcategory
      ? subcategoryLabel(filters.catalogSegment, filters.catalogSubcategory)
      : null;

  const openDetail = (item: PharmacyMedicationCatalogItem) => {
    navigate(`/pharmacy/medication-catalog/${item.medicationCatalogId}`, {
      state: {
        item,
        search: debouncedSearch,
        filters,
        sortValue,
      },
    });
  };

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-semibold tracking-tight">Medication databank</h1>
        <p className="mt-1 text-sm text-muted-foreground">
          Browse imported national catalog rows for stock matching, preparation, and
          substitution. Prescription and secured medicines are shown here only — not on
          the public marketplace.
        </p>
      </div>

      <div className="rounded-2xl border border-gray-200 bg-gradient-to-br from-teal-50 via-white to-cyan-50 p-4 shadow-sm lg:p-6">
        <CatalogBrowseLayout
          className="px-0 py-0"
          sidebar={<CatalogFilterSidebar>{filterPanel}</CatalogFilterSidebar>}
        >
          <div className="rounded-2xl border border-gray-200 bg-white p-6 shadow-sm">
            <div className="flex flex-col gap-4 lg:flex-row">
              <CatalogSearchBar
                value={search}
                onChange={setSearch}
                placeholder="Search name, code, active substance..."
              />
              <div className="flex gap-3">
                <Sheet open={mobileFiltersOpen} onOpenChange={setMobileFiltersOpen}>
                  <SheetTrigger asChild>
                    <Button variant="outline" className="border-gray-300 px-4 lg:hidden">
                      <Filter className="mr-2 h-4 w-4" />
                      Filters
                      {hasActiveFilters ? (
                        <Badge className="ml-2 bg-teal-600">
                          {[
                            filters.catalogSegment,
                            filters.catalogSubcategory,
                            filters.sourceSystem,
                            filters.country,
                            filters.dosageForm,
                            filters.atcCode,
                            debouncedSearch,
                          ].filter((value) => value !== undefined && value !== "").length}
                        </Badge>
                      ) : null}
                    </Button>
                  </SheetTrigger>
                  <SheetContent side="left" className="w-80 overflow-y-auto">
                    <SheetHeader>
                      <SheetTitle>Filters</SheetTitle>
                      <SheetDescription>
                        Narrow the national medication catalog for pharmacy operations.
                      </SheetDescription>
                    </SheetHeader>
                    <div className="mt-6">{filterPanel}</div>
                  </SheetContent>
                </Sheet>

                <CatalogSortSelect
                  value={sortValue}
                  onChange={setSortValue}
                  options={SORT_OPTIONS}
                />
                <CatalogViewToggle value={viewMode} onChange={setViewMode} />
              </div>
            </div>

            {hasActiveFilters ? (
              <div className="mt-4 flex flex-wrap gap-2 border-t border-gray-200 pt-4">
                {debouncedSearch ? (
                  <Badge variant="secondary" className="bg-teal-100 text-teal-700">
                    Search: {debouncedSearch}
                    <button type="button" className="ml-2" onClick={() => setSearch("")}>
                      <X className="h-3 w-3" />
                    </button>
                  </Badge>
                ) : null}
                {subcategoryDisplayLabel ? (
                  <Badge variant="secondary" className="bg-teal-100 text-teal-700">
                    {categoryLabel}: {subcategoryDisplayLabel}
                    <button
                      type="button"
                      className="ml-2"
                      onClick={() =>
                        setFilters({
                          ...filters,
                          catalogSubcategory: undefined,
                        })
                      }
                    >
                      <X className="h-3 w-3" />
                    </button>
                  </Badge>
                ) : categoryLabel ? (
                  <Badge variant="secondary" className="bg-teal-100 text-teal-700">
                    {categoryLabel}
                    <button
                      type="button"
                      className="ml-2"
                      onClick={() =>
                        setFilters({
                          ...filters,
                          catalogSegment: undefined,
                          catalogSubcategory: undefined,
                        })
                      }
                    >
                      <X className="h-3 w-3" />
                    </button>
                  </Badge>
                ) : null}
                {filters.sourceSystem ? (
                  <Badge variant="secondary" className="bg-teal-100 text-teal-700">
                    Source: {filters.sourceSystem}
                    <button
                      type="button"
                      className="ml-2"
                      onClick={() => setFilters({ ...filters, sourceSystem: undefined })}
                    >
                      <X className="h-3 w-3" />
                    </button>
                  </Badge>
                ) : null}
              </div>
            ) : null}
          </div>

          {!apiEnabled ? (
            <Card className="border-dashed p-8 text-center text-sm text-muted-foreground">
              Select an active pharmacy workspace to browse the catalog.
            </Card>
          ) : null}

          {apiEnabled && isLoading ? <LoadingPanel /> : null}
          {error ? (
            <ErrorPanel
              message={error instanceof Error ? error.message : "Search failed"}
            />
          ) : null}

          {apiEnabled && data && !isLoading ? (
            <>
              <div className="flex items-center justify-between">
                <p className="text-gray-600">
                  {data.total} result{data.total === 1 ? "" : "s"}
                </p>
              </div>

              {data.items.length === 0 ? (
                <EmptyState title="No matches" description="Try another term or filter." />
              ) : (
                <CatalogProductGrid viewMode={viewMode}>
                  {data.items.map((item) => (
                    <MedicationCatalogBrowseCard
                      key={medicationCatalogItemKey(item)}
                      item={item}
                      viewMode={viewMode}
                      canAddToStock={apiEnabled}
                      onOpenDetail={() => openDetail(item)}
                      onAddToStock={(event) => {
                        event.stopPropagation();
                        setStockModalItem(item);
                        setStockModalOpen(true);
                      }}
                    />
                  ))}
                </CatalogProductGrid>
              )}

              <CatalogPagination
                currentPage={currentPage}
                totalPages={totalPages}
                itemsPerPage={itemsPerPage}
                totalItems={data.total}
                onPageChange={setCurrentPage}
                onPageSizeChange={setItemsPerPage}
              />
            </>
          ) : null}
        </CatalogBrowseLayout>
      </div>

      <AddToPharmacyStockModal
        item={stockModalItem}
        open={stockModalOpen}
        onOpenChange={setStockModalOpen}
      />
    </div>
  );
}

const PharmacyMedicationCatalogPage = () => (
  <ProtectedRoute allowedRoles={["pharmacist", "pharmacy_owner"]}>
    <PharmacistLayout>
      <PharmacyMedicationCatalogBrowsePage />
    </PharmacistLayout>
  </ProtectedRoute>
);

export default PharmacyMedicationCatalogPage;
