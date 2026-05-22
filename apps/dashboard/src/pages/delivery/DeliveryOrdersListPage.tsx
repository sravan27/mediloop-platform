/**
 * Delivery operational queue — logistics only (no clinical data).
 */

import * as React from "react";
import { Link, useSearchParams } from "react-router-dom";
import { useQuery } from "@tanstack/react-query";
import { format } from "date-fns";

import { DeliveryStatusBadge } from "@/components/delivery/DeliveryStatusBadge";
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
import { DELIVERY_QUEUE_FILTERS } from "@/lib/navigation/deliveryOperationalNav";
import {
  listDeliveryOrders,
  type ApiDeliveryOperationalListItem,
  type DeliveryOperationalQueue,
} from "@/services/deliveryApi";

function formatDate(iso: string | null | undefined): string {
  if (!iso) return "—";
  try {
    return format(new Date(iso), "PP p");
  } catch {
    return iso;
  }
}

function DeliveryOrdersListInner() {
  const [searchParams, setSearchParams] = useSearchParams();
  const queueParam = searchParams.get("queue") ?? "all";
  const queue: DeliveryOperationalQueue =
    DELIVERY_QUEUE_FILTERS.some((o) => o.value === queueParam)
      ? (queueParam as DeliveryOperationalQueue)
      : "all";

  const { data, isLoading, isError, error, refetch } = useQuery({
    queryKey: ["delivery-orders", queue],
    queryFn: () =>
      listDeliveryOrders({
        queue: queue === "all" ? undefined : queue,
        limit: 100,
      }),
  });

  const items = data?.items ?? [];

  return (
    <div className="space-y-4" data-testid="delivery-orders-page">
      <div>
        <h1 className="text-2xl font-semibold tracking-tight">Deliveries</h1>
        <p className="text-sm text-muted-foreground">
          Pickup, transit, and handover for pharmacy parcels — logistics data
          only.
        </p>
      </div>

      <div className="flex flex-wrap gap-2">
        {DELIVERY_QUEUE_FILTERS.map((chip) => (
          <Button
            key={chip.value}
            type="button"
            size="sm"
            variant={queue === chip.value ? "default" : "outline"}
            onClick={() => {
              const next = new URLSearchParams(searchParams);
              if (chip.value === "all") next.delete("queue");
              else next.set("queue", chip.value);
              setSearchParams(next);
            }}
          >
            {chip.label}
          </Button>
        ))}
      </div>

      <Card>
        <CardHeader className="py-3">
          <CardTitle className="text-sm font-medium">Queue</CardTitle>
        </CardHeader>
        <CardContent className="p-0">
          {isLoading ? (
            <div className="p-6">
              <LoadingPanel label="Loading deliveries…" />
            </div>
          ) : isError ? (
            <div className="p-6">
              <ErrorPanel error={error} onRetry={() => refetch()} />
            </div>
          ) : items.length === 0 ? (
            <EmptyState
              title="No deliveries in this queue"
              description="New sealed packages from pharmacies will appear when ready for pickup."
            />
          ) : (
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Package</TableHead>
                  <TableHead>Pickup</TableHead>
                  <TableHead>Area</TableHead>
                  <TableHead>Courier</TableHead>
                  <TableHead>SLA</TableHead>
                  <TableHead>Status</TableHead>
                  <TableHead>Updated</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {items.map((row: ApiDeliveryOperationalListItem) => (
                  <TableRow key={row.deliveryId}>
                    <TableCell>
                      <Link
                        className="font-medium text-primary hover:underline"
                        to={`/delivery/orders/${row.deliveryId}`}
                      >
                        {row.packageReference}
                      </Link>
                    </TableCell>
                    <TableCell className="max-w-[200px] truncate">
                      {row.logistics.pharmacyPickupLabel}
                    </TableCell>
                    <TableCell>
                      {row.logistics.deliveryAreaLabel ?? "—"}
                    </TableCell>
                    <TableCell className="text-sm">
                      {row.assignment.courierDisplayName ?? "—"}
                    </TableCell>
                    <TableCell className="text-sm capitalize">
                      {row.sla.slaStatus?.replace("_", " ") ?? "—"}
                    </TableCell>
                    <TableCell>
                      <DeliveryStatusBadge status={row.deliveryStatus} />
                    </TableCell>
                    <TableCell className="text-muted-foreground text-sm">
                      {formatDate(row.updatedAt)}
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

export default function DeliveryOrdersListPage() {
  return <DeliveryOrdersListInner />;
}
