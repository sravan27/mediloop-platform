import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { supabase } from "@/lib/supabase";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { toast } from "@/hooks/use-toast";
import { Button } from "@/components/ui/button";
import { Link } from "react-router-dom";
import PharmacyCard from "@/components/PharmacyCard";
import { useAuth } from "@/hooks/auth/useAuth";
import { getAccessToken } from "@/lib/activeContext";
import {
  fetchPatientDefaultPharmacyApi,
  putPatientDefaultPharmacyApi,
  type PatientDefaultPharmacyApiRow,
} from "@/services/clinicalApi";
import { getMyPreferredPharmacy } from "@/services/prescriptionsApi";

/** Props shape for `PharmacyCard` (single-line address for display). */
function mapApiPharmacyToCardProps(p: PatientDefaultPharmacyApiRow) {
  const cityLine = [p.postal_code, p.city].filter(Boolean).join(" ");
  const addressLine = [p.address, cityLine].filter(Boolean).join(", ");
  return {
    id: p.id,
    name: p.name,
    address: addressLine || p.address,
    hours: p.hours ?? "",
    phone: p.phone ?? "",
    email: p.email ?? undefined,
    distance: "—",
  };
}

const PharmacySelection = () => {
  const queryClient = useQueryClient();
  const { user, isLoading: authLoading } = useAuth();

  const { data: defaultPharmacy, isLoading } = useQuery({
    queryKey: ["defaultPharmacy", user?.id],
    queryFn: async () => {
      if (!user?.id) return null;

      const token = getAccessToken();
      if (token) {
        const row = await fetchPatientDefaultPharmacyApi();
        if (row) return mapApiPharmacyToCardProps(row);
        const preferred = await getMyPreferredPharmacy();
        if (preferred) {
          return {
            id: preferred.tenantId,
            name: preferred.displayName,
            address: "Mediloop pharmacy workspace",
            hours: "",
            phone: "",
            distance: "—",
          };
        }
        return null;
      }

      const {
        data: { session },
        error: sessionError,
      } = await supabase.auth.getSession();
      if (sessionError) throw sessionError;
      if (!session?.user?.id) return null;

      const { data: userPharmacy, error: userPharmacyError } = await supabase
        .from("user_pharmacies")
        .select("pharmacy_id")
        .eq("user_id", session.user.id)
        .maybeSingle();

      if (userPharmacyError) {
        console.error("Error fetching user pharmacy:", userPharmacyError);
        return null;
      }

      if (!userPharmacy?.pharmacy_id) return null;

      const { data: pharmacy, error: pharmacyError } = await supabase
        .from("pharmacies")
        .select("*")
        .eq("id", userPharmacy.pharmacy_id)
        .single();

      if (pharmacyError) {
        console.error("Error fetching pharmacy details:", pharmacyError);
        return null;
      }

      const ph = pharmacy as Record<string, unknown>;
      const cityLine = [ph.postal_code, ph.city].filter(Boolean).join(" ");
      const addressLine = [ph.address, cityLine].filter(Boolean).join(", ");
      return {
        id: String(ph.id),
        name: String(ph.name ?? ""),
        address: addressLine || String(ph.address ?? ""),
        hours: String(ph.hours ?? ""),
        phone: String(ph.phone ?? ""),
        email: ph.email != null ? String(ph.email) : undefined,
        distance: String(ph.distance ?? "—"),
      };
    },
    enabled: Boolean(user?.id),
  });

  const setDefaultPharmacyMutation = useMutation({
    mutationFn: async (pharmacyId: string | null) => {
      const token = getAccessToken();
      if (token) {
        await putPatientDefaultPharmacyApi(pharmacyId);
        return;
      }

      const {
        data: { session },
      } = await supabase.auth.getSession();
      if (!session?.user?.id) throw new Error("Not authenticated");

      await supabase
        .from("user_pharmacies")
        .delete()
        .eq("user_id", session.user.id);

      if (pharmacyId) {
        const { error } = await supabase.from("user_pharmacies").insert([
          { user_id: session.user.id, pharmacy_id: pharmacyId },
        ]);
        if (error) throw error;
      }
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["defaultPharmacy"] });
      toast({
        title: "Default Pharmacy Updated",
        description: "Your default pharmacy has been updated successfully.",
      });
    },
    onError: (error) => {
      console.error("Mutation error:", error);
      toast({
        title: "Error",
        description: "Failed to update default pharmacy. Please try again.",
        variant: "destructive",
      });
    },
  });

  if (authLoading) {
    return (
      <div className="p-4 text-sm text-muted-foreground">Loading session…</div>
    );
  }

  if (!user?.id) {
    return <div>Please log in to select a default pharmacy.</div>;
  }

  return (
    <Card>
      <CardHeader>
        <CardTitle>Default Pharmacy</CardTitle>
      </CardHeader>
      <CardContent className="space-y-4">
        {isLoading ? (
          <div>Loading...</div>
        ) : defaultPharmacy ? (
          <div className="space-y-4">
            <PharmacyCard
              {...defaultPharmacy}
              onSelect={() => {}}
              onSetDefault={(id, isDefault) => {
                if (!isDefault) {
                  setDefaultPharmacyMutation.mutate(null);
                }
              }}
              isDefault={true}
            />
          </div>
        ) : (
          <div className="space-y-4">
            <p className="text-muted-foreground">No default pharmacy selected</p>
            <Button asChild>
              <Link to="/dashboard/find-pharmacy">Add a default pharmacy</Link>
            </Button>
          </div>
        )}
      </CardContent>
    </Card>
  );
};

export default PharmacySelection;
