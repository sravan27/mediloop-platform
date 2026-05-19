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
  getStoredActiveContext,
  resolveDefaultContext,
  setStoredActiveContext,
  type WorkspaceMembershipContext,
} from "@/lib/activeContext";
import { useAuth } from "@/hooks/auth/useAuth";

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

export function WorkspaceContextProvider({ children }: { children: ReactNode }) {
  const { isAuthenticated, user } = useAuth();
  const [isLoading, setIsLoading] = useState(false);
  const [isReady, setIsReady] = useState(false);
  const [memberships, setMemberships] = useState<WorkspaceMembershipContext[]>(
    [],
  );
  const [active, setActive] = useState<ActiveContextSelection | null>(
    getStoredActiveContext(),
  );

  const refreshContexts = useCallback(async () => {
    if (!isAuthenticated || !user?.id) return;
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

      if (validStored && stored) {
        setActive(stored);
      } else {
        const fallback = resolveDefaultContext(
          data.memberships || [],
          data.current_context,
        );
        if (fallback) {
          setStoredActiveContext(fallback);
          setActive(fallback);
        } else {
          clearStoredActiveContext();
          setActive(null);
        }
      }
    } finally {
      setIsLoading(false);
      setIsReady(true);
    }
  }, [isAuthenticated, user?.id]);

  const setActiveContext = useCallback((next: ActiveContextSelection) => {
    setStoredActiveContext(next);
    setActive(next);
  }, []);

  useEffect(() => {
    if (!isAuthenticated || !user?.id) {
      setMemberships([]);
      setActive(null);
      clearStoredActiveContext();
      setIsReady(true);
      return;
    }
    setIsReady(false);
    void refreshContexts();
  }, [isAuthenticated, user?.id, refreshContexts]);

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

/** Gate pharmacy B2B API calls until auth + workspace headers are resolved. */
export function usePharmacyApiEnabled(): boolean {
  const { isAuthenticated } = useAuth();
  const { isReady } = useWorkspaceContext();
  return isAuthenticated && isReady;
}
