/**
 * Pharmacy marketplace products — sellable listings from stock (Phase C).
 * Pharmacist-only; distinct from public /products and medication databank.
 */

import * as React from "react";
import { useNavigate } from "react-router-dom";
import { useMutation, useQuery, useQueryClient, keepPreviousData } from "@tanstack/react-query";
import { Filter, X } from "lucide-react";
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
import { usePharmacyOperationalApi } from "@/hooks/auth/useWorkspaceContext";
import { usePharmacyWorkspaceQueryScope } from "@/hooks/auth/useAutoPharmacyOperationalWorkspace";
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
import { EmptyState } from "@/components/prescriptions/EmptyState";
import { ErrorPanel } from "@/components/prescriptions/ErrorPanel";
import { LoadingPanel } from "@/components/prescriptions/LoadingPanel";
import { MarketplaceProductBrowseCard } from "@/components/pharmacy/MarketplaceProductBrowseCard";
import { MarketplaceProductFilterPanel } from "@/components/pharmacy/MarketplaceProductFilterPanel";
import { MarketplaceProductEditDialog } from "@/components/pharmacy/MarketplaceProductEditDialog";
import { MarketplaceProductPreviewDialog } from "@/components/pharmacy/MarketplaceProductPreviewDialog";
import {
  buildMarketplaceFacetParams,
  buildMarketplaceListParams,
  marketplaceHasActiveFilters,
  marketplaceSubcategoryLabel,
  type MarketplaceBrowseFilters,
} from "@/lib/pharmacy/marketplaceProductBrowseLogic";
import { marketplaceProductItemKey } from "@/lib/pharmacy/marketplaceProductPresentationAdapter";
import { MarketplaceEntitlementBanner } from "@/components/pharmacy/MarketplaceEntitlementBanner";
import { fetchPharmacyMarketplaceEntitlements } from "@/services/pharmacyMarketplaceApi";
import {
  fetchPharmacyMarketplaceFacets,
  listPharmacyMarketplaceProducts,
  upsertPharmacyMarketplaceListing,
  type ApiPharmacyMarketplaceProduct,
  type MarketplaceSortKey,
} from "@/services/pharmacyMarketplaceProductsApi";

const SORT_OPTIONS: CatalogSortOption[] = [
  { value: "name-asc", label: "Name (A-Z)" },
  { value: "name-desc", label: "Name (Z-A)" },
  { value: "visibility-desc", label: "Visible first" },
  { value: "updated-desc", label: "Recently updated" },
];

const DEFAULT_FILTERS: MarketplaceBrowseFilters = { visible: "all" };

function parseSortValue(value: string): {
  sortBy: MarketplaceSortKey;
  sortDir: "asc" | "desc";
} {
  const [sortBy, sortDir] = value.split("-") as [MarketplaceSortKey, "asc" | "desc"];
  return { sortBy: sortBy ?? "name", sortDir: sortDir ?? "asc" };
}

