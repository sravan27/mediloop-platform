/**
 * Slice 9d — `useWorkplaceSettings` rewritten against the new
 * Neon-backed workplace cluster API. The previous hook talked to
 * Supabase tables (`workplaces`, `doctor_workplaces`) that no longer
 * exist in Neon.
 *
 * What the hook still does (so existing consumers keep working):
 *   - exposes the doctor's workplaces (`workplaces` / `userWorkplaces` —
 *     same value, kept as two fields for API stability),
 *   - tells you which one is primary,
 *   - lets you change the primary,
 *   - reports a "current" workplace (now: just the primary, since
 *     workplace selection is now driven by the workspace switcher
 *     instead of the availability schedule),
 *   - exposes a `refreshData` for callers that mutate elsewhere.
 *
 * What changed:
 *   - There is no longer a "global all workplaces" list; a doctor
 *     only sees the workplaces they belong to. The `workplaces`
 *     and `userWorkplaces` arrays are therefore the same value.
 *   - `useMultipleWorkplaces` / `additionalWorkplaceIds` are derived
 *     from membership count instead of a separate toggle.
 */

import { useCallback, useEffect, useMemo, useState } from "react";
import { useAuth } from "@/hooks/auth/useAuth";
import { Workplace } from "@/types/workplace";
import { toast } from "@/components/ui/use-toast";
import {
  fetchDoctorWorkplaces,
  updatePrimaryWorkplace,
} from "@/services/workplaceService";

export const useWorkplaceSettings = () => {
  const { user } = useAuth();
  const [isLoading, setIsLoading] = useState(true);
  const [userWorkplaces, setUserWorkplaces] = useState<
    Array<Workplace & { membership_id?: string }>
  >([]);

  const fetchWorkplaces = useCallback(async () => {
    if (!user?.id) return;

    try {
      setIsLoading(true);
      const doctorWorkplaces = await fetchDoctorWorkplaces(user.id);
      setUserWorkplaces(doctorWorkplaces);
    } catch (error) {
      console.error("[useWorkplaceSettings] error:", error);
      toast({
        variant: "destructive",
        title: "Error",
        description: "Could not load workplaces.",
      });
    } finally {
      setIsLoading(false);
    }
  }, [user?.id]);

  const handleUpdatePrimaryWorkplace = useCallback(
    async (workplaceTenantId: string) => {
      if (!user?.id) return false;
      try {
        const success = await updatePrimaryWorkplace(
          user.id,
          workplaceTenantId,
        );
        if (success) {
          await fetchWorkplaces();
          return true;
        }
        return false;
      } catch (error) {
        console.error(
          "[useWorkplaceSettings] updatePrimaryWorkplace error:",
          error,
        );
        return false;
      }
    },
    [user?.id, fetchWorkplaces],
  );

  useEffect(() => {
    fetchWorkplaces();
  }, [fetchWorkplaces]);

  const primaryWorkplace = useMemo(
    () => userWorkplaces.find((w) => w.is_primary) ?? null,
    [userWorkplaces],
  );
  const primaryWorkplaceId = primaryWorkplace?.id ?? null;
  const additionalWorkplaceIds = useMemo(
    () => userWorkplaces.filter((w) => !w.is_primary).map((w) => w.id),
    [userWorkplaces],
  );
  const useMultipleWorkplaces = userWorkplaces.length > 1;
  // Slice 9d — "current" workplace surfaces the primary; the workspace
  // switcher in the top bar drives real-time selection.
  const currentWorkplace = primaryWorkplace;

  return {
    isLoading,
    /** Same array as `userWorkplaces`; kept for source compatibility. */
    workplaces: userWorkplaces,
    userWorkplaces,
    currentWorkplace,
    primaryWorkplaceId,
    useMultipleWorkplaces,
    additionalWorkplaceIds,
    updatePrimaryWorkplace: handleUpdatePrimaryWorkplace,
    /** Slice 9d: kept as a no-op so existing toggles don't crash. */
    toggleMultipleWorkplaces: (_enabled: boolean) => {},
    refreshData: fetchWorkplaces,
  };
};

export default useWorkplaceSettings;
