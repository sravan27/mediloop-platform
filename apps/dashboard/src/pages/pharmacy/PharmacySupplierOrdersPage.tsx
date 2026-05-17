/**
 * Inventory PR C — supplier orders (read; owner create draft).
 */

import * as React from "react";
import { Link, useSearchParams } from "react-router-dom";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { format } from "date-fns";

import ProtectedRoute from "@/components/routing/ProtectedRoute";
import { useAuth } from "@/hooks/auth/useAuth";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import {
  Sheet,
  SheetContent,
  SheetDescription,
  SheetHeader,
  SheetTitle,
} from "@/components/ui/sheet";
import { EmptyState } from "@/components/prescriptions/EmptyState";
import { ErrorPanel } from "@/components/prescriptions/ErrorPanel";
import { LoadingPanel } from "@/components/prescriptions/LoadingPanel";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { SupplierOrderDetailPanel } from "@/components/pharmacy/SupplierOrderDetailPanel";
import {
  SUPPLIER_ORDER_STATUS_FILTERS,
  supplierOrderListEmptyCopy,
} from "@/lib/pharmacy/supplierOrderListCopy";
import {
  createSupplierOrder,
  getSupplierOrder,
  listSupplierOrders,
  receiveSupplierOrder,
  submitSupplierOrder,
  type ApiSupplierOrderListItem,
  type ApiSupplierOrderStockImpact,
  type SupplierOrderStatus,
} from "@/services/pharmacySupplierApi";
import { PrescriptionsApiError } from "@/services/prescriptionsApi";

function formatDate(iso: string | null | undefined): string {
  if (!iso) return "—";
  try {
    return format(new Date(iso), "PP p");
  } catch {
    return iso;
  }
}

function OrderStatusBadge({ status }: { status: SupplierOrderStatus }) {
  const tone =
    status === "draft"
      ? "bg-slate-100 text-slate-800"
      : status === "submitted"
      ? "bg-blue-100 text-blue-900"
      : status === "received"
      ? "bg-emerald-100 text-emerald-900"
      : status === "cancelled"
      ? "bg-red-100 text-red-900"
      : "bg-amber-100 text-amber-900";
  return (
    <span className={`inline-flex rounded-full px-2 py-0.5 text-xs font-medium ${tone}`}>
      {status.replace(/_/g, " ")}
    </span>
  );
}

