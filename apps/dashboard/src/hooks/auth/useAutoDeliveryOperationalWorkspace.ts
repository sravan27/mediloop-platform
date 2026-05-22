import { useEffect } from "react";
import { useLocation } from "react-router-dom";
import { useQueryClient } from "@tanstack/react-query";
import { pickDeliveryWorkspace } from "@/lib/activeContext";
import { useWorkspaceContext } from "@/hooks/auth/useWorkspaceContext";

const DELIVERY_OPERATIONAL_PATH =
  /^\/delivery\/(orders|scan)(\/|$)/;

export function useAutoDeliveryOperationalWorkspace(): void {
  const location = useLocation();
  const queryClient = useQueryClient();
  const { memberships, activeContext, setActiveContext, isReady } =
    useWorkspaceContext();

  useEffect(() => {
    if (!isReady || !DELIVERY_OPERATIONAL_PATH.test(location.pathname)) {
      return;
    }

    const delivery = pickDeliveryWorkspace(memberships);
    if (!delivery) return;

    const same =
      activeContext?.membershipId === delivery.membershipId &&
      activeContext?.tenantId === delivery.tenantId;

    if (!same) {
      setActiveContext(delivery);
      void queryClient.invalidateQueries({ queryKey: ["delivery-orders"] });
      void queryClient.invalidateQueries({ queryKey: ["delivery-order"] });
    }
  }, [
    location.pathname,
    memberships,
    activeContext?.membershipId,
    activeContext?.tenantId,
    isReady,
    setActiveContext,
    queryClient,
  ]);
}
