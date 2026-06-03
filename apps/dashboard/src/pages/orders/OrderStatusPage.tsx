/**
 * Frontend PR 2 — order status timeline.
 *
 *   GET /api/orders/:orderId/status
 *
 * Shared between pharmacist and patient. The slim backend view
 * contains only status enums + transition timestamps — no item or
 * amount fields. The page composes those into the generic
 * `StatusTimeline` primitive.
 *
 * Patients also see prepared items + pharmacy checkout when payment-info
 * is available (`GET /api/prescriptions/orders/:orderId/payment-info`).
 */

import * as React from "react";
import { Link, useNavigate, useParams } from "react-router-dom";
import { useQuery } from "@tanstack/react-query";
import { ArrowLeft } from "lucide-react";

import ProtectedRoute from "@/components/routing/ProtectedRoute";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";

import { EmptyState } from "@/components/prescriptions/EmptyState";
import { ErrorPanel } from "@/components/prescriptions/ErrorPanel";
import { LoadingPanel } from "@/components/prescriptions/LoadingPanel";
import { StatusTimeline } from "@/components/prescriptions/StatusTimeline";
import { PaymentPanel } from "@/components/prescription-orders/PaymentPanel";
import { PreparedItemsList } from "@/components/prescription-orders/PreparedItemsList";
import { getOrderStatus } from "@/services/ordersApi";
import {
  getPrescriptionOrderPaymentInfo,
  PrescriptionOrdersApiError,
} from "@/services/prescriptionOrdersApi";
import { buildOrderTimeline } from "@/lib/orders/orderTimeline";
import useAuth from "@/hooks/auth/useAuth";

function OrderStatusPageInner() {
  const { orderId } = useParams<{ orderId: string }>();
  const navigate = useNavigate();
  const { userRole, isLoading: authLoading } = useAuth();
  const isPharmacyStaff =
    userRole === "pharmacist" ||
    userRole === "pharmacy_owner" ||
    userRole === "superadmin";
  const showPatientCheckout = !isPharmacyStaff && !authLoading;

  const { data, isLoading, isError, error, refetch } = useQuery({
    queryKey: ["orders", "status", orderId],
    queryFn: () => getOrderStatus(orderId!),
    enabled: Boolean(orderId),
    staleTime: 15_000,
    refetchInterval: (query) => {
      const s = query.state.data?.status;
      return s === "awaiting_payment" ? 5_000 : false;
    },
  });

  const paymentQuery = useQuery({
    queryKey: ["prescription-orders", "payment-info", orderId],
    queryFn: () => getPrescriptionOrderPaymentInfo(orderId!),
    enabled: Boolean(orderId) && showPatientCheckout,
    staleTime: 10_000,
    retry: (failureCount, err) => {
      if (
        err instanceof PrescriptionOrdersApiError &&
        (err.status === 404 || err.status === 403)
      ) {
        return false;
      }
      return failureCount < 2;
    },
    refetchInterval: (query) => {
      const status = query.state.data?.order.status;
      return status === "awaiting_payment" ? 5_000 : false;
    },
  });

  const paymentInfo = paymentQuery.data ?? null;

  const reloadPayment = () => {
    void paymentQuery.refetch();
  };

  if (!orderId) return null;

  const pageTitle = showPatientCheckout && data?.status === "awaiting_payment"
    ? "Review your pharmacy order"
    : "Order status";

  const showPaymentError = paymentQuery.isError &&
    !(
      paymentQuery.error instanceof PrescriptionOrdersApiError &&
      (paymentQuery.error.status === 404 || paymentQuery.error.status === 403)
    );

  return (
    <div className="min-h-screen bg-muted/30 px-4 py-8">
      <div className="mx-auto max-w-2xl space-y-6">
        <div className="flex items-center gap-3">
          <Button variant="outline" size="sm" onClick={() => navigate(-1)}>
            <ArrowLeft className="mr-2 h-4 w-4" />
            Back
          </Button>
        </div>

        <Card>
          <CardHeader>
            <CardTitle className="text-xl">{pageTitle}</CardTitle>
            <p className="text-sm text-muted-foreground font-mono">
              {orderId}
            </p>
          </CardHeader>
        </Card>

        {showPatientCheckout ? (
          <>
            {paymentQuery.isLoading ? (
              <LoadingPanel label="Loading prepared items…" />
            ) : showPaymentError ? (
              <ErrorPanel
                error={paymentQuery.error}
                onRetry={reloadPayment}
              />
            ) : paymentInfo ? (
              <>
                <PreparedItemsList paymentInfo={paymentInfo} />
                <PaymentPanel
                  orderId={orderId}
                  paymentInfo={paymentInfo}
                  onSessionUpdated={reloadPayment}
                />
              </>
            ) : data?.status === "awaiting_payment" ? (
              <PaymentPanel
                orderId={orderId}
                paymentInfo={null}
                onSessionUpdated={reloadPayment}
              />
            ) : null}
          </>
        ) : null}

        <Card>
          <CardHeader>
            <CardTitle className="text-base">Order timeline</CardTitle>
          </CardHeader>
          <CardContent>
            {isLoading ? (
              <LoadingPanel label="Loading order status…" />
            ) : isError ? (
              <ErrorPanel error={error} onRetry={() => refetch()} />
            ) : !data ? (
              <EmptyState
                title="Order not found"
                description="The order may have been cancelled, or it belongs to a different workspace."
              />
            ) : (
              <>
                {data.deliveryId ? (
                  <div className="mb-4">
                    <Button variant="outline" size="sm" asChild>
                      <Link to={`/patient/deliveries/${data.deliveryId}/tracking`}>
                        Track live delivery
                      </Link>
                    </Button>
                  </div>
                ) : null}
                <StatusTimeline
                  steps={buildOrderTimeline(data)}
                  caption={
                    data.status === "cancelled"
                      ? (data.cancellationReason ??
                        "This order was cancelled.")
                      : data.status === "partially_delivered"
                      ? (data.partialOrderReason ??
                        "Some items in this order were not delivered.")
                      : null
                  }
                />
              </>
            )}
          </CardContent>
        </Card>
      </div>
    </div>
  );
}

const OrderStatusPage = () => (
  <ProtectedRoute
    allowedRoles={[
      "patient",
      "pharmacist",
      "pharmacy_owner",
      "superadmin",
    ]}
  >
    <OrderStatusPageInner />
  </ProtectedRoute>
);

export default OrderStatusPage;
