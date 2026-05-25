import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
  type ReactNode,
} from "react";
import {
  type ActiveContextSelection,
  clearStoredActiveContext,
  fetchMyContexts,
  getAccessToken,
  getStoredActiveContext,
  isPharmacyWorkspaceMembership,
  isDeliveryWorkspaceMembership,
  pickDeliveryWorkspace,
  pickPharmacyWorkspace,
  resolveDefaultContext,
  resolveProfessionalRoleHint,
  setRuntimeActiveContext,
  setStoredActiveContext,
  type WorkspaceMembershipContext,
} from "@/lib/activeContext";
import { useAuth } from "@/hooks/auth/useAuth";
import {
  isDeliveryLikeRole,
  isPharmacistLikeRole,
} from "@/utils/auth/professionalRoles";
export interface WorkspaceContextValue {
  isLoading: boolean;
  memberships: WorkspaceMembershipContext[];
  activeContext: ActiveContextSelection | null;
  activeMembership: WorkspaceMembershipContext | null;
  setActiveContext: (next: ActiveContextSelection) => void;
  refreshContexts: () => Promise<void>;
  /** True once workspace bootstrap finished (success or no memberships). */
  isReady: boolean;
}

const WorkspaceContext = createContext<WorkspaceContextValue | null>(null);

function reconcilePharmacyWorkspace(
  memberships: WorkspaceMembershipContext[],
  selection: ActiveContextSelection,
  profileRole: string | null | undefined,
): ActiveContextSelection {
  const match = memberships.find(
    (m) =>
      m.membership_id === selection.membershipId &&
      m.tenant_id === selection.tenantId,
  );
  if (match && isPharmacyWorkspaceMembership(match)) {
    return selection;
  }
  if (!isPharmacistLikeRole(profileRole)) {
    return selection;
  }
  const pharmacy = pickPharmacyWorkspace(memberships);
  return pharmacy ?? selection;
}

function reconcileDeliveryWorkspace(
  memberships: WorkspaceMembershipContext[],
  selection: ActiveContextSelection,
  profileRole: string | null | undefined,
): ActiveContextSelection {
  const match = memberships.find(
    (m) =>
      m.membership_id === selection.membershipId &&
      m.tenant_id === selection.tenantId,
  );
  if (match && isDeliveryWorkspaceMembership(match)) {
    return selection;
  }
  if (!isDeliveryLikeRole(profileRole)) {
    return selection;
  }
  const delivery = pickDeliveryWorkspace(memberships);
  return delivery ?? selection;
}

