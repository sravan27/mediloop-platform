export type RescheduleRequesterRole = "patient" | "doctor";

export const RESCHEDULE_CUTOFF_MS = 60 * 60 * 1000;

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
