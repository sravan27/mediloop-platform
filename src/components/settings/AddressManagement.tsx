import { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { supabase } from "@/lib/supabase";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Plus } from "lucide-react";
import AddressList from "./AddressList";
import { Address } from "./types";
import AddressFormDialog from "./AddressFormDialog";
import { useAuth } from "@/hooks/auth/useAuth";
import { getAccessToken } from "@/lib/activeContext";
import { fetchPatientAddressesApi } from "@/services/clinicalApi";

const AddressManagement = () => {
  const [showAddressForm, setShowAddressForm] = useState(false);
  const { user, isLoading: authLoading } = useAuth();

  const { data: addresses, isLoading } = useQuery({
    queryKey: ["addresses", user?.id],
    queryFn: async (): Promise<Address[]> => {
      if (!user?.id) return [];

      if (getAccessToken()) {
        const rows = await fetchPatientAddressesApi();
        return rows as Address[];
      }

      const {
        data: { session },
        error,
      } = await supabase.auth.getSession();
      if (error) throw error;
      if (!session?.user?.id) return [];

      const { data, error: qErr } = await supabase
        .from("addresses")
        .select("*")
        .eq("user_id", session.user.id)
        .order("is_default", { ascending: false });

      if (qErr) throw qErr;
      return (data ?? []) as Address[];
    },
    enabled: Boolean(user?.id),
  });

  if (authLoading) {
    return (
      <div className="p-4 text-sm text-muted-foreground">Loading session…</div>
    );
  }

  if (!user?.id) {
    return <div>Please log in to manage your addresses.</div>;
  }

  return (
    <div className="space-y-6">
      <div className="flex justify-end">
        <Button onClick={() => setShowAddressForm(true)} className="mb-4">
          <Plus className="mr-2" />
          Add New Address
        </Button>
      </div>

      <AddressFormDialog
        userId={user.id}
        open={showAddressForm}
        onOpenChange={setShowAddressForm}
        existingAddresses={addresses || []}
      />

      <Card>
        <CardHeader>
          <CardTitle>Your Addresses</CardTitle>
        </CardHeader>
        <CardContent>
          {isLoading ? (
            <div>Loading addresses...</div>
          ) : (
            <AddressList addresses={addresses || []} userId={user.id} />
          )}
        </CardContent>
      </Card>
    </div>
  );
};

export default AddressManagement;
