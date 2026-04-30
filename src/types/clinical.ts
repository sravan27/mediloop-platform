/**
 * Clinical domain types aligned with the Mediloop **Deno API + Neon Postgres** stack.
 * Use this module for prescriptions, teleconsultations, and doctor–patient connections
 * served by `backend/` (`/api/prescriptions`, `/api/teleconsultations`, etc.).
 */

/** Matches `public.connection_status` / clinical API. */
export type ConnectionStatus = "pending" | "accepted" | "rejected";

/** Matches `teleconsultation_status` enum from Neon. */
export type TeleconsultationStatus =
  | "pending"
  | "confirmed"
  | "cancelled"
  | "completed";

/** Teleconsultation row as returned by GET/POST/PATCH clinical routes (with nested joins when listed). */
export interface Teleconsultation {
  id: string;
  doctor_id: string;
  patient_id: string;
  start_time: string;
  end_time: string;
  reason?: string;
  status: TeleconsultationStatus;
  room_id?: string;
  created_at: string;
  updated_at: string;
  /** First Jitsi join recorded from Mediloop (teleconsultation). */
  video_session_started_at?: string | null;
  /** Conference end / hard stop time from Mediloop (teleconsultation). */
  video_session_ended_at?: string | null;
  meta?: Record<string, unknown>;
  /** Present on doctor/workspace API payloads when not using patient-safe mapping. */
  attribution_status?: string | null;
  professional_tenant_id?: string | null;
  created_by_membership_id?: string | null;
  /** Resolved clinic/workspace label for patient-safe responses. */
  issued_by_workspace_name?: string | null;
  /** Practice / cabinet location for in-person visits (from professional tenant). */
  practice_visit?: {
    address_line: string | null;
    lat: number | null;
    lng: number | null;
  } | null;
  doctor?: {
    id?: string;
    full_name: string;
    email: string | null;
  };
  patient?: {
    id?: string;
    full_name: string;
    email: string | null;
  };
}

/** Response from POST /api/teleconsultations/:id/jitsi/access-token */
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
  startTime: string;
  endTime: string;
  reason: string | null;
}

/** Mediloop-hosted teleconsultation chat (GET/POST …/chat/messages). */
export interface TeleconsultationChatMessage {
  id: string;
  teleconsultation_id: string;
  sender_id: string;
  sender_role: "patient" | "doctor" | "unknown";
  sender_display_name: string;
  body: string;
  message_kind?: "text" | "audio";
  audio_url?: string | null;
  audio_duration_ms?: number | null;
  audio_content_type?: string | null;
  created_at: string;
}
