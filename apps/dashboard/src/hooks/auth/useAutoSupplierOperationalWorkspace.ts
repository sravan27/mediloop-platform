import { useEffect } from "react";
import { useLocation } from "react-router-dom";
import { useQueryClient } from "@tanstack/react-query";
import { pickSupplierWorkspace } from "@/lib/activeContext";
import { isSupplierPortalPath } from "@/lib/auth/resolvePostLoginPath";
import { useWorkspaceContext } from "@/hooks/auth/useWorkspaceContext";

export function useAutoSupplierOperationalWorkspace(): void {
  const location = useLocation();
  const queryClient = useQueryClient();
  const { memberships, activeContext, setActiveContext, isReady } =
    useWorkspaceContext();

  useEffect(() => {
    if (!isReady || !isSupplierPortalPath(location.pathname)) return;
    if (location.pathname === "/supplier/access-denied") return;

    const supplier = pickSupplierWorkspace(memberships);
    if (!supplier) return;

    const same =
      activeContext?.membershipId === supplier.membershipId &&
      activeContext?.tenantId === supplier.tenantId;

    if (!same) {
      setActiveContext(supplier);
      void queryClient.invalidateQueries({ queryKey: ["supplier-orders"] });
      void queryClient.invalidateQueries({ queryKey: ["supplier-products"] });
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
