import { useEffect } from "react";
import { useLocation } from "react-router-dom";
import { useQueryClient } from "@tanstack/react-query";
import {
  pickPharmacyWorkspace,
  type ActiveContextSelection,
} from "@/lib/activeContext";
import { useWorkspaceContext } from "@/hooks/auth/useWorkspaceContext";

/** Routes that require the operational pharmacy tenant (not personal health). */
const PHARMACY_OPERATIONAL_PATH =
  /^\/pharmacy\/(prescriptions|inventory|reorder-proposals|supplier-orders|find-suppliers|supplier-catalog|medication-catalog|marketplace-products)(\/|$)/;

/**
 * When a pharmacist opens inventory / supplier flows, ensure the active workspace
 * is the pharmacy tenant and invalidate cached pharmacy queries from another tenant.
 */
export function useAutoPharmacyOperationalWorkspace(): void {
  const location = useLocation();
  const queryClient = useQueryClient();
  const { memberships, activeContext, setActiveContext, isReady } =
    useWorkspaceContext();

  useEffect(() => {
    if (!isReady || !PHARMACY_OPERATIONAL_PATH.test(location.pathname)) {
      return;
    }

    const pharmacy = pickPharmacyWorkspace(memberships);
    if (!pharmacy) return;

    const same =
      activeContext?.membershipId === pharmacy.membershipId &&
      activeContext?.tenantId === pharmacy.tenantId;

    if (!same) {
      setActiveContext(pharmacy);
      void queryClient.invalidateQueries({ queryKey: ["pharmacy"] });
      void queryClient.invalidateQueries({
        queryKey: ["pharmacy-reorder-proposals"],
      });
      void queryClient.invalidateQueries({
        queryKey: ["pharmacy-supplier-orders"],
      });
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

/** React Query scope segment — avoids cross-tenant cache bleed. */
export function usePharmacyWorkspaceQueryScope(): ActiveContextSelection | null {
  const { activeContext, isReady } = useWorkspaceContext();
  if (!isReady) return null;
  return activeContext;
}
