/**
 * Delivery operational detail — timeline + safe actions.
 */

import * as React from "react";
import { useNavigate, useParams } from "react-router-dom";
import { useQuery } from "@tanstack/react-query";
import { format } from "date-fns";
import { ArrowLeft } from "lucide-react";

import { DeliveryActionsPanel } from "@/components/delivery/DeliveryActionsPanel";
import { DeliveryCourierRoutePanel } from "@/components/delivery/DeliveryCourierRoutePanel";
import { DeliveryDispatcherMapPanel } from "@/components/delivery/DeliveryDispatcherMapPanel";
import { DeliveryLiveTrackingPanel } from "@/components/delivery/DeliveryLiveTrackingPanel";
import { DeliveryRouteEstimateCard } from "@/components/delivery/DeliveryRouteEstimateCard";
import { useEffectiveWorkspaceRole } from "@/hooks/auth/useEffectiveWorkspaceRole";
import { DeliveryStatusBadge } from "@/components/delivery/DeliveryStatusBadge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { ErrorPanel } from "@/components/prescriptions/ErrorPanel";
import { LoadingPanel } from "@/components/prescriptions/LoadingPanel";
import { StatusTimeline } from "@/components/prescriptions/StatusTimeline";
import { getDeliveryOrder } from "@/services/deliveryApi";

function formatDate(iso: string | null | undefined): string {
  if (!iso) return "—";
  try {
    return format(new Date(iso), "PP p");
  } catch {
    return iso;
  }
}

function DeliveryOrderDetailInner() {
  const { deliveryId } = useParams<{ deliveryId: string }>();
  const navigate = useNavigate();
  const { role } = useEffectiveWorkspaceRole();
  const isCourier = role === "delivery_courier";

  const { data, isLoading, isError, error, refetch } = useQuery({
    queryKey: ["delivery-order", deliveryId],
    queryFn: () => getDeliveryOrder(deliveryId!),
    enabled: Boolean(deliveryId),
  });

  if (!deliveryId) return null;

  return (
    <div className="space-y-6" data-testid="delivery-order-detail-page">
      <div className="flex items-center gap-3">
        <Button
          variant="outline"
          size="sm"
          onClick={() => navigate("/delivery/orders")}
        >
          <ArrowLeft className="mr-2 h-4 w-4" />
          Back to queue
        </Button>
      </div>

      {isLoading ? (
        <LoadingPanel label="Loading delivery…" />
      ) : isError ? (
        <ErrorPanel error={error} onRetry={() => refetch()} />
      ) : data ? (
        <>
          <div>
            <h1 className="text-2xl font-semibold tracking-tight">
              {data.packageReference}
            </h1>
            <div className="mt-2 flex flex-wrap items-center gap-2">
              <DeliveryStatusBadge status={data.deliveryStatus} />
              {data.scan.tokenExpired ? (
                <span className="text-xs text-destructive">QR token expired</span>
              ) : null}
              {data.scan.qrRequiredForPickup ? (
                <span className="text-xs text-muted-foreground">
                  QR scan required for pickup
                </span>
              ) : null}
              {data.scan.qrRequiredForDeliver ? (
                <span className="text-xs text-muted-foreground">
                  QR scan required for handover
                </span>
              ) : null}
            </div>
          </div>

          <DeliveryActionsPanel
            deliveryId={deliveryId}
            data={data}
            onMutated={() => void refetch()}
          />

          <DeliveryLiveTrackingPanel deliveryId={deliveryId} data={data} />
          {isCourier ? (
            <DeliveryCourierRoutePanel routeEstimate={data.routeEstimate} />
          ) : (
            <DeliveryRouteEstimateCard
              deliveryId={deliveryId}
              cached={data.routeEstimate}
              slaPromisedBy={data.sla.promisedBy}
            />
          )}
          <DeliveryDispatcherMapPanel deliveryId={deliveryId} data={data} />

          <Card>
            <CardHeader className="py-3">
              <CardTitle className="text-sm font-medium">Logistics</CardTitle>
            </CardHeader>
            <CardContent className="space-y-2 text-sm">
              <div>
                <span className="text-muted-foreground">Pharmacy pickup: </span>
                {data.logistics.pharmacyPickupLabel}
              </div>
              {data.logistics.deliveryAreaLabel ? (
                <div>
                  <span className="text-muted-foreground">Delivery area: </span>
                  {data.logistics.deliveryAreaLabel}
                </div>
              ) : null}
              {data.logistics.deliveryAddressLine ? (
                <div>
                  <span className="text-muted-foreground">Address: </span>
                  {data.logistics.deliveryAddressLine}
                </div>
              ) : null}
              {data.logistics.deliveryContactPhone ? (
                <div>
                  <span className="text-muted-foreground">Contact: </span>
                  {data.logistics.deliveryContactPhone}
                </div>
              ) : null}
              {data.logistics.deliveryInstructions ? (
                <div>
                  <span className="text-muted-foreground">Instructions: </span>
                  {data.logistics.deliveryInstructions}
                </div>
              ) : null}
              <div>
                <span className="text-muted-foreground">Token expires: </span>
                {formatDate(data.tokenExpiresAt)}
              </div>
            </CardContent>
          </Card>

          <Card>
            <CardHeader className="py-3">
              <CardTitle className="text-sm font-medium">Timeline</CardTitle>
            </CardHeader>
            <CardContent>
              <StatusTimeline
                steps={data.timeline.map((e) => ({
                  id: e.key,
                  label: e.label,
                  timestamp: e.at ? formatDate(e.at) : undefined,
                  state: e.done ? "done" : "pending",
                }))}
              />
            </CardContent>
          </Card>
        </>
      ) : null}
    </div>
  );
}

export default function DeliveryOrderDetailPage() {
  return <DeliveryOrderDetailInner />;
}
