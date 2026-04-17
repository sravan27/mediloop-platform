import { config } from "../../../shared/config/env.ts";
import { postgresService } from "../../../shared/services/postgresService.ts";
import { JitsiJwtService } from "./jitsiJwtService.ts";
import { TeleconsultationAuditService } from "./teleconsultationAudit.ts";
import {
  assertIssueWindow,
  assertTeleconsultationStatusForJoin,
  buildOpaqueRoomName,
  buildPermissions,
  jwtExpiresAt,
  jwtNotBefore,
} from "./teleconsultationJitsiUtils.ts";
import type {
  TeleconsultJitsiRole,
  TeleconsultationJitsiAccessResponse,
} from "./teleconsultationJitsiTypes.ts";

function isAttributedWorkspaceRow(
  row: { professional_tenant_id?: unknown; attribution_status?: unknown },
): boolean {
  return (
    row.professional_tenant_id != null &&
    String(row.attribution_status) === "attributed"
  );
}

type TcRow = {
  id: string;
  patient_id: string;
  doctor_id: string;
  start_time: string;
  end_time: string;
  status: string;
  reason: string | null;
  room_id: string | null;
  professional_tenant_id: string | null;
  attribution_status?: string | null;
};

const audit = new TeleconsultationAuditService();

let jwtService: JitsiJwtService | null = null;

function getJwtService(): JitsiJwtService {
  if (!jwtService) {
    const domain = config.JITSI_DOMAIN.trim();
    const appId = config.JITSI_APP_ID.trim();
    const secret = config.JITSI_APP_SECRET.trim();
    if (!domain || !appId || !secret) {
      throw new Error("JITSI_NOT_CONFIGURED");
    }
    jwtService = new JitsiJwtService(appId, secret, domain);
  }
  return jwtService;
}

async function loadTeleconsultationRow(id: string): Promise<TcRow | null> {
  const r = await postgresService.query(
    `SELECT t.id, t.patient_id, t.doctor_id, t.start_time, t.end_time, t.status::text AS status,
            t.reason, t.room_id, t.professional_tenant_id, t.attribution_status::text AS attribution_status
     FROM public.teleconsultations t
     WHERE t.id = $1::uuid
     LIMIT 1`,
    [id],
  );
  if (!r.rows.length) return null;
  const row = r.rows[0] as Record<string, unknown>;
  return {
    id: String(row.id),
    patient_id: String(row.patient_id),
    doctor_id: String(row.doctor_id),
    start_time: String(row.start_time),
    end_time: String(row.end_time),
    status: String(row.status),
    reason: row.reason == null ? null : String(row.reason),
    room_id: row.room_id == null ? null : String(row.room_id),
    professional_tenant_id: row.professional_tenant_id == null
      ? null
      : String(row.professional_tenant_id),
    attribution_status: row.attribution_status == null
      ? null
      : String(row.attribution_status),
  };
}

async function persistRoomName(
  teleconsultationId: string,
  roomName: string,
): Promise<void> {
  await postgresService.query(
    `UPDATE public.teleconsultations SET room_id = $1, updated_at = NOW()
     WHERE id = $2::uuid AND (room_id IS NULL OR TRIM(room_id) = '')`,
    [roomName, teleconsultationId],
  );
}

export interface IssueJitsiAccessParams {
  teleconsultationId: string;
  actorUserId: string;
  actorRole: "doctor" | "patient";
  actorTenantId: string | undefined;
  displayName: string;
  actorEmail: string | null;
}

