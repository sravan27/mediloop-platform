/**
 * Pharmacy inventory — tenant-scoped stock browse.
 * Uses shared @mediloop/catalog-ui browse shell; movements/adjustments stay in the drawer.
 */

import * as React from "react";
import { Link } from "react-router-dom";
import { useQuery, keepPreviousData } from "@tanstack/react-query";
import { Filter, X } from "lucide-react";
import {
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
import { Card, CardContent } from "@/components/ui/card";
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
import { InventoryBrowseCard } from "@/components/pharmacy/InventoryBrowseCard";
import { InventoryFilterPanel } from "@/components/pharmacy/InventoryFilterPanel";
import { InventoryStatsBar } from "@/components/pharmacy/InventoryStatsBar";
import { PharmacyInventoryStockDrawer } from "@/components/pharmacy/PharmacyInventoryStockDrawer";
import { LinkStockToMedicationCatalogDialog } from "@/components/pharmacy/LinkStockToMedicationCatalogDialog";
import {
  invalidatePharmacyStockQueries,
  PHARMACY_STOCK_QUERY_ROOT,
} from "@/lib/pharmacy/pharmacyStockQueries";
import {
  buildInventoryListParams,
  inventoryHasActiveFilters,
  type InventoryBrowseFilters,
  type InventorySortKey,
} from "@/lib/pharmacy/inventoryBrowseLogic";
import { inventoryItemKey } from "@/lib/pharmacy/inventoryPresentationAdapter";
import {
  getPharmacyStockSummary,
  listPharmacyStock,
  type ApiPharmacyStockListItem,
} from "@/services/pharmacyInventoryApi";

const SORT_OPTIONS: CatalogSortOption[] = [
  { value: "low_stock-asc", label: "Low stock first" },
  { value: "name-asc", label: "Name (A-Z)" },
  { value: "name-desc", label: "Name (Z-A)" },
  { value: "updated-desc", label: "Recently updated" },
];

const DEFAULT_FILTERS: InventoryBrowseFilters = { status: "all" };

/** Matches @mediloop/catalog-ui browse shell (w-72 sidebar + gap-8). */
const BROWSE_SHELL_CLASS = "mx-auto max-w-7xl px-6 lg:px-8";
const BROWSE_GRID_CLASS =
  "grid grid-cols-1 gap-x-8 gap-y-6 lg:grid-cols-[18rem_minmax(0,1fr)]";
const BROWSE_MAIN_CLASS = "min-w-0 space-y-6";

function parseSortValue(value: string): {
  sortBy: InventorySortKey;
  sortDir: "asc" | "desc";
} {
  const [sortBy, sortDir] = value.split("-") as [InventorySortKey, "asc" | "desc"];
  return { sortBy: sortBy ?? "low_stock", sortDir: sortDir ?? "asc" };
}

function PharmacyInventoryListInner() {
  const {
    enabled: pharmacyApiEnabled,
    bootstrapping,
    needsPharmacyWorkspace,
  } = usePharmacyOperationalApi();
  const workspaceScope = usePharmacyWorkspaceQueryScope();
  const [search, setSearch] = React.useState("");
  const [debouncedSearch, setDebouncedSearch] = React.useState("");
  const [filters, setFilters] = React.useState<InventoryBrowseFilters>(DEFAULT_FILTERS);
  const [sortValue, setSortValue] = React.useState("low_stock-asc");
  const [viewMode, setViewMode] = React.useState<CatalogViewMode>("grid");
  const [currentPage, setCurrentPage] = React.useState(1);
  const [itemsPerPage, setItemsPerPage] = React.useState(20);
  const [mobileFiltersOpen, setMobileFiltersOpen] = React.useState(false);
  const [selectedItem, setSelectedItem] =
    React.useState<ApiPharmacyStockListItem | null>(null);
  const [drawerOpen, setDrawerOpen] = React.useState(false);
  const [linkItem, setLinkItem] = React.useState<ApiPharmacyStockListItem | null>(null);
  const [linkDialogOpen, setLinkDialogOpen] = React.useState(false);

  React.useEffect(() => {
    const timer = setTimeout(() => setDebouncedSearch(search.trim()), 300);
    return () => clearTimeout(timer);
  }, [search]);

  React.useEffect(() => {
    setCurrentPage(1);
  }, [debouncedSearch, filters, sortValue, itemsPerPage]);

  const { sortBy, sortDir } = parseSortValue(sortValue);
  const activeFilters = { ...filters, search: debouncedSearch };
  const hasActiveFilters = inventoryHasActiveFilters(activeFilters);

  const queryParams = buildInventoryListParams(
    activeFilters,
    sortBy,
    sortDir,
    currentPage,
    itemsPerPage,
  );

  const { data: summary, refetch: refetchSummary } = useQuery({
    queryKey: [...PHARMACY_STOCK_QUERY_ROOT, "summary", workspaceScope?.tenantId],
    queryFn: () => getPharmacyStockSummary(),
    enabled: pharmacyApiEnabled,
  });

  const { data, isLoading, isFetching, isError, error, refetch } = useQuery({
    queryKey: [...PHARMACY_STOCK_QUERY_ROOT, workspaceScope?.tenantId, queryParams],
    queryFn: () => listPharmacyStock(queryParams),
    placeholderData: keepPreviousData,
    enabled: pharmacyApiEnabled,
  });

  const totalPages = Math.max(1, Math.ceil((data?.total ?? 0) / itemsPerPage));

  const clearFilters = () => {
    setFilters(DEFAULT_FILTERS);
    setSearch("");
  };

  const openDrawer = (item: ApiPharmacyStockListItem) => {
    setSelectedItem(item);
    setDrawerOpen(true);
  };

  const filterPanel = (
    <InventoryFilterPanel
      filters={filters}
      onChange={setFilters}
      onClear={clearFilters}
      hasActiveFilters={inventoryHasActiveFilters(filters)}
    />
  );

  return (
    <div className="space-y-6">
      <div className={BROWSE_SHELL_CLASS}>
        <h1 className="text-2xl font-semibold tracking-tight">Pharmacy inventory</h1>
        <p className="mt-1 text-sm text-muted-foreground">
          Your pharmacy&apos;s private stock on hand — not the national Medication
          Databank reference catalog. Open a row to view movement history or record
          a manual adjustment. No supplier reorder or marketplace checkout here.
        </p>
      </div>

      {(summary?.lowStockCount ?? 0) > 0 ? (
        <div className={BROWSE_SHELL_CLASS}>
          <Card className="border-amber-200 bg-amber-50/80 dark:border-amber-900 dark:bg-amber-950/40">
            <CardContent className="flex flex-wrap items-center justify-between gap-3 py-4">
              <div>
                <p className="font-medium text-amber-950 dark:text-amber-100">
                  {summary!.lowStockCount} item
                  {summary!.lowStockCount === 1 ? "" : "s"} at or below reorder threshold
                </p>
                <p className="text-sm text-amber-900/80 dark:text-amber-200/80">
                  {summary!.pendingReorderProposalCount > 0
                    ? `${summary!.pendingReorderProposalCount} pending reorder proposal${
                        summary!.pendingReorderProposalCount === 1 ? "" : "s"
                      }`
                    : "Review reorder proposals when ready."}
                </p>
              </div>
              <Link
                to="/pharmacy/reorder-proposals"
                className="inline-flex h-9 items-center rounded-md bg-amber-900 px-4 text-sm font-medium text-amber-50 hover:bg-amber-800 dark:bg-amber-100 dark:text-amber-950 dark:hover:bg-amber-200"
              >
                View reorder proposals
              </Link>
            </CardContent>
          </Card>
        </div>
      ) : null}

      <section className={BROWSE_SHELL_CLASS}>
        <div className={BROWSE_GRID_CLASS}>
          {pharmacyApiEnabled ? (
            <div className="lg:col-span-2">
              <InventoryStatsBar summary={summary} />
            </div>
          ) : null}

          <aside className="hidden lg:block">
            <CatalogFilterSidebar>{filterPanel}</CatalogFilterSidebar>
          </aside>

          <div className={BROWSE_MAIN_CLASS}>
            <div className="rounded-lg border border-gray-200 bg-white p-6 shadow-sm">
              <div className="flex flex-col gap-4 lg:flex-row">
                <CatalogSearchBar
                  value={search}
                  onChange={setSearch}
                  placeholder="Search name, code, batch…"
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
                              filters.status !== "all" ? filters.status : null,
                              filters.lowStock,
                              filters.underOrder,
                              filters.discontinued,
                              debouncedSearch,
                            ].filter(Boolean).length}
                          </Badge>
                        ) : null}
                      </Button>
                    </SheetTrigger>
                    <SheetContent side="left" className="w-80 overflow-y-auto">
                      <SheetHeader>
                        <SheetTitle>Filters</SheetTitle>
                        <SheetDescription>
                          Narrow pharmacy stock rows for this workspace.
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
                  {filters.status && filters.status !== "all" ? (
                    <Badge variant="secondary" className="bg-teal-100 text-teal-700">
                      Status: {filters.status.replaceAll("_", " ")}
                      <button
                        type="button"
                        className="ml-2"
                        onClick={() => setFilters({ ...filters, status: "all" })}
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

            {bootstrapping ? <LoadingPanel label="Loading inventory…" /> : null}
            {needsPharmacyWorkspace ? (
              <ErrorPanel
                title="Pharmacy workspace required"
                message="Select your pharmacy in the workspace switcher at the top of the page, then try again."
              />
            ) : null}

            {pharmacyApiEnabled && isLoading ? (
              <LoadingPanel label="Loading inventory…" />
            ) : null}
            {isError ? (
              <ErrorPanel
                title="Couldn't load inventory."
                error={error}
                onRetry={() => refetch()}
              />
            ) : null}

            {pharmacyApiEnabled && data && !isLoading ? (
              <>
                <div className="flex items-center justify-between">
                  <p className="text-gray-600">
                    {data.total} item{data.total === 1 ? "" : "s"}
                  </p>
                </div>

                {data.items.length === 0 ? (
                  <EmptyState
                    title={
                      hasActiveFilters ? "No matches" : "No stock items yet"
                    }
                    description={
                      hasActiveFilters
                        ? "No rows match the current filters for this pharmacy."
                        : "Add medications from the Medication Databank to start building your pharmacy stock."
                    }
                    action={
                      hasActiveFilters ? undefined : (
                        <Button
                          asChild
                          className="bg-gradient-to-r from-teal-600 to-cyan-600 text-white hover:from-teal-700 hover:to-cyan-700"
                        >
                          <Link to="/pharmacy/medication-catalog">
                            Open Medication Databank
                          </Link>
                        </Button>
                      )
                    }
                  />
                ) : (
                  <CatalogProductGrid viewMode={viewMode}>
                    {data.items.map((item) => (
                      <InventoryBrowseCard
                        key={inventoryItemKey(item)}
                        item={item}
                        viewMode={viewMode}
                        onOpenDetail={() => openDrawer(item)}
                        onLinkCatalog={(event) => {
                          event.stopPropagation();
                          setLinkItem(item);
                          setLinkDialogOpen(true);
                        }}
                      />
                    ))}
                  </CatalogProductGrid>
                )}

                {data.total > 0 ? (
                  <CatalogPagination
                    currentPage={currentPage}
                    totalPages={totalPages}
                    itemsPerPage={itemsPerPage}
                    totalItems={data.total}
                    onPageChange={setCurrentPage}
                    onPageSizeChange={setItemsPerPage}
                  />
                ) : null}
              </>
            ) : null}
          </div>
        </div>
      </section>

      <PharmacyInventoryStockDrawer
        item={selectedItem}
        open={drawerOpen}
        onOpenChange={(next) => {
          setDrawerOpen(next);
          if (!next) setSelectedItem(null);
        }}
      />

      <LinkStockToMedicationCatalogDialog
        stockItem={linkItem}
        open={linkDialogOpen}
        onOpenChange={setLinkDialogOpen}
        onSuccess={async () => {
          await refetch();
          await refetchSummary();
        }}
      />
    </div>
  );
}

const PharmacyInventoryListPage = () => (
  <ProtectedRoute allowedRoles={["pharmacist", "pharmacy_owner", "superadmin"]}>
    <PharmacyInventoryListInner />
  </ProtectedRoute>
);

export default PharmacyInventoryListPage;
