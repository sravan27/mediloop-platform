import { useQuery } from "@tanstack/react-query";
import { RefreshCw } from "lucide-react";

import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import {
  getDeliveryRouteEstimate,
  type DeliveryEtaStatus,
} from "@/services/deliveryApi";

function etaBadgeVariant(
  status: DeliveryEtaStatus,
): "default" | "secondary" | "destructive" | "outline" {
  if (status === "breached") return "destructive";
  if (status === "at_risk") return "secondary";
  if (status === "on_track") return "default";
  return "outline";
}

export function DeliveryRouteEstimateCard({
  deliveryId,
  cached,
  slaPromisedBy,
}: {
  deliveryId: string;
  cached: import("@/services/deliveryApi").DeliveryRouteEstimateView | null;
  slaPromisedBy: string | null;
}) {
  const { data, refetch, isFetching } = useQuery({
    queryKey: ["delivery-route-estimate", deliveryId],
    queryFn: () => getDeliveryRouteEstimate(deliveryId, true),
    initialData: cached ?? undefined,
    staleTime: 60_000,
  });

  const estimate = data ?? cached;

  return (
    <Card data-testid="delivery-route-estimate-card">
      <CardHeader className="flex flex-row items-center justify-between py-3">
        <CardTitle className="text-sm font-medium">Route & ETA</CardTitle>
        <Button
          type="button"
          size="sm"
          variant="ghost"
          disabled={isFetching}
          onClick={() => void refetch()}
        >
          <RefreshCw className="h-4 w-4" />
        </Button>
      </CardHeader>
      <CardContent className="space-y-2 text-sm">
        {estimate?.etaConfidence === "estimated" ? (
          <>
            <p>{estimate.etaLabel}</p>
            {estimate.estimatedArrivalAt ? (
              <p className="text-muted-foreground">
                Arrival ~{" "}
                {new Date(estimate.estimatedArrivalAt).toLocaleTimeString()}
              </p>
            ) : null}
            {estimate.remainingDistanceMeters != null ? (
              <p className="text-muted-foreground">
                Distance ~{Math.round(estimate.remainingDistanceMeters / 1000)} km
              </p>
            ) : null}
            <div className="flex flex-wrap gap-2 pt-1">
              <Badge variant={etaBadgeVariant(estimate.etaStatus)}>
                ETA {estimate.etaStatus.replace("_", " ")}
              </Badge>
              <Badge variant="outline">{estimate.routingProvider}</Badge>
            </div>
          </>
        ) : (
          <p className="text-muted-foreground" data-testid="route-eta-unavailable">
            ETA not available yet — check pickup/destination coordinates in package
            metadata or routing provider configuration.
          </p>
        )}
        {slaPromisedBy ? (
          <p className="text-xs text-muted-foreground">
            SLA promised by {new Date(slaPromisedBy).toLocaleString()}
          </p>
        ) : null}
      </CardContent>
    </Card>
  );
}
