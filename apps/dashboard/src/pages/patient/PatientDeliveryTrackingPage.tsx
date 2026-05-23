/**
 * Patient live delivery tracking — latest courier position only.
 */

import * as React from "react";
import { Link, useParams } from "react-router-dom";
import { useQuery } from "@tanstack/react-query";
import { ArrowLeft } from "lucide-react";

import { DeliveryTrackingMap } from "@/components/delivery/DeliveryTrackingMap";
import { DeliveryStatusBadge } from "@/components/delivery/DeliveryStatusBadge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { ErrorPanel } from "@/components/prescriptions/ErrorPanel";
import { LoadingPanel } from "@/components/prescriptions/LoadingPanel";
import ProtectedRoute from "@/components/routing/ProtectedRoute";
import { getPatientDeliveryTracking } from "@/services/patientDeliveryApi";

function trackingStatusMessage(
  trackingStoppedReason: string | null,
  hasLocation: boolean,
): string {
  if (trackingStoppedReason === "delivered") {
    return "Your parcel has been delivered. Live tracking has ended.";
  }
  if (trackingStoppedReason === "failed") {
    return "Delivery could not be completed. Live tracking has ended.";
  }
  if (trackingStoppedReason === "returned") {
    return "The parcel was returned to the pharmacy.";
  }
  if (!hasLocation) {
    return "Courier has not started live tracking yet.";
  }
  return "Live tracking is active.";
}

export function PatientDeliveryTrackingPageInner() {
  const { deliveryId } = useParams<{ deliveryId: string }>();
  const { data, isLoading, isError, error, refetch } = useQuery({
    queryKey: ["patient-delivery-tracking", deliveryId],
    queryFn: () => getPatientDeliveryTracking(deliveryId!),
    enabled: Boolean(deliveryId),
    refetchInterval: (q) => {
      const active = q.state.data?.trackingActive;
      return active ? 15_000 : false;
    },
  });

  if (!deliveryId) return null;

  const mapPoint = data?.lastLocation
    ? {
        latitude: data.lastLocation.latitude,
        longitude: data.lastLocation.longitude,
        label: data.courierLabel
          ? `${data.courierLabel} · ${new Date(data.lastLocation.recordedAt).toLocaleTimeString()}`
          : undefined,
      }
    : null;

  return (
    <div className="min-h-screen bg-muted/30 px-4 py-8">
      <div className="mx-auto max-w-2xl space-y-6" data-testid="patient-delivery-tracking-page">
        <Button variant="outline" size="sm" asChild>
          <Link to={`/orders/${data?.orderId ?? ""}/status`}>
            <ArrowLeft className="mr-2 h-4 w-4" />
            Back to order
          </Link>
        </Button>

        <Card>
          <CardHeader>
            <CardTitle className="text-xl">Delivery tracking</CardTitle>
            {data ? (
              <div className="flex flex-wrap items-center gap-2">
                <DeliveryStatusBadge status={data.deliveryStatus} />
                {data.courierLabel ? (
                  <span className="text-sm text-muted-foreground">
                    Courier: {data.courierLabel}
                  </span>
                ) : null}
              </div>
            ) : null}
          </CardHeader>
          <CardContent className="space-y-4">
            {isLoading ? (
              <LoadingPanel label="Loading tracking…" />
            ) : isError ? (
              <ErrorPanel error={error} onRetry={() => refetch()} />
            ) : data ? (
              <>
                <p className="text-sm text-muted-foreground">
                  {trackingStatusMessage(
                    data.trackingStoppedReason,
                    Boolean(data.lastLocation),
                  )}
                </p>
                {data.eta.etaLabel ? (
                  <p className="text-sm font-medium">{data.eta.etaLabel}</p>
                ) : null}
                {data.eta.estimatedArrivalAt && data.eta.etaConfidence === "estimated" ? (
                  <p className="text-sm text-muted-foreground">
                    Estimated arrival:{" "}
                    {new Date(data.eta.estimatedArrivalAt).toLocaleString()}
                  </p>
                ) : null}
                <DeliveryTrackingMap
                  point={mapPoint}
                  emptyLabel="Courier has not started live tracking yet"
                />
              </>
            ) : null}
          </CardContent>
        </Card>
      </div>
    </div>
  );
}

export default function PatientDeliveryTrackingPage() {
  return (
    <ProtectedRoute allowedRoles={["patient", "superadmin"]}>
      <PatientDeliveryTrackingPageInner />
    </ProtectedRoute>
  );
}
