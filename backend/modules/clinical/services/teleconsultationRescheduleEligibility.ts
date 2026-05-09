export type RescheduleRequesterRole = "patient" | "doctor";

export const DEFAULT_RESCHEDULE_CUTOFF_MINUTES = 60;

/**
 * Whether the teleconsultation row's `status` allows **creating** a new reschedule request
 * (before schedule validation / cutoff). E.g. `completed` is allowed only until the scheduled
 * `end` — session may have been ended early while the slot is still open.
 */
export function consultationStatusAllowsNewRescheduleRequest(
  status: string,
  scheduledEnd: Date,
  now: Date = new Date(),
): boolean {
  const s = status.toLowerCase();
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
  cutoffMinutes?: number;
}): boolean {
  const nowMs = (params.now ?? new Date()).getTime();
  const startMs = params.startsAt.getTime();
  const endMs = params.endsAt.getTime();

  if (params.requesterRole === "doctor" && startMs <= nowMs && nowMs < endMs) {
    return true;
  }

  const cutoffMs = (params.cutoffMinutes ?? DEFAULT_RESCHEDULE_CUTOFF_MINUTES) * 60_000;
  return startMs - nowMs >= cutoffMs;
}
