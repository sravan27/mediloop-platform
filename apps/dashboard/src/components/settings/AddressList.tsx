import { useMutation, useQueryClient } from "@tanstack/react-query";
import { Button } from "@/components/ui/button";
import { toast } from "@/components/ui/use-toast";
import { Address } from "./types";
import { Star, Trash2 } from "lucide-react";
import { getAccessToken } from "@/lib/activeContext";
import {
  deletePatientAddressApi,
  patchPatientAddressSetDefaultApi,
} from "@/services/clinicalApi";

interface AddressListProps {
  addresses: Address[];
}

const AddressList = ({ addresses }: AddressListProps) => {
  const queryClient = useQueryClient();

  const deleteAddressMutation = useMutation({
    mutationFn: async (addressId: string) => {
      if (!getAccessToken()) {
        throw new Error("Missing session. Please sign in again.");
      }
      await deletePatientAddressApi(addressId);
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["addresses"] });
      queryClient.invalidateQueries({ queryKey: ["default-address"] });
      toast({
        title: "Address Deleted",
        description: "The address has been removed successfully.",
      });
    },
    onError: (err: unknown) => {
      toast({
        variant: "destructive",
        title: "Could not delete address",
        description: err instanceof Error ? err.message : "Try again.",
      });
    },
  });

  const setDefaultAddressMutation = useMutation({
    mutationFn: async (addressId: string) => {
      if (!getAccessToken()) {
        throw new Error("Missing session. Please sign in again.");
      }
      await patchPatientAddressSetDefaultApi(addressId);
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["addresses"] });
      queryClient.invalidateQueries({ queryKey: ["default-address"] });
      toast({
        title: "Default Address Updated",
        description: "Your default address has been updated successfully.",
      });
    },
    onError: (err: unknown) => {
      toast({
        variant: "destructive",
        title: "Could not update default",
        description: err instanceof Error ? err.message : "Try again.",
      });
    },
  });

  return (
    <div className="space-y-4">
      {addresses?.map((address) => (
        <div
          key={address.id}
          className="flex items-center justify-between p-4 border rounded-lg"
        >
          <div>
            <div className="font-medium">
              {address.type.charAt(0).toUpperCase() + address.type.slice(1)} Address
              {address.is_default && (
                <span className="ml-2 text-sm text-primary">(Default)</span>
              )}
            </div>
            <div className="text-sm text-gray-600">
              {address.street}, {address.city}
            </div>
            <div className="text-sm text-gray-600">
              {address.postal_code}, {address.country}
            </div>
          </div>
          <div className="flex space-x-2">
            {!address.is_default && (
              <Button
                type="button"
                variant="outline"
                size="icon"
                onClick={() => setDefaultAddressMutation.mutate(address.id)}
                disabled={setDefaultAddressMutation.isPending}
              >
                <Star className="h-4 w-4" />
              </Button>
            )}
            <Button
              type="button"
              variant="outline"
              size="icon"
              onClick={() => deleteAddressMutation.mutate(address.id)}
              disabled={deleteAddressMutation.isPending || address.is_default}
            >
              <Trash2 className="h-4 w-4" />
            </Button>
          </div>
        </div>
      ))}
    </div>
  );
};

export default AddressList;
