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

const PATIENT_ORDERS_QUERY_KEY = ["prescription-orders", "patient-list"] as const;

export function pendingPharmacyOrders(
  orders: PatientOrderListItem[] | undefined,
): PatientOrderListItem[] {
  return (orders ?? []).filter((o) => o.status === "awaiting_payment");
}

export function usePendingPharmacyOrders(): {
  pending: PatientOrderListItem[];
  isLoading: boolean;
  isPatient: boolean;
} {
  const { userRole } = useAuth();
  const isPatient = userRole === "patient" || userRole == null;
  const { data, isLoading } = useQuery({
    queryKey: PATIENT_ORDERS_QUERY_KEY,
    queryFn: listPatientPrescriptionOrders,
    enabled: isPatient,
    staleTime: 30_000,
    refetchInterval: (query) => {
      const rows = query.state.data ?? [];
      return rows.some((o) => o.status === "awaiting_payment") ? 15_000 : false;
    },
  });

  return {
    pending: pendingPharmacyOrders(data),
    isLoading: isPatient && isLoading,
    isPatient,
  };
}

export function usePendingPharmacyOrderCount(): number {
  return usePendingPharmacyOrders().pending.length;
}

export function PharmacyOrderCartSection({
  onNavigate,
  mode = "mixed",
}: {
  onNavigate?: () => void;
  /** mixed = marketplace + pharmacy; pharmacy-only = hide marketplace empty state companion */
  mode?: "mixed" | "pharmacy-only";
}) {
  const { pending, isLoading, isPatient } = usePendingPharmacyOrders();

  if (!isPatient || isLoading || !pending.length) return null;

  const inlineCheckout = mode === "pharmacy-only" && pending.length > 1;

  return (
    <div
      className={`px-4 py-3 ${mode === "pharmacy-only" ? "flex-1 overflow-y-auto" : "border-b bg-teal-50/50"}`}
      data-testid="pharmacy-order-cart-section"
    >
      <div className="mb-2 flex items-center gap-2 text-sm font-medium text-teal-900">
        <CreditCard className="h-4 w-4" />
        {mode === "pharmacy-only" ? "Your pharmacy orders" : "Pharmacy orders awaiting payment"}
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
            {mode === "mixed" ? (
              <Button
                asChild
                size="sm"
                variant="outline"
                className="mt-2 w-full"
                onClick={onNavigate}
              >
                <Link
                  to={`/orders/${order.id}/status`}
                  state={{ preserveAuth: true, keepSidebar: true }}
                >
                  Review items
                </Link>
              </Button>
            ) : inlineCheckout ? (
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
                  Continue to secure payment
                </Link>
              </Button>
            ) : null}
          </li>
        ))}
      </ul>
    </div>
  );
}

export function PharmacyOrderCartFooter({
  pending,
  onNavigate,
}: {
  pending: PatientOrderListItem[];
  onNavigate?: () => void;
}) {
  if (pending.length !== 1) return null;

  const primaryOrder = pending[0];

  return (
    <div
      className="mt-auto border-t bg-background p-4"
      data-testid="pharmacy-order-cart-footer"
    >
      <Button
        asChild
        size="lg"
        className="w-full bg-gradient-to-r from-teal-600 to-cyan-600 hover:from-teal-700 hover:to-cyan-700"
        onClick={onNavigate}
      >
        <Link
          to={`/orders/${primaryOrder.id}/status`}
          state={{ preserveAuth: true, keepSidebar: true }}
        >
          Continue to secure payment
        </Link>
      </Button>
    </div>
  );
}
