import { ExternalLink, Navigation } from "lucide-react";

import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import type { DeliveryRouteEstimateView } from "@/services/deliveryApi";

export function DeliveryCourierRoutePanel({
  routeEstimate,
}: {
  routeEstimate: DeliveryRouteEstimateView | null;
}) {
  const nav = routeEstimate?.navigation;

  return (
    <Card data-testid="delivery-courier-route-panel">
      <CardHeader className="py-3">
        <CardTitle className="flex items-center gap-2 text-sm font-medium">
          <Navigation className="h-4 w-4" />
          Navigation & ETA
        </CardTitle>
      </CardHeader>
      <CardContent className="space-y-3 text-sm">
        {routeEstimate?.etaConfidence === "estimated" ? (
          <>
            <p className="font-medium">{routeEstimate.etaLabel}</p>
            {routeEstimate.remainingDistanceMeters != null ? (
              <p className="text-muted-foreground">
                ~{Math.round(routeEstimate.remainingDistanceMeters / 1000)} km remaining
              </p>
            ) : null}
          </>
        ) : (
          <p className="text-muted-foreground">ETA not available yet</p>
        )}
        <div className="flex flex-wrap gap-2">
          {nav?.googleMapsUrl ? (
            <Button type="button" size="sm" variant="outline" asChild>
              <a
                href={nav.googleMapsUrl}
                target="_blank"
                rel="noopener noreferrer"
                data-testid="open-google-maps"
              >
                <ExternalLink className="mr-2 h-4 w-4" />
                Google Maps
              </a>
            </Button>
          ) : null}
          {nav?.wazeUrl ? (
            <Button type="button" size="sm" variant="outline" asChild>
              <a
                href={nav.wazeUrl}
                target="_blank"
                rel="noopener noreferrer"
                data-testid="open-waze"
              >
                <ExternalLink className="mr-2 h-4 w-4" />
                Waze
              </a>
            </Button>
          ) : null}
        </div>
      </CardContent>
    </Card>
  );
}