export async function issueTeleconsultationJitsiAccess(
  params: IssueJitsiAccessParams,
): Promise<TeleconsultationJitsiAccessResponse> {
  const domain = config.JITSI_DOMAIN.trim();
  const appId = config.JITSI_APP_ID.trim();
  const secret = config.JITSI_APP_SECRET.trim();
  if (!domain || !appId || !secret) {
    throw new Error("JITSI_NOT_CONFIGURED");
  }

  const row = await loadTeleconsultationRow(params.teleconsultationId);
  if (!row) {
    throw new Error("NOT_FOUND");
  }

  assertTeleconsultationStatusForJoin(row.status);

  const start = new Date(row.start_time);
  const end = new Date(row.end_time);
  if (Number.isNaN(start.getTime()) || Number.isNaN(end.getTime())) {
    throw new Error("INVALID_SCHEDULE");
  }

  let role: TeleconsultJitsiRole;
  if (params.actorRole === "doctor") {
    if (row.doctor_id !== params.actorUserId) throw new Error("FORBIDDEN");
    if (!params.actorTenantId) throw new Error("NO_TENANT_CONTEXT");
    if (!isAttributedWorkspaceRow(row)) throw new Error("LEGACY_ROW");
    if (String(row.professional_tenant_id) !== params.actorTenantId) {
      throw new Error("FORBIDDEN");
    }
    role = "doctor";
  } else {
    if (row.patient_id !== params.actorUserId) throw new Error("FORBIDDEN");
    role = "patient";
  }

  assertIssueWindow(start, end, role);

  let roomName = row.room_id?.trim() || "";
  if (!roomName) {
    roomName = buildOpaqueRoomName(row.id);
    await persistRoomName(row.id, roomName);
  }

  const permissions = buildPermissions(role);
  const nbf = jwtNotBefore(start, role);
  const exp = jwtExpiresAt(end, role);

  const jwt = await getJwtService().sign({
    roomName,
    actorUserId: params.actorUserId,
    displayName: params.displayName,
    email: params.actorEmail ?? undefined,
    tenantId: row.professional_tenant_id,
    teleconsultationId: row.id,
    role,
    permissions,
    nbf,
    exp,
  });

  await audit.log({
    tenantId: row.professional_tenant_id,
    teleconsultationId: row.id,
    actorUserId: params.actorUserId,
    actorRole: role,
    roomName,
    type: "teleconsultation_token_issued",
    timestamp: new Date().toISOString(),
    metadata: {
      validUntil: exp.toISOString(),
      notBefore: nbf.toISOString(),
    },
  });

  return {
    jitsiDomain: domain,
    roomName,
    jwt,
    displayName: params.displayName,
    avatarUrl: null,
    role,
    permissions,
    validUntil: exp.toISOString(),
    startTime: start.toISOString(),
    endTime: end.toISOString(),
    reason: row.reason,
  };
}

export function mapJitsiAccessErrorToHttp(err: unknown): { status: number; body: string } {
  const code = err instanceof Error ? err.message : String(err);
  switch (code) {
    case "NOT_FOUND":
      return { status: 404, body: "Teleconsultation not found" };
    case "FORBIDDEN":
      return { status: 403, body: "Not allowed to join this teleconsultation" };
    case "NO_TENANT_CONTEXT":
      return { status: 403, body: "No active workspace context" };
    case "LEGACY_ROW":
      return {
        status: 409,
        body: "legacy_row_not_joinable",
      };
    case "CONSULTATION_CANCELLED":
      return { status: 400, body: "Teleconsultation is cancelled" };
    case "CONSULTATION_COMPLETED":
      return { status: 400, body: "Teleconsultation already completed" };
    case "CONSULTATION_NOT_JOINABLE":
      return { status: 400, body: "Teleconsultation is not in a joinable state" };
    case "JOIN_TOO_EARLY":
      return { status: 403, body: "Join window has not opened yet" };
    case "JOIN_WINDOW_EXPIRED":
      return { status: 403, body: "Join window has expired" };
    case "INVALID_SCHEDULE":
      return { status: 500, body: "Invalid teleconsultation schedule" };
    case "JITSI_NOT_CONFIGURED":
      return {
        status: 503,
        body: "Jitsi is not configured (set JITSI_DOMAIN, JITSI_APP_ID, JITSI_APP_SECRET)",
      };
    default:
      return { status: 500, body: "Failed to issue teleconsultation access" };
  }
}
