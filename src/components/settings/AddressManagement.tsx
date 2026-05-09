import { useState } from "react";
import { useQuery } from "@tanstack/react-query";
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

  const { data: addresses, isLoading, isError, error } = useQuery({
    queryKey: ["addresses", user?.id],
    queryFn: async (): Promise<Address[]> => {
      if (!getAccessToken()) {
        throw new Error("Missing session. Please sign in again.");
      }
      const rows = await fetchPatientAddressesApi();
      return rows as Address[];
    },
    enabled: Boolean(user?.id && getAccessToken()),
  });

  if (authLoading) {
    return (
      <div className="p-4 text-sm text-muted-foreground">Loading session…</div>
    );
  }

  if (!user?.id) {
    return <div>Please log in to manage your addresses.</div>;
  }

  if (!getAccessToken()) {
    return (
      <div className="rounded-md border border-border bg-muted/40 p-4 text-sm text-muted-foreground">
        Addresses are stored on the Mediloop server. Sign in with your app account to view or edit
        them.
      </div>
    );
  }

  if (isLoading) {
    return (
      <div className="p-4 text-muted-foreground">Loading addresses…</div>
    );
  }

  if (isError) {
    return (
      <div className="rounded-md border border-destructive/40 bg-destructive/5 p-4 text-sm text-destructive">
        {error instanceof Error ? error.message : "Could not load addresses."}
      </div>
    );
  }

  return (
    <div className="space-y-6">
      <div className="flex justify-end">
        <Button type="button" onClick={() => setShowAddressForm(true)} className="mb-4">
          <Plus className="mr-2" />
          Add New Address
        </Button>
      </div>

      <AddressFormDialog
        open={showAddressForm}
        onOpenChange={setShowAddressForm}
        existingAddresses={addresses || []}
      />

      <Card>
        <CardHeader>
          <CardTitle>Your Addresses</CardTitle>
        </CardHeader>
        <CardContent>
          <AddressList addresses={addresses || []} />
        </CardContent>
      </Card>
    </div>
  );
};

export default AddressManagement;
