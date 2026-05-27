import { useCallback } from "react";
import { useNavigate } from "react-router-dom";
import {
  fetchMyContexts,
  type WorkspaceMembershipContext,
} from "@/lib/activeContext";
import { applySupplierPortalContext } from "@/lib/auth/applySupplierPortalContext";
import {
  SUPPLIER_ACCESS_DENIED_PATH,
  SUPPLIER_PORTAL_DEFAULT_PATH,
} from "@/lib/auth/resolvePostLoginPath";

export function useSupplierPortalEntry() {
  const navigate = useNavigate();

  return useCallback(async () => {
    let memberships: WorkspaceMembershipContext[] = [];
    try {
      const data = await fetchMyContexts();
      memberships = data.memberships ?? [];
    } catch {
      navigate(SUPPLIER_ACCESS_DENIED_PATH, { replace: true });
      return;
    }

    const supplier = applySupplierPortalContext(memberships);
    if (supplier) {
      navigate(SUPPLIER_PORTAL_DEFAULT_PATH, { replace: true });
      return;
    }
    navigate(SUPPLIER_ACCESS_DENIED_PATH, { replace: true });
  }, [navigate]);
}
