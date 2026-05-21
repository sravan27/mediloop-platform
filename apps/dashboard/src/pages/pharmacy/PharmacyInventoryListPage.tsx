/**
 * Inventory PR A — read-only pharmacy stock list.
 *
 * Backed by GET /api/pharmacy/stock (tenant-scoped). No stock mutations,
 * supplier orders, marketplace catalog, or prescription preparation actions.
 */

import * as React from "react";
import { Link, useSearchParams } from "react-router-dom";
import { useQuery, keepPreviousData } from "@tanstack/react-query";
import { format } from "date-fns";

import ProtectedRoute from "@/components/routing/ProtectedRoute";
import PharmacistLayout from "@/components/layout/PharmacistLayout";
import { usePharmacyOperationalApi } from "@/hooks/auth/useWorkspaceContext";
import { usePharmacyWorkspaceQueryScope } from "@/hooks/auth/useAutoPharmacyOperationalWorkspace";
import { PharmacyStockStatusBadge } from "@/components/pharmacy/PharmacyStockStatusBadge";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Checkbox } from "@/components/ui/checkbox";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { EmptyState } from "@/components/prescriptions/EmptyState";
import { ErrorPanel } from "@/components/prescriptions/ErrorPanel";
import { LoadingPanel } from "@/components/prescriptions/LoadingPanel";
import { PharmacyInventoryStockDrawer } from "@/components/pharmacy/PharmacyInventoryStockDrawer";
import { LinkStockToMedicationCatalogDialog } from "@/components/pharmacy/LinkStockToMedicationCatalogDialog";
import { Button } from "@/components/ui/button";
import {
  getPharmacyStockSummary,
  listPharmacyStock,
  type ApiPharmacyStockListItem,
  type PharmacyStockAvailabilityStatus,
} from "@/services/pharmacyInventoryApi";

const PAGE_LIMIT = 100;

const STATUS_OPTIONS: {
  value: PharmacyStockAvailabilityStatus | "all";
  label: string;
}[] = [
  { value: "all", label: "All statuses" },
  { value: "in_stock", label: "In stock" },
  { value: "low_stock", label: "Low stock" },
  { value: "out_of_stock", label: "Out of stock" },
  { value: "under_order", label: "Under order" },
  { value: "not_stocked_anymore", label: "Discontinued" },
  { value: "generic_available", label: "Generic available" },
  { value: "requires_special_order", label: "Special order" },
  { value: "controlled_stock_requires_validation", label: "Controlled" },
  { value: "unknown", label: "Unknown" },
];

function formatDate(iso: string | null | undefined): string {
  if (!iso) return "—";
  try {
    return format(new Date(iso), "PP p");
  } catch {
    return iso;
  }
}

function supplierHint(row: ApiPharmacyStockListItem): string {
  if (row.hasPendingSupplierOrder) {
    return row.expectedRestockDate
      ? `Supplier order in progress · ETA ${row.expectedRestockDate}`
      : "Supplier order in progress";
  }
  if (row.availabilityStatus === "under_order") return "Marked under order";
  return "—";
}