export function WorkspaceContextProvider({ children }: { children: ReactNode }) {
  const { isAuthenticated, user, userRole, isLoading: authLoading } = useAuth();
  const [isLoading, setIsLoading] = useState(false);
  const [isReady, setIsReady] = useState(false);
  const [memberships, setMemberships] = useState<WorkspaceMembershipContext[]>(
    [],
  );
  const [active, setActive] = useState<ActiveContextSelection | null>(
    getStoredActiveContext(),
  );

  const refreshContexts = useCallback(async () => {
    if (!isAuthenticated || !user?.id || authLoading) return;
    setIsLoading(true);
    try {
      const data = await fetchMyContexts();
      setMemberships(data.memberships || []);

      const stored = getStoredActiveContext();
      const validStored = stored
        ? data.memberships.some(
            (m) =>
              m.membership_id === stored.membershipId &&
              m.tenant_id === stored.tenantId &&
              m.is_active &&
              m.status === "active",
          )
        : false;

      const roleHint = resolveProfessionalRoleHint(
        userRole,
        data.memberships || [],
      );
      const preferPharmacy = isPharmacistLikeRole(roleHint);
      const preferDelivery = isDeliveryLikeRole(roleHint);
      let next: ActiveContextSelection | null = null;

      if (validStored && stored) {
        next = reconcileDeliveryWorkspace(
          data.memberships || [],
          reconcilePharmacyWorkspace(
            data.memberships || [],
            stored,
            roleHint,
          ),
          roleHint,
        );
      } else if (preferDelivery) {
        next =
          pickDeliveryWorkspace(data.memberships || []) ??
          resolveDefaultContext(
            data.memberships || [],
            data.current_context,
            { preferPharmacyWorkspace: preferPharmacy },
          );
      } else {
        next = resolveDefaultContext(
          data.memberships || [],
          data.current_context,
          { preferPharmacyWorkspace: preferPharmacy },
        );
      }

      if (next) {
        setStoredActiveContext(next);
        setRuntimeActiveContext(next);
        setActive(next);
      } else {
        clearStoredActiveContext();
        setRuntimeActiveContext(null);
        setActive(null);
      }
    } catch (err) {
      console.warn("[WorkspaceContext] fetchMyContexts failed:", err);
    } finally {
      setIsLoading(false);
      setIsReady(true);
    }
  }, [isAuthenticated, user?.id, userRole, authLoading]);

  const setActiveContext = useCallback((next: ActiveContextSelection) => {
    setStoredActiveContext(next);
    setRuntimeActiveContext(next);
    setActive(next);
  }, []);

  useEffect(() => {
    setRuntimeActiveContext(active);
  }, [active]);

  useEffect(() => {
    if (!isAuthenticated || !user?.id) {
      setMemberships([]);
      setActive(null);
      clearStoredActiveContext();
      setRuntimeActiveContext(null);
      setIsReady(true);
      return;
    }
    if (authLoading) {
      setIsReady(false);
      return;
    }
    setIsReady(false);
    void refreshContexts();
  }, [isAuthenticated, user?.id, authLoading, refreshContexts]);

  const activeMembership = useMemo(() => {
    if (!active) return null;
    return (
      memberships.find(
        (m) =>
          m.membership_id === active.membershipId &&
          m.tenant_id === active.tenantId,
      ) || null
    );
  }, [memberships, active]);

  const value = useMemo(
    () => ({
      isLoading,
      isReady,
      memberships,
      activeContext: active,
      activeMembership,
      setActiveContext,
      refreshContexts,
    }),
    [
      isLoading,
      isReady,
      memberships,
      active,
      activeMembership,
      setActiveContext,
      refreshContexts,
    ],
  );

  return (
    <WorkspaceContext.Provider value={value}>{children}</WorkspaceContext.Provider>
  );
}

export function useWorkspaceContext(): WorkspaceContextValue {
  const ctx = useContext(WorkspaceContext);
  if (!ctx) {
    throw new Error(
      "useWorkspaceContext must be used within WorkspaceContextProvider",
    );
  }
  return ctx;
}

/** Gate pharmacy B2B API calls until auth + pharmacy workspace headers are ready. */
export function usePharmacyApiEnabled(): boolean {
  return usePharmacyOperationalApi().enabled;
}

export function usePharmacyOperationalApi(): {
  enabled: boolean;
  bootstrapping: boolean;
  needsPharmacyWorkspace: boolean;
} {
  const { isAuthenticated } = useAuth();
  const { isReady, isLoading, activeMembership } = useWorkspaceContext();
  const bootstrapping = isAuthenticated && (!isReady || isLoading);
  const hasToken = Boolean(getAccessToken());
  const pharmacyWorkspace = isPharmacyWorkspaceMembership(activeMembership);

  if (!isAuthenticated || bootstrapping) {
    return {
      enabled: false,
      bootstrapping,
      needsPharmacyWorkspace: false,
    };
  }

  if (!hasToken) {
    return {
      enabled: false,
      bootstrapping: false,
      needsPharmacyWorkspace: false,
    };
  }

  if (!pharmacyWorkspace) {
    return {
      enabled: false,
      bootstrapping: false,
      needsPharmacyWorkspace: true,
    };
  }

  return {
    enabled: true,
    bootstrapping: false,
    needsPharmacyWorkspace: false,
  };
}