function PharmacyMarketplaceProductsInner() {
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const { enabled: pharmacyApiEnabled, bootstrapping, needsPharmacyWorkspace } =
    usePharmacyOperationalApi();
  const workspaceScope = usePharmacyWorkspaceQueryScope();
  const [search, setSearch] = React.useState("");
  const [debouncedSearch, setDebouncedSearch] = React.useState("");
  const [filters, setFilters] = React.useState<MarketplaceBrowseFilters>(DEFAULT_FILTERS);
  const [sortValue, setSortValue] = React.useState("name-asc");
  const [viewMode, setViewMode] = React.useState<CatalogViewMode>("grid");
  const [currentPage, setCurrentPage] = React.useState(1);
  const [itemsPerPage, setItemsPerPage] = React.useState(20);
  const [mobileFiltersOpen, setMobileFiltersOpen] = React.useState(false);
  const [editItem, setEditItem] = React.useState<ApiPharmacyMarketplaceProduct | null>(null);
  const [editOpen, setEditOpen] = React.useState(false);
  const [previewItem, setPreviewItem] = React.useState<ApiPharmacyMarketplaceProduct | null>(null);
  const [previewOpen, setPreviewOpen] = React.useState(false);
  const [visibilityTarget, setVisibilityTarget] = React.useState<string | null>(null);

  React.useEffect(() => {
    const timer = setTimeout(() => setDebouncedSearch(search.trim()), 300);
    return () => clearTimeout(timer);
  }, [search]);

  React.useEffect(() => {
    setCurrentPage(1);
  }, [debouncedSearch, filters, sortValue, itemsPerPage]);

  const { sortBy, sortDir } = parseSortValue(sortValue);
  const activeFilters = { ...filters, search: debouncedSearch };
  const hasActiveFilters = marketplaceHasActiveFilters(activeFilters);
  const facetParams = buildMarketplaceFacetParams(activeFilters);
  const queryParams = buildMarketplaceListParams(
    activeFilters,
    sortBy,
    sortDir,
    currentPage,
    itemsPerPage,
  );

  const { data: entitlements, isLoading: entitlementsLoading } = useQuery({
    queryKey: ["pharmacy-marketplace-entitlement", workspaceScope?.tenantId],
    queryFn: () => fetchPharmacyMarketplaceEntitlements(),
    enabled: pharmacyApiEnabled,
  });

  const { data: facets, isLoading: facetsLoading } = useQuery({
    queryKey: ["pharmacy-marketplace-facets", workspaceScope?.tenantId, facetParams],
    queryFn: () => fetchPharmacyMarketplaceFacets(facetParams),
    enabled: pharmacyApiEnabled,
  });

  const { data, isLoading, isFetching, isError, error, refetch } = useQuery({
    queryKey: ["pharmacy-marketplace-products", workspaceScope?.tenantId, queryParams],
    queryFn: () => listPharmacyMarketplaceProducts(queryParams),
    placeholderData: keepPreviousData,
    enabled: pharmacyApiEnabled,
  });

  const visibilityMutation = useMutation({
    mutationFn: (item: ApiPharmacyMarketplaceProduct) =>
      upsertPharmacyMarketplaceListing(item.stockItemId, {
        isPubliclyVisible: !item.isPubliclyVisible,
        publicTitle: item.publicTitle,
        regulatoryType: item.regulatoryType ?? "parapharmacy",
      }),
    onSettled: () => {
      setVisibilityTarget(null);
      queryClient.invalidateQueries({ queryKey: ["pharmacy-marketplace-products"] });
    },
  });

  const totalPages = Math.max(1, Math.ceil((data?.total ?? 0) / itemsPerPage));

  const clearFilters = () => {
    setFilters(DEFAULT_FILTERS);
    setSearch("");
  };

  const filterPanel = (
    <MarketplaceProductFilterPanel
      filters={filters}
      onChange={setFilters}
      onClear={clearFilters}
      hasActiveFilters={marketplaceHasActiveFilters(filters)}
      facets={facets}
      facetsLoading={facetsLoading}
    />
  );

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-semibold tracking-tight">Marketplace products</h1>
        <p className="mt-1 text-sm text-muted-foreground">
          Manage OTC and parapharmacy items from your inventory that may be exposed on the
          public marketplace later. Prescription, secured, and controlled products never
          appear here.
        </p>
      </div>

      <MarketplaceEntitlementBanner
        entitlements={entitlements}
        loading={entitlementsLoading}
      />

      <div className="rounded-2xl border border-gray-200 bg-gradient-to-br from-violet-50 via-white to-fuchsia-50 p-4 shadow-sm lg:p-6">
        <CatalogBrowseLayout
          className="px-0 py-0"
          sidebar={<CatalogFilterSidebar>{filterPanel}</CatalogFilterSidebar>}
        >
          <div className="rounded-2xl border border-gray-200 bg-white p-6 shadow-sm">
            <div className="flex flex-col gap-4 lg:flex-row">
              <CatalogSearchBar
                value={search}
                onChange={setSearch}
                placeholder="Search title, name, code…"
              />
              <div className="flex gap-3">
                <Sheet open={mobileFiltersOpen} onOpenChange={setMobileFiltersOpen}>
                  <SheetTrigger asChild>
                    <Button variant="outline" className="border-gray-300 px-4 lg:hidden">
                      <Filter className="mr-2 h-4 w-4" />
                      Filters
                      {hasActiveFilters ? (
                        <Badge className="ml-2 bg-violet-600">!</Badge>
                      ) : null}
                    </Button>
                  </SheetTrigger>
                  <SheetContent side="left" className="w-80 overflow-y-auto">
                    <SheetHeader>
                      <SheetTitle>Filters</SheetTitle>
                      <SheetDescription>
                        Narrow sellable marketplace products for this pharmacy.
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
                  <Badge variant="secondary" className="bg-violet-100 text-violet-700">
                    Search: {debouncedSearch}
                    <button type="button" className="ml-2" onClick={() => setSearch("")}>
                      <X className="h-3 w-3" />
                    </button>
                  </Badge>
                ) : null}
                {filters.catalogSegment ? (
                  <Badge variant="secondary" className="bg-violet-100 text-violet-700">
                    {filters.catalogSegment}
                    <button
                      type="button"
                      className="ml-2"
                      onClick={() =>
                        setFilters({
                          ...filters,
                          catalogSegment: undefined,
                          listingSubcategory: undefined,
                        })
                      }
                    >
                      <X className="h-3 w-3" />
                    </button>
                  </Badge>
                ) : null}
                {filters.listingSubcategory ? (
                  <Badge variant="secondary" className="bg-violet-100 text-violet-700">
                    {marketplaceSubcategoryLabel(filters.listingSubcategory)}
                    <button
                      type="button"
                      className="ml-2"
                      onClick={() =>
                        setFilters({ ...filters, listingSubcategory: undefined })
                      }
                    >
                      <X className="h-3 w-3" />
                    </button>
                  </Badge>
                ) : null}
              </div>
            ) : null}

            {isFetching && !isLoading ? (
              <p className="mt-3 text-xs text-muted-foreground">Refreshing…</p>
            ) : null}
          </div>

          {bootstrapping ? <LoadingPanel label="Loading marketplace products…" /> : null}
          {needsPharmacyWorkspace ? (
            <ErrorPanel
              title="Pharmacy workspace required"
              message="Select your pharmacy workspace, then try again."
            />
          ) : null}

          {pharmacyApiEnabled && isLoading ? (
            <LoadingPanel label="Loading marketplace products…" />
          ) : null}
          {isError ? (
            <ErrorPanel
              title="Couldn't load marketplace products."
              error={error}
              onRetry={() => refetch()}
            />
          ) : null}

          {pharmacyApiEnabled && data && !isLoading ? (
            <>
              <p className="text-gray-600">
                {data.total} eligible product{data.total === 1 ? "" : "s"}
              </p>

              {data.items.length === 0 ? (
                <EmptyState
                  title={hasActiveFilters ? "No matches" : "No eligible products"}
                  description={
                    hasActiveFilters
                      ? "No marketplace-eligible stock rows match your filters."
                      : "Add OTC or parapharmacy items to inventory first. Rx and controlled medicines are excluded."
                  }
                />
              ) : (
                <CatalogProductGrid viewMode={viewMode}>
                  {data.items.map((item) => (
                    <MarketplaceProductBrowseCard
                      key={marketplaceProductItemKey(item)}
                      item={item}
                      viewMode={viewMode}
                      onOpenDetail={() =>
                        navigate(`/pharmacy/marketplace-products/${item.stockItemId}`)}
                      onToggleVisibility={() => {
                        setVisibilityTarget(item.stockItemId);
                        visibilityMutation.mutate(item);
                      }}
                      onEditListing={() => {
                        setEditItem(item);
                        setEditOpen(true);
                      }}
                      onPreview={() => {
                        setPreviewItem(item);
                        setPreviewOpen(true);
                      }}
                      visibilityPending={
                        visibilityMutation.isPending &&
                        visibilityTarget === item.stockItemId
                      }
                    />
                  ))}
                </CatalogProductGrid>
              )}

              {data.total > 0 ? (
                <CatalogPagination
                  currentPage={currentPage}
                  totalPages={totalPages}
                  itemsPerPage={itemsPerPage}
                  onPageChange={setCurrentPage}
                  onItemsPerPageChange={setItemsPerPage}
                />
              ) : null}
            </>
          ) : null}
        </CatalogBrowseLayout>
      </div>

      <MarketplaceProductEditDialog
        item={editItem}
        open={editOpen}
        onOpenChange={setEditOpen}
      />
      <MarketplaceProductPreviewDialog
        item={previewItem}
        open={previewOpen}
        onOpenChange={setPreviewOpen}
      />
    </div>
  );
}

export default function PharmacyMarketplaceProductsPage() {
  return (
    <ProtectedRoute allowedRoles={["pharmacist", "pharmacy_owner", "superadmin"]}>
      <PharmacyMarketplaceProductsInner />
    </ProtectedRoute>
  );
}
