import * as React from "react";
import { useQuery } from "@tanstack/react-query";

import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { DeliveryTrackingMap } from "@/components/delivery/DeliveryTrackingMap";
import { getDeliveryLocationLatest } from "@/services/deliveryApi";
import type { ApiDeliveryOperationalDetail } from "@/services/deliveryApi";

export function DeliveryDispatcherMapPanel({
  deliveryId,
  data,
}: {
  deliveryId: string;
  data: ApiDeliveryOperationalDetail;
}) {
  const { data: latest, isLoading } = useQuery({
    queryKey: ["delivery-location-latest", deliveryId],
    queryFn: () => getDeliveryLocationLatest(deliveryId),
    refetchInterval: data.deliveryStatus === "delivered" ||
        data.deliveryStatus === "failed" ||
        data.deliveryStatus === "returned_to_pharmacy"
      ? false
      : 15_000,
    enabled: Boolean(deliveryId),
  });

  const point = latest?.location
    ? {
        latitude: latest.location.latitude,
        longitude: latest.location.longitude,
        label: latest.location.recordedAt
          ? `Updated ${new Date(latest.location.recordedAt).toLocaleTimeString()}`
          : undefined,
      }
    : null;

  let emptyLabel = "Courier has not started live tracking yet";
  if (
    data.deliveryStatus === "delivered" ||
    data.deliveryStatus === "failed"
  ) {
    emptyLabel = "Tracking ended — see delivery status above";
  }

  return (
    <Card data-testid="delivery-dispatcher-map-panel">
      <CardHeader className="py-3">
        <CardTitle className="text-sm font-medium">Courier position</CardTitle>
      </CardHeader>
      <CardContent>
        {isLoading ? (
          <p className="text-sm text-muted-foreground">Loading map…</p>
        ) : (
          <DeliveryTrackingMap point={point} emptyLabel={emptyLabel} />
        )}
      </CardContent>
    </Card>
  );
}
