import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { toast } from "@/hooks/use-toast";
import { Button } from "@/components/ui/button";
import { Link } from "react-router-dom";
import PharmacyCard from "@/components/PharmacyCard";
import { useAuth } from "@/hooks/auth/useAuth";
import { getAccessToken } from "@/lib/activeContext";
import { putPatientDefaultPharmacyApi } from "@/services/clinicalApi";
import { fetchPatientDefaultPharmacyDisplay } from "@/lib/pharmacy/patientDefaultPharmacy";
import { supabase } from "@/lib/supabase";

const PharmacySelection = () => {
  const queryClient = useQueryClient();
  const { user, isLoading: authLoading } = useAuth();

  const { data: defaultPharmacy, isLoading } = useQuery({
    queryKey: ["defaultPharmacy", user?.id],
    queryFn: async () => {
      if (!user?.id) return null;
      return fetchPatientDefaultPharmacyDisplay(user.id);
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
      queryClient.invalidateQueries({ queryKey: ["me", "preferred-pharmacy"] });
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
