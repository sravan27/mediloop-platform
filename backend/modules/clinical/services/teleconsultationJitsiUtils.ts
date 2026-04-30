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
      canUseChat: true,
      canViewPatientContext: true,
      canWriteClinicalNotes: true,
      canUseDoctorActions: true,
    };
  }
  return {
    canStart: false,
    canModerate: false,
    canJoinBeforeHost: false,
    canUseChat: true,
    canViewPatientContext: false,
    canWriteClinicalNotes: false,
    canUseDoctorActions: false,
  };
}

/**
 * JWT exp: doctor end+15m (short wrap-up), patient end+2m (scheduled end + small clock skew).
 * The app also hangs up at scheduled end; short patient tail avoids abrupt token cut mid-second.
 */
export function jwtExpiresAt(
  endTime: Date,
  role: TeleconsultJitsiRole,
): Date {
  const endMs = endTime.getTime();
  if (role === "doctor") {
    return new Date(endMs + 15 * 60 * 1000);
  }
  return new Date(endMs + 2 * 60 * 1000);
}

/** JWT nbf: doctor start-10m (prep), patient start-60s (join on time, not early). */
export function jwtNotBefore(startTime: Date, role: TeleconsultJitsiRole): Date {
  const startMs = startTime.getTime();
  if (role === "doctor") {
    return new Date(startMs - 10 * 60 * 1000);
  }
  return new Date(startMs - 60 * 1000);
}

/**
 * Whether a token may be issued now (join window for this actor).
 * Doctor: now in [start-10m, end+15m]. Patient: now in [start-60s, end+2m].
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
