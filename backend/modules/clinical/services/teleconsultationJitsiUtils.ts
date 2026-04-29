import type {
  TeleconsultJitsiRole,
  TeleconsultationJitsiPermissions,
} from "./teleconsultationJitsiTypes.ts";

/** Opaque room id: tc_<teleconsultationIdWithoutHyphens>_<randomSuffix> */
export function buildOpaqueRoomName(teleconsultationId: string): string {
  const compact = teleconsultationId.replace(/-/g, "");
  const suffix = crypto.randomUUID().replace(/-/g, "").slice(0, 8);
  return `tc_${compact}_${suffix}`;
}

export function buildPermissions(role: TeleconsultJitsiRole): TeleconsultationJitsiPermissions {
  if (role === "doctor") {
    return {
      canStart: true,
      canModerate: true,
      canJoinBeforeHost: true,
    };
  }
  return {
    canStart: false,
    canModerate: false,
    canJoinBeforeHost: false,
  };
}

/** JWT exp: doctor end+90m, patient end+60m (wall-clock validity ceiling). */
export function jwtExpiresAt(
  endTime: Date,
  role: TeleconsultJitsiRole,
): Date {
  const endMs = endTime.getTime();
  if (role === "doctor") {
    return new Date(endMs + 90 * 60 * 1000);
  }
  return new Date(endMs + 60 * 60 * 1000);
}

/** JWT nbf: doctor start-10m, patient start-5m */
export function jwtNotBefore(startTime: Date, role: TeleconsultJitsiRole): Date {
  const startMs = startTime.getTime();
  if (role === "doctor") {
    return new Date(startMs - 10 * 60 * 1000);
  }
  return new Date(startMs - 5 * 60 * 1000);
}

/**
 * Whether a token may be issued now (join window for this actor).
 * Doctor: now in [start-10m, end+90m]. Patient: now in [start-5m, end+60m].
 */
export function assertIssueWindow(
  startTime: Date,
  endTime: Date,
  role: TeleconsultJitsiRole,
  now = new Date(),
): void {
  const nbf = jwtNotBefore(startTime, role);
  const exp = jwtExpiresAt(endTime, role);
  const t = now.getTime();
  if (t < nbf.getTime()) {
    throw new Error("JOIN_TOO_EARLY");
  }
  if (t > exp.getTime()) {
    throw new Error("JOIN_WINDOW_EXPIRED");
  }
}

export function assertTeleconsultationStatusForJoin(status: string): void {
  const s = status.toLowerCase();
  if (s === "cancelled") throw new Error("CONSULTATION_CANCELLED");
  if (s === "completed") throw new Error("CONSULTATION_COMPLETED");
  if (s !== "pending" && s !== "confirmed") {
    throw new Error("CONSULTATION_NOT_JOINABLE");
  }
}
