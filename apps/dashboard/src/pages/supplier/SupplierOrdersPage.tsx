/**
 * Supplier portal — inbound purchase order list (Track A P3).
 */

import * as React from "react";
import { Link, useSearchParams } from "react-router-dom";
import { useQuery } from "@tanstack/react-query";
import { format } from "date-fns";

import { SupplierOrderStatusBadge } from "@/components/supplier/SupplierOrderStatusBadge";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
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
import {
  SUPPLIER_PORTAL_STATUS_FILTERS,
  supplierPortalListEmptyCopy,
} from "@/lib/supplier/supplierOrderListCopy";
import {
  listSupplierPortalOrders,
  type ApiSanitizedSupplierOrderListItem,
  type SupplierPortalOrderStatus,
} from "@/services/supplierApi";
import { PrescriptionsApiError } from "@/services/prescriptionsApi";

function formatDate(iso: string | null | undefined): string {
  if (!iso) return "—";
  try {
    return format(new Date(iso), "PP");
  } catch {
    return iso;
  }
}

function SupplierOrdersInner() {
  const [searchParams, setSearchParams] = useSearchParams();
  const statusParam = searchParams.get("status") ?? "all";
  const status: SupplierPortalOrderStatus | "all" =
    SUPPLIER_PORTAL_STATUS_FILTERS.some((o) => o.value === statusParam)
      ? (statusParam as SupplierPortalOrderStatus | "all")
      : "all";

  const { data, isLoading, isError, error, refetch } = useQuery({
    queryKey: ["supplier-portal-orders", status],
    queryFn: () =>
      listSupplierPortalOrders({
        status: status === "all" ? undefined : status,
        limit: 100,
      }),
  });

  const items = data?.items ?? [];
  const inactive =
    error instanceof PrescriptionsApiError &&
    error.code === "supplier_tenant_not_active";

  return (
    <div className="space-y-4" data-testid="supplier-orders-page">
      <div>
        <h1 className="text-2xl font-semibold tracking-tight">
          Inbound purchase orders
        </h1>
        <p className="text-sm text-muted-foreground">
          Fulfil pharmacy orders assigned to your supplier workspace.
        </p>
      </div>

      {inactive && (
        <div
          className="rounded-md border border-amber-200 bg-amber-50 px-4 py-3 text-sm text-amber-950"
          data-testid="supplier-inactive-banner"
          role="alert"
        >
          Your supplier workspace is not active. Contact your administrator to
          restore access.
        </div>
      )}

      <div className="flex flex-wrap gap-2">
        {SUPPLIER_PORTAL_STATUS_FILTERS.map((chip) => (
          <Button
            key={chip.value}
            type="button"
            size="sm"
            variant={status === chip.value ? "default" : "outline"}
            onClick={() => {
              const next = new URLSearchParams(searchParams);
              if (chip.value === "all") next.delete("status");
              else next.set("status", chip.value);
              setSearchParams(next);
            }}
          >
            {chip.label}
          </Button>
        ))}
      </div>

      <Card>
        <CardHeader className="py-3">
          <CardTitle className="text-sm font-medium">Orders</CardTitle>
        </CardHeader>
        <CardContent className="pt-0">
          {isLoading && <LoadingPanel label="Loading orders…" />}
          {isError && !inactive && (
            <ErrorPanel
              message={
                error instanceof PrescriptionsApiError
                  ? error.message
                  : "Could not load supplier orders."
              }
              onRetry={() => refetch()}
            />
          )}
          {!isLoading && !isError && items.length === 0 && (
            <EmptyState {...supplierPortalListEmptyCopy(status)} />
          )}
          {!isLoading && !isError && items.length > 0 && (
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Pharmacy</TableHead>
                  <TableHead>Account</TableHead>
                  <TableHead>Status</TableHead>
                  <TableHead className="text-right">Lines</TableHead>
                  <TableHead>Submitted</TableHead>
                  <TableHead />
                </TableRow>
              </TableHeader>
              <TableBody>
                {items.map((row: ApiSanitizedSupplierOrderListItem) => (
                  <TableRow key={row.supplierOrderId}>
                    <TableCell className="font-medium">
                      {row.pharmacyDisplayName}
                    </TableCell>
                    <TableCell className="text-muted-foreground">
                      {row.buyerAccountCode ?? "—"}
                    </TableCell>
                    <TableCell>
                      <SupplierOrderStatusBadge status={row.status} />
                    </TableCell>
                    <TableCell className="text-right tabular-nums">
                      {row.lineCount}
                    </TableCell>
                    <TableCell>{formatDate(row.submittedAt)}</TableCell>
                    <TableCell className="text-right">
                      <Button variant="link" className="h-auto p-0" asChild>
                        <Link
                          to={`/supplier/orders/${row.supplierOrderId}`}
                        >
                          View
                        </Link>
                      </Button>
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          )}
        </CardContent>
      </Card>
    </div>
  );
}

export default SupplierOrdersInner;
