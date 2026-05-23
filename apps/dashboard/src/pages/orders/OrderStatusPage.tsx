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
 * Cancellations and partial deliveries are visualised as "failed"
 * markers on the relevant stage, with the operational reason surfaced
 * verbatim (never any medical detail — the backend's slim view
 * doesn't carry any).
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
import { getOrderStatus } from "@/services/ordersApi";
import { buildOrderTimeline } from "@/lib/orders/orderTimeline";

function OrderStatusPageInner() {
  const { orderId } = useParams<{ orderId: string }>();
  const navigate = useNavigate();

  const { data, isLoading, isError, error, refetch } = useQuery({
    queryKey: ["orders", "status", orderId],
    queryFn: () => getOrderStatus(orderId!),
    enabled: Boolean(orderId),
    staleTime: 15_000,
    // Frontend PR 6 — poll while the order is awaiting payment so the
    // Stripe webbook's `paid` transition surfaces without a manual
    // reload. Once paid (or any later stage), we drop back to the
    // default staleTime to avoid hammering the API.
    refetchInterval: (query) => {
      const s = query.state.data?.status;
      return s === "awaiting_payment" ? 5_000 : false;
    },
  });

  if (!orderId) return null;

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
            <CardTitle className="text-xl">Order status</CardTitle>
            <p className="text-sm text-muted-foreground font-mono">
              {orderId}
            </p>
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
