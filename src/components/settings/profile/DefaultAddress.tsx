import { useQuery } from "@tanstack/react-query";
import { supabase } from "@/lib/supabase";
import { Address } from "../types";
import { Card, CardContent } from "@/components/ui/card";
import { MapPin } from "lucide-react";
import { Button } from "@/components/ui/button";
import { useSearchParams } from "react-router-dom";
import { useAuth } from "@/hooks/auth/useAuth";
import { getAccessToken } from "@/lib/activeContext";
import { fetchPatientAddressesApi } from "@/services/clinicalApi";

export const DefaultAddress = () => {
  const [, setSearchParams] = useSearchParams();
  const { user, isLoading: authLoading } = useAuth();

  const { data: defaultAddress, isLoading } = useQuery({
    queryKey: ["default-address", user?.id],
    queryFn: async (): Promise<Address | null> => {
      if (!user?.id) return null;

      if (getAccessToken()) {
        const rows = await fetchPatientAddressesApi();
        const def = rows.find((r) => r.is_default);
        return (def ?? null) as Address | null;
      }

      const {
        data: { user: sbUser },
      } = await supabase.auth.getUser();
      if (!sbUser) return null;

      const { data, error } = await supabase
        .from("addresses")
        .select("*")
        .eq("user_id", sbUser.id)
        .eq("is_default", true)
        .maybeSingle();

      if (error) {
        console.error("Error fetching default address:", error);
        throw error;
      }
      return (data ?? null) as Address | null;
    },
    enabled: Boolean(user?.id),
    retry: false,
  });

  const handleManageAddresses = () => {
    setSearchParams({ tab: "addresses" });
  };

  if (authLoading) {
    return (
      <Card>
        <CardContent className="pt-6">
          <div className="flex items-center space-x-2">
            <MapPin className="h-5 w-5 text-muted-foreground" />
            <p className="text-sm text-muted-foreground">Loading address...</p>
          </div>
        </CardContent>
      </Card>
    );
  }

  if (isLoading) {
    return (
      <Card>
        <CardContent className="pt-6">
          <div className="flex items-center space-x-2">
            <MapPin className="h-5 w-5 text-muted-foreground" />
            <p className="text-sm text-muted-foreground">Loading address...</p>
          </div>
        </CardContent>
      </Card>
    );
  }

  return (
    <Card>
      <CardContent className="pt-6">
        <div className="space-y-4">
          <div className="flex justify-between items-start">
            <div className="flex items-center space-x-2">
              <MapPin className="h-5 w-5 text-primary" />
              <h3 className="text-lg font-semibold">Default Address</h3>
            </div>
            <Button variant="outline" size="sm" onClick={handleManageAddresses}>
              Manage Addresses
            </Button>
          </div>

          {defaultAddress ? (
            <div className="space-y-2 pl-7">
              <p className="text-base">{defaultAddress.street}</p>
              <p className="text-base">
                {defaultAddress.city}, {defaultAddress.postal_code}
              </p>
              <p className="text-base">{defaultAddress.country}</p>
              <p className="text-sm text-muted-foreground mt-2">
                To update your address, please use the Addresses tab.
              </p>
            </div>
          ) : (
            <div className="pl-7 py-4">
              <p className="text-sm text-muted-foreground">
                No default address set. Please add an address in the Addresses
                tab.
              </p>
            </div>
          )}
        </div>
      </CardContent>
    </Card>
  );
};
