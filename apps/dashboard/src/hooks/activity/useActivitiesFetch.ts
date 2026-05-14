import { useCallback, useEffect, useState } from "react";
import { fetchMeActivities } from "@/services/activityApi";
import type { Activity } from "./types";

export const useActivitiesFetch = (userId?: string) => {
  const [isLoading, setIsLoading] = useState(false);
  const [error, setError] = useState<Error | null>(null);
  const [activities, setActivities] = useState<Activity[]>([]);
  const [hasMore, setHasMore] = useState(true);

  useEffect(() => {
    if (!userId) {
      setActivities([]);
      setHasMore(false);
      setError(null);
    }
  }, [userId]);

  const patchActivity = useCallback((id: string, patch: Partial<Activity>) => {
    setActivities((prev) =>
      prev.map((a) => (a.id === id ? { ...a, ...patch } : a)),
    );
  }, []);

  const markAllReadLocally = useCallback(() => {
    setActivities((prev) => prev.map((a) => ({ ...a, read: true })));
  }, []);

  const fetchActivities = useCallback(
    async (page = 0, limit = 20) => {
      setIsLoading(true);
      setError(null);

      try {
        if (!userId) {
          setActivities([]);
          setHasMore(false);
          setIsLoading(false);
          return [];
        }

        const offset = page * limit;
        const { activities: rows, has_more } = await fetchMeActivities({
          limit,
          offset,
        });

        if (page === 0) {
          setActivities(rows);
        } else {
          setActivities((prev) => [...prev, ...rows]);
        }

        setHasMore(has_more);
        return rows;
      } catch (err) {
        console.error("Error in fetchActivities:", err);
        setError(
          err instanceof Error ? err : new Error("Unknown error in fetchActivities"),
        );
        return [];
      } finally {
        setIsLoading(false);
      }
    },
    [userId],
  );

  return {
    activities,
    isLoading,
    error,
    hasMore,
    fetchActivities,
    patchActivity,
    markAllReadLocally,
  };
};
