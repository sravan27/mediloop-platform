import * as React from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";

import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import {
  acknowledgeDeliveryPolicy,
  getDeliveryWorkspace,
} from "@/services/deliveryApi";
import { useAuth } from "@/hooks/auth/useAuth";

export function DeliveryPolicyBanner() {
  const { userRole } = useAuth();
  const queryClient = useQueryClient();
  const isAdmin = userRole?.toLowerCase() === "delivery_admin";

  const { data } = useQuery({
    queryKey: ["delivery-workspace"],
    queryFn: getDeliveryWorkspace,
  });

  const mutation = useMutation({
    mutationFn: acknowledgeDeliveryPolicy,
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: ["delivery-workspace"] });
      void queryClient.invalidateQueries({ queryKey: ["delivery-orders"] });
    },
  });

  if (!data?.policyAcknowledgementRequired) return null;

  return (
    <Alert variant="destructive" data-testid="delivery-policy-banner">
      <AlertTitle>Delivery partner policy required</AlertTitle>
      <AlertDescription className="space-y-2">
        <p>
          Acknowledge the Mediloop delivery partner policy (version{" "}
          {data.currentPolicyVersion}) before assigning couriers or handling
          packages. See docs/operations/delivery-partner-policy.md.
        </p>
        {isAdmin ? (
          <Button
            type="button"
            size="sm"
            disabled={mutation.isPending}
            onClick={() => mutation.mutate()}
          >
            I acknowledge the policy
          </Button>
        ) : (
          <p className="text-sm">Ask your delivery admin to acknowledge the policy.</p>
        )}
      </AlertDescription>
    </Alert>
  );
}
