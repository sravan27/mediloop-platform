import { useState, useEffect, useCallback } from "react";
import type { Teleconsultation } from "@/types/clinical";
import { isPast, isToday, startOfDay, isAfter } from "date-fns";
import {
  fetchTeleconsultationsApi,
  fetchHasAcceptedDoctorApi,
} from "@/services/clinicalApi";

export const useConsultations = (
  profileId: string | undefined,
  filterRole?: string,
) => {
  const [consultations, setConsultations] = useState<Teleconsultation[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [hasConnections, setHasConnections] = useState(true);

  /** Pending or confirmed visits that have not ended yet (still “on the calendar”). */
  const isActiveScheduled = (c: Teleconsultation) => {
    if (c.status === "cancelled") return false;
    if (c.status !== "pending" && c.status !== "confirmed") return false;
    return !isPast(new Date(c.end_time));
  };

  const todayConsultations = consultations.filter((c) => {
    if (!isActiveScheduled(c)) return false;
    return isToday(new Date(c.start_time));
  });

  /** Future calendar days (not “today”), so items don’t duplicate Today vs Upcoming. */
  const upcomingConsultations = consultations.filter((c) => {
    if (!isActiveScheduled(c)) return false;
    const start = new Date(c.start_time);
    if (isToday(start)) return false;
    return isAfter(startOfDay(start), startOfDay(new Date()));
  });

  const pastConsultations = consultations.filter((c) => {
    if (c.status === "cancelled") return false;
    if (!isPast(new Date(c.end_time))) return false;
    return (
      c.status === "completed" ||
      c.status === "confirmed" ||
      c.status === "pending"
    );
  });

  const pendingConsultations = consultations.filter(
    (c) => c.status === "pending",
  );

  const cancelledConsultations = consultations.filter(
    (c) => c.status === "cancelled",
  );

  const refetch = useCallback(async () => {
    if (!profileId) return;

    setIsLoading(true);

    try {
      const typedConsultations = await fetchTeleconsultationsApi();
      setConsultations(typedConsultations);

      if (filterRole === "patient") {
        const hasDoc = await fetchHasAcceptedDoctorApi();
        setHasConnections(hasDoc);
      } else {
        setHasConnections(true);
      }
    } catch (err) {
      console.error("Error fetching teleconsultations:", err);
      setConsultations([]);
      if (filterRole === "patient") {
        setHasConnections(false);
      }
    } finally {
      setIsLoading(false);
    }
  }, [profileId, filterRole]);

  useEffect(() => {
    refetch();
  }, [refetch]);

  return {
    isLoading,
    hasConnections,
    consultations,
    todayConsultations,
    upcomingConsultations,
    pastConsultations,
    pendingConsultations,
    cancelledConsultations,
    refetch,
  };
};
