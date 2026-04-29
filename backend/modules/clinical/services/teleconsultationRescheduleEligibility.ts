export type RescheduleRequesterRole = "patient" | "doctor";

export const DEFAULT_RESCHEDULE_CUTOFF_MINUTES = 60;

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
