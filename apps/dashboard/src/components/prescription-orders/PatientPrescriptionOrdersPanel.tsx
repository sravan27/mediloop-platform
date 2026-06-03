import { Link } from "react-router-dom";
import { useQuery } from "@tanstack/react-query";
import { Button } from "@/components/ui/button";
import { TableCell, TableRow } from "@/components/ui/table";
import { LoadingPanel } from "@/components/prescriptions/LoadingPanel";
import { ErrorPanel } from "@/components/prescriptions/ErrorPanel";
import {
  listPatientPrescriptionOrders,
  type PatientOrderListItem,
} from "@/services/prescriptionOrdersApi";
import {
  displayStatusLabel,
  formatDate,
  formatMoney,
  resolveDisplayStatus,
} from "@/lib/prescription-orders/orderStatusCopy";

const AWAITING_PAYMENT_STATUSES = new Set([
  "awaiting_payment",
]);

function statusLabel(order: PatientOrderListItem): string {
  return displayStatusLabel(resolveDisplayStatus(order.status));
}

function filterOrders(
  orders: PatientOrderListItem[],
  tab: "orders" | "payments",
): PatientOrderListItem[] {
  if (tab === "payments") {
    return orders.filter((o) => AWAITING_PAYMENT_STATUSES.has(o.status));
  }
  return orders;
}

export function PatientPrescriptionOrdersPanel({
  activeTab,
}: {
  activeTab: "orders" | "payments";
}) {
  const { data, isLoading, isError, error, refetch } = useQuery({
    queryKey: ["prescription-orders", "patient-list"],
    queryFn: listPatientPrescriptionOrders,
    staleTime: 30_000,
    refetchInterval: (query) => {
      const rows = query.state.data ?? [];
      return rows.some((o) => o.status === "awaiting_payment") ? 10_000 : false;
    },
  });

  if (isLoading) {
    return (
      <TableRow>
        <TableCell colSpan={5}>
          <LoadingPanel label="Loading your orders…" />
        </TableCell>
      </TableRow>
    );
  }

  if (isError) {
    return (
      <TableRow>
        <TableCell colSpan={5}>
          <ErrorPanel error={error} onRetry={() => refetch()} />
        </TableCell>
      </TableRow>
    );
  }

  const orders = filterOrders(data ?? [], activeTab);

  if (!orders.length) {
    return (
      <TableRow>
        <TableCell colSpan={5} className="py-8 text-center text-sm text-muted-foreground">
          {activeTab === "payments"
            ? "No orders awaiting payment."
            : "No prescription orders yet."}
        </TableCell>
      </TableRow>
    );
  }

  return (
    <>
      {orders.map((order) => (
        <TableRow key={order.id}>
          <TableCell className="font-mono text-xs">
            {order.id.slice(0, 8)}…
          </TableCell>
          <TableCell>{formatDate(order.createdAt)}</TableCell>
          <TableCell>{statusLabel(order)}</TableCell>
          <TableCell className="text-right">
            {formatMoney(order.patientDueAmount, order.currencyCode)}
          </TableCell>
          <TableCell className="text-right">
            <Button variant="outline" size="sm" asChild>
              <Link
                to={`/orders/${order.id}/status`}
                state={{ preserveAuth: true, keepSidebar: true }}
              >
                {order.status === "awaiting_payment"
                  ? "Review & pay"
                  : "View status"}
              </Link>
            </Button>
          </TableCell>
        </TableRow>
      ))}
    </>
  );
}
