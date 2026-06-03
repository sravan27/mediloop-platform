import { Link } from "react-router-dom";
import { useQuery } from "@tanstack/react-query";
import { CreditCard } from "lucide-react";
import { Button } from "@/components/ui/button";
import {
  listPatientPrescriptionOrders,
  type PatientOrderListItem,
} from "@/services/prescriptionOrdersApi";
import {
  displayStatusLabel,
  formatMoney,
  resolveDisplayStatus,
} from "@/lib/prescription-orders/orderStatusCopy";
import useAuth from "@/hooks/auth/useAuth";

function pendingPharmacyOrders(
  orders: PatientOrderListItem[] | undefined,
): PatientOrderListItem[] {
  return (orders ?? []).filter((o) => o.status === "awaiting_payment");
}

export function usePendingPharmacyOrderCount(): number {
  const { userRole } = useAuth();
  const isPatient = userRole === "patient" || userRole == null;
  const { data } = useQuery({
    queryKey: ["prescription-orders", "patient-list", "cart-badge"],
    queryFn: listPatientPrescriptionOrders,
    enabled: isPatient,
    staleTime: 30_000,
    refetchInterval: (query) => {
      const rows = query.state.data ?? [];
      return rows.some((o) => o.status === "awaiting_payment") ? 15_000 : false;
    },
  });
  return pendingPharmacyOrders(data).length;
}

export function PharmacyOrderCartSection({
  onNavigate,
}: {
  onNavigate?: () => void;
}) {
  const { userRole } = useAuth();
  const isPatient = userRole === "patient" || userRole == null;
  const { data, isLoading } = useQuery({
    queryKey: ["prescription-orders", "patient-list", "cart-sheet"],
    queryFn: listPatientPrescriptionOrders,
    enabled: isPatient,
    staleTime: 30_000,
    refetchInterval: (query) => {
      const rows = query.state.data ?? [];
      return rows.some((o) => o.status === "awaiting_payment") ? 15_000 : false;
    },
  });

  if (!isPatient || isLoading) return null;

  const pending = pendingPharmacyOrders(data);
  if (!pending.length) return null;

  return (
    <div
      className="border-b bg-teal-50/50 px-4 py-3"
      data-testid="pharmacy-order-cart-section"
    >
      <div className="mb-2 flex items-center gap-2 text-sm font-medium text-teal-900">
        <CreditCard className="h-4 w-4" />
        Pharmacy orders awaiting payment
      </div>
      <ul className="space-y-2">
        {pending.map((order) => (
          <li
            key={order.id}
            className="rounded-md border border-teal-100 bg-white p-3 text-sm"
          >
            <p className="font-medium text-foreground">
              {order.pharmacyDisplayName ?? "Your pharmacy"}
            </p>
            <p className="text-xs text-muted-foreground">
              {displayStatusLabel(resolveDisplayStatus(order.status))}
            </p>
            <p className="mt-1 font-semibold">
              {formatMoney(order.patientDueAmount, order.currencyCode)}
            </p>
            <Button
              asChild
              size="sm"
              className="mt-2 w-full bg-gradient-to-r from-teal-600 to-cyan-600 hover:from-teal-700 hover:to-cyan-700"
              onClick={onNavigate}
            >
              <Link
                to={`/orders/${order.id}/status`}
                state={{ preserveAuth: true, keepSidebar: true }}
              >
                Review items & pay
              </Link>
            </Button>
          </li>
        ))}
      </ul>
    </div>
  );
}
