export type RescheduleRequesterRole = "patient" | "doctor";

export const RESCHEDULE_CUTOFF_MS = 60 * 60 * 1000;

/** Aligns with backend `consultationStatusAllowsNewRescheduleRequest` for doctor calendar DnD. */
export function teleconsultationStatusAllowsDoctorCalendarReschedule(
  status: string,
  scheduledEnd: Date,
  now: Date = new Date(),
): boolean {
  const s = String(status || "").toLowerCase();
  if (s === "cancelled") return false;
  if (s === "pending" || s === "confirmed") return true;
  if (s === "completed") return now.getTime() < scheduledEnd.getTime();
  return false;
}

export function canRequesterRescheduleAtTime(params: {
  requesterRole: RescheduleRequesterRole;
  startsAt: Date;
  endsAt: Date;
  now?: Date;
}): boolean {
  const nowMs = (params.now ?? new Date()).getTime();
  const startMs = params.startsAt.getTime();
  const endMs = params.endsAt.getTime();

  if (params.requesterRole === "doctor" && startMs <= nowMs && nowMs < endMs) {
    return true;
  }

  return startMs - nowMs >= RESCHEDULE_CUTOFF_MS;
}