function PharmacyInventoryListInner() {
  const {
    enabled: pharmacyApiEnabled,
    bootstrapping,
    needsPharmacyWorkspace,
  } = usePharmacyOperationalApi();
  const workspaceScope = usePharmacyWorkspaceQueryScope();
  const [searchParams, setSearchParams] = useSearchParams();
  const [selectedItem, setSelectedItem] =
    React.useState<ApiPharmacyStockListItem | null>(null);
  const [drawerOpen, setDrawerOpen] = React.useState(false);
  const [linkItem, setLinkItem] = React.useState<ApiPharmacyStockListItem | null>(
    null,
  );
  const [linkDialogOpen, setLinkDialogOpen] = React.useState(false);
  const [searchDraft, setSearchDraft] = React.useState(
    () => searchParams.get("search") ?? "",
  );

  const statusParam = searchParams.get("status") ?? "all";
  const status: PharmacyStockAvailabilityStatus | "all" =
    STATUS_OPTIONS.some((o) => o.value === statusParam)
      ? (statusParam as PharmacyStockAvailabilityStatus | "all")
      : "all";

  const lowStock = searchParams.get("lowStock") === "1";
  const underOrder = searchParams.get("underOrder") === "1";
  const discontinued = searchParams.get("discontinued") === "1";
  const search = searchParams.get("search")?.trim() ?? "";

  const { data: summary } = useQuery({
    queryKey: ["pharmacy", "stock", "summary", workspaceScope?.tenantId],
    queryFn: () => getPharmacyStockSummary(),
    enabled: pharmacyApiEnabled,
  });

  const { data, isLoading, isFetching, isError, error, refetch } = useQuery({
    queryKey: [
      "pharmacy",
      "stock",
      workspaceScope?.tenantId,
      search,
      status,
      lowStock,
      underOrder,
      discontinued,
    ],
    queryFn: () =>
      listPharmacyStock({
        limit: PAGE_LIMIT,
        search: search || undefined,
        status: status === "all" ? undefined : status,
        lowStock: lowStock || undefined,
        underOrder: underOrder || undefined,
        discontinued: discontinued || undefined,
      }),
    placeholderData: keepPreviousData,
    enabled: pharmacyApiEnabled,
  });

  const items = data?.items ?? [];

  const setFlag = (key: string, on: boolean) => {
    const params = new URLSearchParams(searchParams);
    if (on) params.set(key, "1");
    else params.delete(key);
    setSearchParams(params, { replace: true });
  };

  const applySearch = (e: React.FormEvent) => {
    e.preventDefault();
    const params = new URLSearchParams(searchParams);
    const q = searchDraft.trim();
    if (q) params.set("search", q);
    else params.delete("search");
    setSearchParams(params, { replace: true });
  };

  return (
    <div className="min-h-screen bg-muted/30 px-4 py-8">
      <div className="mx-auto max-w-6xl space-y-6">
        <div>
          <h1 className="text-2xl font-semibold">Pharmacy inventory</h1>
          <p className="text-sm text-muted-foreground">
            Stock on hand for this pharmacy workspace. Select a row to view
            movement history or record a manual adjustment. No supplier
            reorder or marketplace checkout here.
          </p>
        </div>

        {(summary?.lowStockCount ?? 0) > 0 && (
          <Card className="border-amber-200 bg-amber-50/80 dark:border-amber-900 dark:bg-amber-950/40">
            <CardContent className="flex flex-wrap items-center justify-between gap-3 py-4">
              <div>
                <p className="font-medium text-amber-950 dark:text-amber-100">
                  {summary!.lowStockCount} item
                  {summary!.lowStockCount === 1 ? "" : "s"} at or below reorder
                  threshold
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
        )}

        <Card>
          <CardHeader>
            <CardTitle className="text-lg">Filters</CardTitle>
          </CardHeader>
          <CardContent className="space-y-4">
            <form
              className="flex flex-wrap items-end gap-3"
              onSubmit={applySearch}
            >
              <div className="min-w-[220px] flex-1 space-y-1">
                <Label htmlFor="stock-search">Product or code</Label>
                <Input
                  id="stock-search"
                  placeholder="Name, SKU / code, batch…"
                  value={searchDraft}
                  onChange={(e) => setSearchDraft(e.target.value)}
                />
              </div>
              <button
                type="submit"
                className="inline-flex h-10 items-center rounded-md bg-primary px-4 text-sm font-medium text-primary-foreground"
              >
                Search
              </button>
            </form>

            <div className="flex flex-wrap items-center gap-4">
              <div className="space-y-1">
                <Label>Stock status</Label>
                <Select
                  value={status}
                  onValueChange={(v) => {
                    const params = new URLSearchParams(searchParams);
                    if (v === "all") params.delete("status");
                    else params.set("status", v);
                    setSearchParams(params, { replace: true });
                  }}
                >
                  <SelectTrigger className="w-48">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    {STATUS_OPTIONS.map((opt) => (
                      <SelectItem key={opt.value} value={opt.value}>
                        {opt.label}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>

              <div className="flex flex-wrap gap-4 pt-6">
                <label className="flex items-center gap-2 text-sm">
                  <Checkbox
                    checked={lowStock}
                    onCheckedChange={(c) => setFlag("lowStock", c === true)}
                  />
                  Low stock
                </label>
                <label className="flex items-center gap-2 text-sm">
                  <Checkbox
                    checked={underOrder}
                    onCheckedChange={(c) => setFlag("underOrder", c === true)}
                  />
                  Under order
                </label>
                <label className="flex items-center gap-2 text-sm">
                  <Checkbox
                    checked={discontinued}
                    onCheckedChange={(c) =>
                      setFlag("discontinued", c === true)}
                  />
                  Discontinued
                </label>
              </div>
            </div>
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle className="text-lg">
              Stock items
              {isFetching ? (
                <span className="ml-2 text-xs font-normal text-muted-foreground">
                  refreshing…
                </span>
              ) : null}
            </CardTitle>
          </CardHeader>
          <CardContent>
            {bootstrapping ? (
              <LoadingPanel label="Loading inventory…" />
            ) : needsPharmacyWorkspace ? (
              <ErrorPanel
                title="Pharmacy workspace required"
                message="Select your pharmacy in the workspace switcher at the top of the page, then try again."
              />
            ) : pharmacyApiEnabled && isLoading ? (
              <LoadingPanel label="Loading inventory…" />
            ) : isError ? (
              <ErrorPanel
                title="Couldn't load inventory."
                error={error}
                onRetry={() => refetch()}
              />
            ) : items.length === 0 ? (
              <EmptyState
                title="No stock items"
                description={
                  search || status !== "all" || lowStock || underOrder ||
                    discontinued
                    ? "No rows match the current filters for this pharmacy."
                    : "Stock rows for this pharmacy will appear here once recorded."
                }
              />
            ) : (
              <Table className="[&_td]:align-top">
                <TableHeader>
                  <TableRow>
                    <TableHead className="min-w-[10rem]">Product</TableHead>
                    <TableHead className="min-w-[8rem]">Databank</TableHead>
                    <TableHead className="font-mono text-xs">Code / batch</TableHead>
                    <TableHead className="text-right">Available</TableHead>
                    <TableHead className="text-right">Reserved</TableHead>
                    <TableHead className="text-right">Reorder at</TableHead>
                    <TableHead>Status</TableHead>
                    <TableHead>Supplier / order</TableHead>
                    <TableHead>Last movement</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {items.map((row) => (
                    <TableRow
                      key={row.id}
                      data-stock-id={row.id}
                      className="cursor-pointer hover:bg-muted/50"
                      onClick={() => {
                        setSelectedItem(row);
                        setDrawerOpen(true);
                      }}
                    >
                      <TableCell className="font-medium text-left">
                        {row.medicationName}
                      </TableCell>
                      <TableCell
                        className="text-sm text-left"
                        onClick={(e) => e.stopPropagation()}
                      >
                        {row.medicationCatalogId ? (
                          <span className="text-muted-foreground">
                            {row.catalogDisplayName ?? "Linked"}
                          </span>
                        ) : (
                          <Button
                            type="button"
                            size="sm"
                            variant="link"
                            className="h-auto p-0"
                            onClick={() => {
                              setLinkItem(row);
                              setLinkDialogOpen(true);
                            }}
                          >
                            Link to medication databank
                          </Button>
                        )}
                      </TableCell>
                      <TableCell className="font-mono text-xs tabular-nums text-left">
                        <div>{row.medicationCode}</div>
                        {row.batchNumber ? (
                          <div className="text-muted-foreground">
                            Batch {row.batchNumber}
                          </div>
                        ) : null}
                      </TableCell>
                      <TableCell className="text-right tabular-nums">
                        {row.quantityAvailable}
                      </TableCell>
                      <TableCell className="text-right tabular-nums">
                        {row.quantityReserved}
                      </TableCell>
                      <TableCell className="text-right tabular-nums">
                        {row.reorderThreshold}
                      </TableCell>
                      <TableCell className="text-left">
                        <PharmacyStockStatusBadge
                          status={row.availabilityStatus}
                          isLowStock={row.isLowStock}
                        />
                      </TableCell>
                      <TableCell className="text-sm text-left">
                        {supplierHint(row)}
                      </TableCell>
                      <TableCell className="text-sm text-left tabular-nums">
                        {formatDate(row.lastMovementAt)}
                      </TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            )}
          </CardContent>
        </Card>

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
          onSuccess={() => refetch()}
        />
      </div>
    </div>
  );
}

const PharmacyInventoryListPage = () => (
  <ProtectedRoute
    allowedRoles={["pharmacist", "pharmacy_owner", "superadmin"]}
  >
    <PharmacistLayout>
      <PharmacyInventoryListInner />
    </PharmacistLayout>
  </ProtectedRoute>
);

export default PharmacyInventoryListPage;
