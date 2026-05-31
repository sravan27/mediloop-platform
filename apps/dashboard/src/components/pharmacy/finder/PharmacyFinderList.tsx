
import React from "react";
import { Card, CardContent, CardFooter, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { MapPin, Phone, Clock, Send } from "lucide-react";
import {
  visibilityLabelDisplay,
  type PharmacyWithPositioning,
} from "@/services/pharmacyFinderPositioningApi";
import { Skeleton } from "@/components/ui/skeleton";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { putMyPreferredPharmacy } from "@/services/prescriptionsApi";
import { useAuth } from "@/hooks/auth/useAuth";
import { toast } from "@/components/ui/use-toast";

interface PharmacyFinderListProps {
  pharmacies: PharmacyWithPositioning[];
  isLoading: boolean;
  userLocation: { lat: number; lon: number } | null;
  onPreferredPharmacySet?: () => void;
}

export const PharmacyFinderList: React.FC<PharmacyFinderListProps> = ({
  pharmacies,
  isLoading,
  onPreferredPharmacySet,
}) => {
  const { isAuthenticated, user } = useAuth();
  const queryClient = useQueryClient();

  const setDefaultMutation = useMutation({
    mutationFn: (tenantId: string) => putMyPreferredPharmacy(tenantId),
    onSuccess: () => {
      toast({
        title: "Default pharmacy saved",
        description:
          "This Mediloop pharmacy is now your default for prescription routing.",
      });
      queryClient.invalidateQueries({ queryKey: ["defaultPharmacy", user?.id] });
      queryClient.invalidateQueries({ queryKey: ["me", "preferred-pharmacy"] });
      onPreferredPharmacySet?.();
    },
    onError: (err: Error) => {
      toast({
        variant: "destructive",
        title: "Could not save default pharmacy",
        description: err.message,
      });
    },
  });

  if (isLoading) {
    return (
      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
        {[...Array(6)].map((_, index) => (
          <Card key={index} className="overflow-hidden">
            <CardHeader className="pb-2">
              <Skeleton className="h-6 w-3/4 mb-2" />
              <Skeleton className="h-4 w-1/2" />
            </CardHeader>
            <CardContent>
              <div className="space-y-2">
                <Skeleton className="h-4 w-full" />
                <Skeleton className="h-4 w-5/6" />
              </div>
            </CardContent>
            <CardFooter>
              <Skeleton className="h-9 w-28" />
            </CardFooter>
          </Card>
        ))}
      </div>
    );
  }

  if (pharmacies.length === 0) {
    return (
      <div className="text-center p-12 bg-muted/30 rounded-lg border border-dashed">
        <h3 className="text-lg font-medium mb-2">No pharmacies found</h3>
        <p className="text-muted-foreground mb-4">
          Try adjusting your search criteria or location filter.
        </p>
      </div>
    );
  }

  return (
    <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
      {pharmacies.map((pharmacy) => {
        const isRegistered = pharmacy.source === "database";
        const visibilityLabel = visibilityLabelDisplay(
          pharmacy.positioning?.sponsoredLabel ?? null,
        );
        const distanceLabel =
          typeof pharmacy.distance === "number"
            ? `${pharmacy.distance.toFixed(1)} km away`
            : pharmacy.distance && pharmacy.distance !== "—"
            ? `${pharmacy.distance} km away`
            : null;

        return (
          <Card
            key={`${pharmacy.source ?? "osm"}:${pharmacy.id}`}
            className="overflow-hidden hover:shadow-md transition-shadow"
          >
            <CardHeader className="pb-2">
              <div className="flex items-start justify-between gap-2 flex-wrap">
                <CardTitle className="text-xl leading-snug">{pharmacy.name}</CardTitle>
                <div className="flex flex-wrap gap-1 justify-end">
                  {visibilityLabel && (
                    <Badge variant="outline" className="shrink-0">
                      {visibilityLabel}
                    </Badge>
                  )}
                  <Badge variant={isRegistered ? "default" : "secondary"}>
                    {isRegistered ? "Registered" : "Listed"}
                  </Badge>
                </div>
              </div>
              {distanceLabel && (
                <div className="text-sm text-muted-foreground">
                  <Badge variant="outline" className="font-normal">
                    {distanceLabel}
                  </Badge>
                </div>
              )}
            </CardHeader>
            <CardContent>
              <div className="space-y-2 text-sm">
                <div className="flex items-start gap-2">
                  <MapPin className="h-4 w-4 mt-0.5 text-muted-foreground shrink-0" />
                  <span>{pharmacy.address || "Address not available"}</span>
                </div>

                {pharmacy.hours && pharmacy.hours !== "Hours not available" && (
                  <div className="flex items-start gap-2">
                    <Clock className="h-4 w-4 mt-0.5 text-muted-foreground shrink-0" />
                    <span>{pharmacy.hours}</span>
                  </div>
                )}

                {pharmacy.phone && (
                  <div className="flex items-start gap-2">
                    <Phone className="h-4 w-4 mt-0.5 text-muted-foreground shrink-0" />
                    <span>{pharmacy.phone}</span>
                  </div>
                )}
              </div>
            </CardContent>
            <CardFooter>
              {isRegistered ? (
                <Button
                  type="button"
                  size="sm"
                  className="w-full"
                  disabled={
                    !isAuthenticated ||
                    setDefaultMutation.isPending ||
                    !pharmacy.tenantId
                  }
                  onClick={() => {
                    if (!pharmacy.tenantId) return;
                    setDefaultMutation.mutate(pharmacy.tenantId);
                  }}
                >
                  Set as default pharmacy
                </Button>
              ) : (
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  className="w-full justify-center gap-2"
                  onClick={() => {
                    toast({
                      title: "Invite to Mediloop",
                      description:
                        "This pharmacy is listed from OpenStreetMap only. Ask them to join Mediloop to route prescriptions here.",
                    });
                  }}
                >
                  <Send className="h-4 w-4" />
                  Invite to Mediloop
                </Button>
              )}
            </CardFooter>
          </Card>
        );
      })}
    </div>
  );
};
