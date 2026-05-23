import * as React from "react";
import { MapPin, Radio } from "lucide-react";

import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { useEffectiveWorkspaceRole } from "@/hooks/auth/useEffectiveWorkspaceRole";
import { useDeliveryLiveTracking } from "@/hooks/delivery/useDeliveryLiveTracking";
import type { ApiDeliveryOperationalDetail } from "@/services/deliveryApi";

export interface DeliveryLiveTrackingPanelProps {
  deliveryId: string;
  data: ApiDeliveryOperationalDetail;
}

export function DeliveryLiveTrackingPanel({
  deliveryId,
  data,
}: DeliveryLiveTrackingPanelProps) {
  const { role } = useEffectiveWorkspaceRole();
  const isCourier = role === "delivery_courier";
  const assignmentConfirmed = data.assignment.assignmentConfirmed;

  const tracking = useDeliveryLiveTracking({
    deliveryId,
    enabled: isCourier,
    assignmentConfirmed,
    deliveryStatus: data.deliveryStatus,
  });

  if (!isCourier) return null;

  return (
    <Card data-testid="delivery-live-tracking-panel">
      <CardHeader className="py-3">
        <CardTitle className="flex items-center gap-2 text-sm font-medium">
          <Radio className="h-4 w-4" />
          Live GPS tracking
        </CardTitle>
      </CardHeader>
      <CardContent className="space-y-3 text-sm">
        {!assignmentConfirmed ? (
          <p className="text-muted-foreground">
            Confirm your assignment before starting live tracking.
          </p>
        ) : !tracking.canTrack ? (
          <p className="text-muted-foreground">
            Tracking is disabled for this delivery status.
          </p>
        ) : (
          <>
            {tracking.permissionDenied ? (
              <p className="text-destructive" data-testid="geolocation-denied">
                Location permission denied. Enable location access in your browser
                to share live tracking with the patient and dispatcher.
              </p>
            ) : null}
            {tracking.lastError ? (
              <p className="text-destructive">{tracking.lastError}</p>
            ) : null}
            {tracking.lastSentAt ? (
              <p className="text-muted-foreground">
                Last update sent at{" "}
                {new Date(tracking.lastSentAt).toLocaleTimeString()}
              </p>
            ) : null}
            <div className="flex flex-wrap gap-2">
              {!tracking.isTracking ? (
                <Button
                  type="button"
                  size="sm"
                  onClick={tracking.startTracking}
                  disabled={tracking.permissionDenied}
                  data-testid="start-live-tracking"
                >
                  <MapPin className="mr-2 h-4 w-4" />
                  Start live tracking
                </Button>
              ) : (
                <Button
                  type="button"
                  size="sm"
                  variant="outline"
                  onClick={tracking.stopTracking}
                  data-testid="stop-live-tracking"
                >
                  Stop tracking
                </Button>
              )}
            </div>
          </>
        )}
      </CardContent>
    </Card>
  );
}