function PharmacySupplierOrdersInner() {
  const { userRole } = useAuth();
  const canCreate = userRole === "pharmacy_owner" || userRole === "superadmin";
  const canSubmit = canCreate;
  const canReceive =
    userRole === "pharmacist" ||
    userRole === "pharmacy_owner" ||
    userRole === "superadmin";
  const queryClient = useQueryClient();
  const [searchParams, setSearchParams] = useSearchParams();
  const selectedOrderId = searchParams.get("orderId");
  const [createOpen, setCreateOpen] = React.useState(false);
  const [medCode, setMedCode] = React.useState("");
  const [medSystem, setMedSystem] = React.useState("CIP13");
  const [medName, setMedName] = React.useState("");
  const [quantity, setQuantity] = React.useState("");
  const [notes, setNotes] = React.useState("");
  const [actionError, setActionError] = React.useState<string | null>(null);
  const [submitOpen, setSubmitOpen] = React.useState(false);
  const [receiveOpen, setReceiveOpen] = React.useState(false);
  const [lastStockImpacts, setLastStockImpacts] = React.useState<
    ApiSupplierOrderStockImpact[] | null
  >(null);

  const statusParam = searchParams.get("status") ?? "all";
  const status: SupplierOrderStatus | "all" =
    SUPPLIER_ORDER_STATUS_FILTERS.some((o) => o.value === statusParam)
      ? (statusParam as SupplierOrderStatus | "all")
      : "all";

  const { data, isLoading, isError, error, refetch } = useQuery({
    queryKey: ["pharmacy-supplier-orders", status],
    queryFn: () =>
      listSupplierOrders({
        status: status === "all" ? undefined : status,
        limit: 100,
      }),
  });

  const detailQuery = useQuery({
    queryKey: ["pharmacy-supplier-order-detail", selectedOrderId],
    queryFn: () => getSupplierOrder(selectedOrderId!),
    enabled: Boolean(selectedOrderId),
  });

  const submitMutation = useMutation({
    mutationFn: () => submitSupplierOrder(selectedOrderId!),
    onSuccess: async () => {
      setSubmitOpen(false);
      setActionError(null);
      await queryClient.invalidateQueries({ queryKey: ["pharmacy-supplier-orders"] });
      await queryClient.invalidateQueries({
        queryKey: ["pharmacy-supplier-order-detail", selectedOrderId],
      });
    },
    onError: (e: unknown) => {
      setActionError(
        e instanceof PrescriptionsApiError
          ? e.message
          : "Could not submit supplier order.",
      );
    },
  });

  const receiveMutation = useMutation({
    mutationFn: () => receiveSupplierOrder(selectedOrderId!),
    onSuccess: async (result) => {
      setReceiveOpen(false);
      setLastStockImpacts(result.stockImpacts);
      setActionError(null);
      await queryClient.invalidateQueries({ queryKey: ["pharmacy-supplier-orders"] });
      await queryClient.invalidateQueries({
        queryKey: ["pharmacy-supplier-order-detail", selectedOrderId],
      });
      await queryClient.invalidateQueries({ queryKey: ["pharmacy", "stock"] });
    },
    onError: (e: unknown) => {
      setActionError(
        e instanceof PrescriptionsApiError
          ? e.message
          : "Could not receive supplier order.",
      );
    },
  });

  const createMutation = useMutation({
    mutationFn: () =>
      createSupplierOrder({
        notes: notes.trim() || undefined,
        items: [
          {
            medicationCode: medCode.trim(),
            medicationCodeSystem: medSystem,
            medicationName: medName.trim(),
            quantityOrdered: Number(quantity),
          },
        ],
      }),
    onSuccess: async (result) => {
      setCreateOpen(false);
      setMedCode("");
      setMedName("");
      setQuantity("");
      setNotes("");
      setActionError(null);
      await queryClient.invalidateQueries({ queryKey: ["pharmacy-supplier-orders"] });
      const next = new URLSearchParams(searchParams);
      next.set("orderId", result.order.id);
      setSearchParams(next, { replace: true });
    },
    onError: (e: unknown) => {
      setActionError(
        e instanceof PrescriptionsApiError
          ? e.message
          : "Could not create supplier order.",
      );
    },
  });

  const items = data?.items ?? [];
  const emptyCopy = supplierOrderListEmptyCopy(status);
  const activeFilterLabel =
    SUPPLIER_ORDER_STATUS_FILTERS.find((f) => f.value === status)?.label ?? "All";

  const setStatusFilter = (nextStatus: SupplierOrderStatus | "all") => {
    const next = new URLSearchParams(searchParams);
    if (nextStatus === "all") next.delete("status");
    else next.set("status", nextStatus);
    setSearchParams(next, { replace: true });
  };

  const openDetail = (row: ApiSupplierOrderListItem) => {
    setLastStockImpacts(null);
    const next = new URLSearchParams(searchParams);
    next.set("orderId", row.id);
    setSearchParams(next, { replace: true });
  };

  const closeDetail = () => {
    const next = new URLSearchParams(searchParams);
    next.delete("orderId");
    setSearchParams(next, { replace: true });
  };

  return (
    <div className="mx-auto max-w-6xl space-y-6 p-4 md:p-6">
      <div className="flex flex-col gap-2 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <h1 className="text-2xl font-semibold">Supplier orders</h1>
          <p className="text-sm text-muted-foreground">
            Wholesaler restocking orders for your pharmacy stock. Pharmacists
            can receive deliveries; the pharmacy owner creates drafts and
            submits orders to the supplier.
          </p>
        </div>
        <div className="flex gap-2">
          <Button variant="outline" asChild>
            <Link to="/pharmacy/reorder-proposals">Reorder proposals</Link>
          </Button>
          {canCreate && (
            <Button onClick={() => setCreateOpen(true)}>New draft order</Button>
          )}
        </div>
      </div>

      {!canCreate && (
        <p
          className="rounded-md border border-amber-200 bg-amber-50 px-3 py-2 text-sm text-amber-900"
          data-testid="supplier-orders-read-only-banner"
        >
          You have read-only access. Ask your pharmacy owner to place supplier
          orders.
        </p>
      )}

      {actionError && (
        <ErrorPanel message={actionError} onRetry={() => setActionError(null)} />
      )}

      <Card>
        <CardHeader className="space-y-3">
          <div className="flex flex-row flex-wrap items-center justify-between gap-4">
            <CardTitle className="text-base">Orders</CardTitle>
            <span className="text-xs text-muted-foreground">
              Showing: {activeFilterLabel}
            </span>
          </div>
          <div
            className="flex flex-wrap gap-2"
            role="group"
            aria-label="Filter by status"
            data-testid="supplier-order-status-filters"
          >
            {SUPPLIER_ORDER_STATUS_FILTERS.map((filter) => (
              <Button
                key={filter.value}
                size="sm"
                variant={status === filter.value ? "default" : "outline"}
                onClick={() => setStatusFilter(filter.value)}
              >
                {filter.label}
              </Button>
            ))}
          </div>
        </CardHeader>
        <CardContent>
          {isLoading && (
            <LoadingPanel label={`Loading ${activeFilterLabel.toLowerCase()} supplier orders…`} />
          )}
          {isError && (
            <ErrorPanel
              message={
                error instanceof Error
                  ? error.message
                  : `Could not load ${activeFilterLabel.toLowerCase()} supplier orders. Check your connection and try again.`
              }
              onRetry={() => refetch()}
            />
          )}
          {!isLoading && !isError && items.length === 0 && (
            <EmptyState
              title={emptyCopy.title}
              description={emptyCopy.description}
            />
          )}
          {!isLoading && !isError && items.length > 0 && (
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Status</TableHead>
                  <TableHead className="text-right">Lines</TableHead>
                  <TableHead>ETA</TableHead>
                  <TableHead>Created</TableHead>
                  <TableHead className="text-right"> </TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {items.map((row) => (
                  <TableRow
                    key={row.id}
                    className="cursor-pointer"
                    onClick={() => openDetail(row)}
                  >
                    <TableCell>
                      <OrderStatusBadge status={row.status} />
                    </TableCell>
                    <TableCell className="text-right tabular-nums">
                      {row.lineCount}
                    </TableCell>
                    <TableCell>{row.expectedDeliveryDate ?? "—"}</TableCell>
                    <TableCell>{formatDate(row.createdAt)}</TableCell>
                    <TableCell className="text-right">
                      <Button size="sm" variant="ghost">
                        Details
                      </Button>
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          )}
        </CardContent>
      </Card>

      <Sheet open={Boolean(selectedOrderId)} onOpenChange={(o) => !o && closeDetail()}>
        <SheetContent className="w-full overflow-y-auto sm:max-w-2xl">
          <SheetHeader>
            <SheetTitle>Supplier order</SheetTitle>
            <SheetDescription>
              {selectedOrderId ? `Order ${selectedOrderId.slice(0, 8)}…` : ""}
            </SheetDescription>
          </SheetHeader>
          {detailQuery.isLoading && (
            <div className="mt-6">
              <LoadingPanel label="Loading order detail…" />
            </div>
          )}
          {detailQuery.isError && (
            <div className="mt-6">
              <ErrorPanel
                message={
                  detailQuery.error instanceof Error
                    ? detailQuery.error.message
                    : "Could not load this supplier order. It may have been removed or you may not have access."
                }
                onRetry={() => detailQuery.refetch()}
              />
            </div>
          )}
          {detailQuery.data && (
            <div className="mt-6 space-y-4">
              <div className="flex flex-wrap items-center gap-2">
                <OrderStatusBadge status={detailQuery.data.order.status} />
                <span className="text-sm text-muted-foreground">
                  Updated {formatDate(detailQuery.data.order.updatedAt)}
                </span>
              </div>
              <div className="flex flex-wrap gap-2" data-testid="supplier-order-actions">
                {canSubmit && detailQuery.data.order.status === "draft" && (
                  <Button size="sm" onClick={() => setSubmitOpen(true)}>
                    Submit to supplier
                  </Button>
                )}
                {canReceive &&
                  (detailQuery.data.order.status === "submitted" ||
                    detailQuery.data.order.status === "partially_received") && (
                  <Button
                    size="sm"
                    variant="secondary"
                    onClick={() => setReceiveOpen(true)}
                  >
                    Mark received
                  </Button>
                )}
              </div>
              {detailQuery.data.order.notes && (
                <p className="text-sm">{detailQuery.data.order.notes}</p>
              )}
              <SupplierOrderDetailPanel
                detail={detailQuery.data}
                sessionStockImpacts={lastStockImpacts}
              />
            </div>
          )}
        </SheetContent>
      </Sheet>

      <Dialog open={submitOpen} onOpenChange={setSubmitOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Submit supplier order?</DialogTitle>
            <DialogDescription>
              This sends the draft order to your supplier workflow. Stock is not
              updated until you mark the delivery received.
            </DialogDescription>
          </DialogHeader>
          <DialogFooter>
            <Button variant="outline" onClick={() => setSubmitOpen(false)}>
              Cancel
            </Button>
            <Button
              disabled={submitMutation.isPending || !selectedOrderId}
              onClick={() => submitMutation.mutate()}
            >
              Submit order
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <Dialog open={receiveOpen} onOpenChange={setReceiveOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Mark supplier delivery received?</DialogTitle>
            <DialogDescription>
              Remaining quantities on each line will be added to pharmacy stock.
              A stock movement row is recorded for each line received.
            </DialogDescription>
          </DialogHeader>
          <DialogFooter>
            <Button variant="outline" onClick={() => setReceiveOpen(false)}>
              Cancel
            </Button>
            <Button
              disabled={receiveMutation.isPending || !selectedOrderId}
              onClick={() => receiveMutation.mutate()}
            >
              Confirm receipt
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {canCreate && createOpen && (
        <Card>
          <CardHeader>
            <CardTitle className="text-base">New draft supplier order</CardTitle>
          </CardHeader>
          <CardContent className="space-y-4">
            <div className="grid gap-4 sm:grid-cols-2">
              <div className="space-y-2">
                <Label htmlFor="med-name">Medication name</Label>
                <Input
                  id="med-name"
                  value={medName}
                  onChange={(e) => setMedName(e.target.value)}
                />
              </div>
              <div className="space-y-2">
                <Label htmlFor="med-code">Code</Label>
                <Input
                  id="med-code"
                  value={medCode}
                  onChange={(e) => setMedCode(e.target.value)}
                />
              </div>
              <div className="space-y-2">
                <Label htmlFor="med-system">Code system</Label>
                <Input
                  id="med-system"
                  value={medSystem}
                  onChange={(e) => setMedSystem(e.target.value)}
                />
              </div>
              <div className="space-y-2">
                <Label htmlFor="qty">Quantity</Label>
                <Input
                  id="qty"
                  type="number"
                  min={1}
                  value={quantity}
                  onChange={(e) => setQuantity(e.target.value)}
                />
              </div>
            </div>
            <div className="space-y-2">
              <Label htmlFor="order-notes">Notes (optional)</Label>
              <Input
                id="order-notes"
                value={notes}
                onChange={(e) => setNotes(e.target.value)}
              />
            </div>
            <div className="flex gap-2">
              <Button
                disabled={
                  createMutation.isPending ||
                  !medName.trim() ||
                  !medCode.trim() ||
                  !Number(quantity) ||
                  Number(quantity) <= 0
                }
                onClick={() => createMutation.mutate()}
              >
                Create draft
              </Button>
              <Button variant="outline" onClick={() => setCreateOpen(false)}>
                Cancel
              </Button>
            </div>
          </CardContent>
        </Card>
      )}
    </div>
  );
}

export default function PharmacySupplierOrdersPage() {
  return (
    <ProtectedRoute
      allowedRoles={["pharmacist", "pharmacy_owner", "superadmin"]}
    >
      <PharmacySupplierOrdersInner />
    </ProtectedRoute>
  );
}
