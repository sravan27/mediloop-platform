/** Teleconsultation ↔ Jitsi (media plane) — doctor/patient only in v1. */

export type TeleconsultJitsiRole = "doctor" | "patient";

export interface TeleconsultationJitsiPermissions {
  canStart: boolean;
  canModerate: boolean;
  canJoinBeforeHost: boolean;
  canUseChat: boolean;
  canViewPatientContext: boolean;
  canWriteClinicalNotes: boolean;
  canUseDoctorActions: boolean;
}

export interface TeleconsultationJitsiAccessResponse {
  jitsiDomain: string;
  roomName: string;
  jwt: string;
  displayName: string;
  avatarUrl: string | null;
  role: TeleconsultJitsiRole;
  permissions: TeleconsultationJitsiPermissions;
  validUntil: string;
  /** ISO start/end for UI (no PHI beyond names already in session). */
  startTime: string;
  endTime: string;
  reason: string | null;
}

export type TeleconsultAuditEventType =
  | "teleconsultation_token_issued"
  | "teleconsultation_join_requested"
  | "teleconsultation_joined"
  | "teleconsultation_disconnected"
  | "teleconsultation_ended"
  | "teleconsultation_failed"
  | "teleconsultation_prescription_created"
  | "teleconsultation_followup_scheduled";

export interface TeleconsultAuditEvent {
  tenantId: string | null;
  teleconsultationId: string;
  actorUserId: string;
  actorRole: TeleconsultJitsiRole;
  roomName: string;
  type: TeleconsultAuditEventType;
  timestamp: string;
  metadata?: Record<string, unknown>;
}
