import { useState, useCallback, useEffect } from "react";
import { useActivitiesFetch } from "./useActivitiesFetch";
import { toast } from "@/components/ui/use-toast";
import { useAuth } from "@/hooks/auth/useAuth";
import {
  patchMeActivityRead,
  postMeActivitiesReadAll,
} from "@/services/activityApi";

export const useActivities = () => {
  const { isAuthenticated, user } = useAuth();
  const {
    activities,
    isLoading,
    error,
    fetchActivities,
    patchActivity,
    markAllReadLocally,
  } = useActivitiesFetch(user?.id);
  const [isRefreshing, setIsRefreshing] = useState(false);

  const refreshActivities = useCallback(async () => {
    try {
      setIsRefreshing(true);
      await fetchActivities(0);
    } catch (err) {
      console.error("Error refreshing activities:", err);
      toast({
        title: "Error",
        description: "Failed to fetch activities",
        variant: "destructive",
      });
    } finally {
      setIsRefreshing(false);
    }
  }, [fetchActivities]);

  useEffect(() => {
    if (isAuthenticated && user?.id) {
      void refreshActivities();
    }
  }, [isAuthenticated, user?.id, refreshActivities]);

  const markAsRead = useCallback(
    async (activityId: string) => {
      try {
        await patchMeActivityRead(activityId);
        patchActivity(activityId, { read: true });
        return true;
      } catch (err) {
        console.error("Error marking activity as read:", err);
        toast({
          title: "Error",
          description: "Failed to mark activity as read",
          variant: "destructive",
        });
        return false;
      }
    },
    [patchActivity],
  );

  const markAllAsRead = useCallback(async () => {
    try {
      await postMeActivitiesReadAll();
      markAllReadLocally();
      toast({
        title: "Success",
        description: "All activities marked as read",
      });
      return true;
    } catch (err) {
      console.error("Error marking all activities as read:", err);
      toast({
        title: "Error",
        description: "Failed to mark all activities as read",
        variant: "destructive",
      });
      return false;
    }
  }, [markAllReadLocally]);

  return {
    activities,
    isLoading: isLoading || isRefreshing,
    error,
    refreshActivities,
    markAsRead,
    markAllAsRead,
  };
};

export type { Activity } from "./types";
