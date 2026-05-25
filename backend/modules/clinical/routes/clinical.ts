import { Context, Router } from "https://deno.land/x/oak@v12.6.1/mod.ts";
import type { ResolvedActiveContext } from "../../auth/types/activeContext.ts";
import { postgresService } from "../../../shared/services/postgresService.ts";
import { config } from "../../../shared/config/env.ts";
import { emailTemplateService } from "../../../shared/services/emailTemplateService.ts";
import { isOutboundEmailDisabled } from "../../../shared/utils/emailPolicy.ts";
import {
  issueTeleconsultationJitsiAccess,
  mapJitsiAccessErrorToHttp,
} from "../services/teleconsultationJitsiAccessService.ts";
import { notifyDoctorPatientConnectionRequested } from "../services/connectionRequestNotification.ts";
import {
  fetchUserDisplayName,
  notifyConsultationRescheduleApproved,
  notifyConsultationRescheduleDenied,
  notifyConsultationReschedulePending,
  notifyDoctorConsultationRequestPending,
  notifyPatientConsultationBookedByDoctor,
} from "../services/consultationRequestNotification.ts";
import {
  approveRescheduleRequest,
  createRescheduleRequest,
  denyRescheduleRequest,
  TeleconsultationRescheduleError,
} from "../services/teleconsultationRescheduleService.ts";
import { consultationBookingLeadTimeError } from "../services/teleconsultationBookingLeadTime.ts";
import {
  r2IsConfigured,
  r2PresignedGetUrl,
  r2PresignedPutUrl,
} from "../../../shared/services/r2StorageService.ts";
import { rejectForbiddenCredentialKeysInRequestBody } from "../../../shared/utils/authUsersRequestBodyGuard.ts";
import {
  assertNoAvailabilityConflict,
  assertNoBookingConflict,
} from "../services/crossTenantAvailabilityGuard.ts";

const router = new Router();

type JwtUser = {
  id: string;
  role?: string;
  email?: string;
};

const UUID_RE =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

function getActiveContext(ctx: Context): ResolvedActiveContext | undefined {
  return (ctx.state as { activeContext?: ResolvedActiveContext }).activeContext;
}

function parseUuid(value: unknown): string | null {
  if (typeof value !== "string" || !UUID_RE.test(value.trim())) return null;
  return value.trim();
}

function roleLower(ctx: Context): string {
  const user = ctx.state.user as JwtUser | undefined;
  return (user?.role || "").toLowerCase();
}

/** Saved profile addresses (Profile → Addresses): own-user CRUD for patients and clinical roles. */
function canManageOwnSavedAddresses(ctx: Context): boolean {
  const r = roleLower(ctx);
  return (
    r === "patient" ||
    r === "doctor" ||
    r === "pharmacist" ||
    r === "pharmacy_owner" ||
    r === "cabinet_owner" ||
    r === "doctor_owner"
  );
}

function isPharmacyProfessionalRole(role: string): boolean {
  return role === "pharmacist" || role === "pharmacy_owner";
}

function isDoctorProfessionalRole(role: string): boolean {
  return (
    role === "doctor" ||
    role === "cabinet_owner" ||
    role === "doctor_owner"
  );
}

/** Option C Phase 4: workspace lists only see rows attributed to that tenant. */
const TENANT_SCOPE = (alias: string, paramIndex: number) =>
  ` AND ${alias}.professional_tenant_id = $${paramIndex}::uuid
    AND ${alias}.attribution_status = 'attributed'::public.clinical_attribution_status`;

/** Single teleconsultation row with user + tenant joins (detail API / video-session hooks). */
async function fetchTeleconsultationDetailRow(
  id: string,
): Promise<Record<string, unknown> | null> {
  const r = await postgresService.query(
    `SELECT t.*,
        dp.id AS patient_user_id, dp.full_name AS patient_full_name, dp.email AS patient_email,
        dd.id AS doctor_user_id, dd.full_name AS doctor_full_name, dd.email AS doctor_email,
        prof_t.name AS issued_by_workspace_name,
        prof_t.visit_address_line AS practice_visit_address_line,
        prof_t.visit_lat AS practice_visit_lat,
        prof_t.visit_lng AS practice_visit_lng
       FROM public.teleconsultations t
       INNER JOIN auth.users dp ON dp.id = t.patient_id
       INNER JOIN auth.users dd ON dd.id = t.doctor_id
       LEFT JOIN public.tenants prof_t ON prof_t.id = t.professional_tenant_id
       WHERE t.id = $1::uuid
       LIMIT 1`,
    [id],
  );
  if (!r.rows.length) return null;
  return r.rows[0] as Record<string, unknown>;
}

const LEGACY_ROW_BODY = {
  error: "legacy_row_not_mutable",
  message:
    "This clinical record is not workspace-attributed. It cannot be changed from a normal professional route; use review or admin flow.",
} as const;

function isAttributedWorkspaceRow(
  row: { professional_tenant_id?: unknown; attribution_status?: unknown },
): boolean {
  return (
    row.professional_tenant_id != null &&
    String(row.attribution_status) === "attributed"
  );
}

function requireActiveContext(
  ctx: Context,
): ResolvedActiveContext | null {
  const ac = getActiveContext(ctx);
  if (!ac?.tenantId || !ac?.membershipId) {
    ctx.response.status = 403;
    ctx.response.body = { error: "No active workspace context" };
    return null;
  }
  return ac;
}

type TeleconsultationChatAccess =
  | {
    ok: true;
    teleconsultationId: string;
    patientId: string;
    doctorId: string;
    viewerIsDoctor: boolean;
  }
  | { ok: false };

/** Mediloop-hosted chat (no Jitsi); same access boundary as teleconsultation detail. */
async function authorizeTeleconsultationChatAccess(
  ctx: Context,
  teleconsultationId: string,
): Promise<TeleconsultationChatAccess> {
  const user = ctx.state.user as JwtUser | undefined;
  if (!user?.id) {
    ctx.response.status = 401;
    ctx.response.body = { error: "Unauthorized" };
    return { ok: false };
  }
  const role = roleLower(ctx);
  if (role !== "doctor" && role !== "patient") {
    ctx.response.status = 403;
    ctx.response.body = {
      error: "Only doctors and patients can use teleconsultation chat",
    };
    return { ok: false };
  }

  const row = await fetchTeleconsultationDetailRow(teleconsultationId);
  if (!row) {
    ctx.response.status = 404;
    ctx.response.body = { error: "Consultation not found" };
    return { ok: false };
  }
  const st = String(row.status ?? "");
  if (st === "cancelled") {
    ctx.response.status = 403;
    ctx.response.body = {
      error: "Chat is not available for cancelled consultations",
    };
    return { ok: false };
  }

  const patientId = String(row.patient_id);
  const doctorId = String(row.doctor_id);

  if (role === "patient") {
    if (patientId !== user.id) {
      ctx.response.status = 404;
      ctx.response.body = { error: "Consultation not found" };
      return { ok: false };
    }
    return {
      ok: true,
      teleconsultationId,
      patientId,
      doctorId,
      viewerIsDoctor: false,
    };
  }

  const ac = requireActiveContext(ctx);
  if (!ac) return { ok: false };
  const check = await postgresService.query(
    `SELECT t.id FROM public.teleconsultations t
     WHERE t.id = $1::uuid AND t.doctor_id = $2::uuid ${TENANT_SCOPE("t", 3)}`,
    [teleconsultationId, user.id, ac.tenantId],
  );
  if (!check.rows.length) {
    ctx.response.status = 404;
    ctx.response.body = {
      error: "Consultation not found or not in this workspace",
    };
    return { ok: false };
  }
  return {
    ok: true,
    teleconsultationId,
    patientId,
    doctorId,
    viewerIsDoctor: true,
  };
}

async function readJson(
  ctx: Context,
): Promise<Record<string, unknown> | null> {
  try {
    const body = await ctx.request.body({ type: "json" }).value;
    if (body != null && typeof body === "object" && !Array.isArray(body)) {
      const raw = body as Record<string, unknown>;
      if (!rejectForbiddenCredentialKeysInRequestBody(ctx, raw)) return null;
      return raw;
    }
    return {};
  } catch {
    ctx.response.status = 400;
    ctx.response.body = { error: "Invalid JSON body" };
    return null;
  }
}

const PATIENT_ADDRESS_TYPES = new Set(["main", "secondary", "work"]);

function parsePatientAddressType(
  value: unknown,
): "main" | "secondary" | "work" | null {
  if (typeof value !== "string") return null;
  const t = value.trim().toLowerCase();
  return PATIENT_ADDRESS_TYPES.has(t) ? (t as "main" | "secondary" | "work") : null;
}

function mapPatientAddressRow(row: Record<string, unknown>) {
  return {
    id: String(row.id),
    user_id: String(row.user_id),
    street: String(row.street ?? ""),
    city: String(row.city ?? ""),
    postal_code: String(row.postal_code ?? ""),
    country: String(row.country ?? ""),
    type: String(row.type ?? "secondary"),
    is_default: Boolean(row.is_default),
  };
}

const NEXT_OF_KIN_RELATIONS = new Set([
  "parent",
  "child",
  "spouse",
  "sibling",
  "friend",
  "other",
]);

function parseNextOfKinRelation(value: unknown): string | null {
  if (typeof value !== "string") return null;
  const r = value.trim().toLowerCase();
  return NEXT_OF_KIN_RELATIONS.has(r) ? r : null;
}

function mapNextOfKinRow(row: Record<string, unknown>) {
  return {
    id: String(row.id),
    user_id: String(row.user_id),
    full_name: String(row.full_name ?? ""),
    phone_number: String(row.phone_number ?? ""),
    relation: String(row.relation ?? "other"),
    street: String(row.street ?? ""),
    city: String(row.city ?? ""),
    postal_code: String(row.postal_code ?? ""),
    country: String(row.country ?? ""),
    created_at: row.created_at != null ? String(row.created_at) : "",
    updated_at: row.updated_at != null ? String(row.updated_at) : "",
  };
}

async function userExists(userId: string): Promise<boolean> {
  const r = await postgresService.query(
    `SELECT 1 FROM auth.users WHERE id = $1::uuid LIMIT 1`,
    [userId],
  );
  return r.rows.length > 0;
}

async function fetchUserFullName(userId: string): Promise<string> {
  const r = await postgresService.query(
    `SELECT full_name FROM auth.users WHERE id = $1::uuid LIMIT 1`,
    [userId],
  );
  if (!r.rows.length) return "User";
  const name = (r.rows[0] as { full_name?: unknown }).full_name;
  return typeof name === "string" && name.trim().length > 0 ? name.trim() : "User";
}

async function doctorHasMembershipInTenant(
  doctorUserId: string,
  tenantId: string,
): Promise<boolean> {
  const r = await postgresService.query(
    `SELECT 1 FROM public.user_tenants
     WHERE user_id = $1::uuid AND tenant_id = $2::uuid
     LIMIT 1`,
    [doctorUserId, tenantId],
  );
  return r.rows.length > 0;
}

function mapDoctorPatientConnectionRows(
  rows: Record<string, unknown>[],
  options?: { forPatient?: boolean },
): Record<string, unknown>[] {
  return rows.map((row) => {
    const base: Record<string, unknown> = {
      id: String(row.id),
      doctor_id: String(row.doctor_id),
      patient_id: String(row.patient_id),
      status: row.status,
      created_at: row.created_at,
      updated_at: row.updated_at,
      is_primary_gp: Boolean(row.is_primary_gp),
      professional_tenant_id: row.professional_tenant_id ?? null,
      created_by_membership_id: row.created_by_membership_id ?? null,
      attribution_status: row.attribution_status ?? null,
      doctor: {
        id: String(row.doctor_id),
        full_name: (row.doctor_full_name as string) ?? "Unknown Doctor",
        email: (row.doctor_email as string | null) ?? null,
        license_number: null,
      },
      patient: {
        id: String(row.patient_id),
        full_name: (row.patient_full_name as string) ?? "Unknown Patient",
        email: (row.patient_email as string | null) ?? null,
      },
    };
    if (options?.forPatient) {
      delete base.professional_tenant_id;
      delete base.created_by_membership_id;
      delete base.attribution_status;
    }
    return base;
  });
}

/** Patient-safe prescription shape — no internal workspace / membership ids. */
function mapPrescriptionRowForPatient(
  row: Record<string, unknown>,
): Record<string, unknown> {
  return {
    id: String(row.id),
    doctor_id: String(row.doctor_id),
    patient_id: String(row.patient_id),
    medication_name: row.medication_name,
    dosage: row.dosage,
    frequency: row.frequency,
    duration: row.duration,
    notes: row.notes ?? null,
    status: row.status,
    created_at: row.created_at,
    updated_at: row.updated_at,
    doctor_full_name: row.doctor_full_name ?? null,
    patient_full_name: row.patient_full_name ?? null,
    issued_by_workspace_name: row.issued_by_workspace_name ?? null,
  };
}

/**
 * GET /api/clinical/platform-stats — public aggregate counts (Neon).
 * Mounted in `main.ts` **before** `authMiddleware` so marketing / home never need a JWT.
 */
export async function servePlatformClinicalStats(ctx: Context): Promise<void> {
  try {
    const r = await postgresService.query(
      `SELECT
        (SELECT COUNT(*)::int FROM public.legacy_prescriptions_v1) AS prescriptions_count,
        (SELECT COUNT(*)::int FROM public.teleconsultations) AS teleconsultations_count,
        (SELECT COUNT(*)::int FROM public.doctor_patient_connections) AS connections_count,
        (SELECT COUNT(*)::int FROM public.orders) AS orders_count,
        (SELECT COUNT(*)::int FROM public.pharmacies WHERE COALESCE(endorsed, false) = true) AS pharmacies_count,
        (SELECT COUNT(*)::int FROM auth.users WHERE LOWER(TRIM(COALESCE(role::text, ''))) = 'doctor') AS doctors_count`,
    );
    const row = r.rows[0] as Record<string, number>;
    ctx.response.body = {
      prescriptions_count: row.prescriptions_count ?? 0,
      teleconsultations_count: row.teleconsultations_count ?? 0,
      connections_count: row.connections_count ?? 0,
      orders_count: row.orders_count ?? 0,
      pharmacies_count: row.pharmacies_count ?? 0,
      doctors_count: row.doctors_count ?? 0,
    };
  } catch (e) {
    console.error("[clinical] platform-stats error:", e);
    ctx.response.status = 500;
    ctx.response.body = { error: "Failed to load platform stats" };
  }
}

/** GET /api/clinical/legacy/prescriptions — filtered by JWT role (patient / doctor / pharmacist). */
router.get("/api/clinical/legacy/prescriptions", async (ctx) => {
  const user = ctx.state.user as JwtUser | undefined;
  if (!user?.id) {
    ctx.response.status = 401;
    ctx.response.body = { error: "Unauthorized" };
    return;
  }

  const role = (user.role || "").toLowerCase();
  const activeContext = getActiveContext(ctx);

  try {
    if (role === "patient") {
      const result = await postgresService.query(
        `SELECT p.*, doc.full_name AS doctor_full_name, pat.full_name AS patient_full_name,
            prof_t.name AS issued_by_workspace_name
         FROM public.legacy_prescriptions_v1 p
         INNER JOIN auth.users doc ON doc.id = p.doctor_id
         INNER JOIN auth.users pat ON pat.id = p.patient_id
         LEFT JOIN public.tenants prof_t ON prof_t.id = p.professional_tenant_id
         WHERE p.patient_id = $1::uuid
         ORDER BY p.created_at DESC`,
        [user.id],
      );
      ctx.response.body = {
        prescriptions: result.rows.map((r) => mapPrescriptionRowForPatient(r)),
      };
      return;
    }

    if (role === "doctor") {
      if (!activeContext?.tenantId) {
        ctx.response.status = 403;
        ctx.response.body = { error: "No active workspace context" };
        return;
      }
      const result = await postgresService.query(
        `SELECT p.*, doc.full_name AS doctor_full_name, pat.full_name AS patient_full_name
         FROM public.legacy_prescriptions_v1 p
         INNER JOIN auth.users doc ON doc.id = p.doctor_id
         INNER JOIN auth.users pat ON pat.id = p.patient_id
         WHERE p.doctor_id = $1::uuid
         ${TENANT_SCOPE("p", 2)}
         ORDER BY p.created_at DESC`,
        [user.id, activeContext.tenantId],
      );
      ctx.response.body = { prescriptions: result.rows };
      return;
    }

    if (isPharmacyProfessionalRole(role)) {
      if (!activeContext?.tenantId) {
        ctx.response.status = 403;
        ctx.response.body = { error: "No active workspace context" };
        return;
      }
      const result = await postgresService.query(
        `SELECT p.*, doc.full_name AS doctor_full_name, pat.full_name AS patient_full_name
         FROM public.legacy_prescriptions_v1 p
         INNER JOIN auth.users doc ON doc.id = p.doctor_id
         INNER JOIN auth.users pat ON pat.id = p.patient_id
         WHERE 1=1
         ${TENANT_SCOPE("p", 1)}
         ORDER BY p.created_at DESC`,
        [activeContext.tenantId],
      );
      ctx.response.body = { prescriptions: result.rows };
      return;
    }

    ctx.response.body = { prescriptions: [] };
  } catch (e) {
    console.error("[clinical] prescriptions list error:", e);
    ctx.response.status = 500;
    ctx.response.body = { error: "Failed to load prescriptions" };
  }
});

/** POST /api/clinical/legacy/prescriptions — doctor; sets professional_tenant_id + created_by_membership_id. */
router.post("/api/clinical/legacy/prescriptions", async (ctx) => {
  const user = ctx.state.user as JwtUser | undefined;
  if (!user?.id) {
    ctx.response.status = 401;
    ctx.response.body = { error: "Unauthorized" };
    return;
  }
  if (roleLower(ctx) !== "doctor") {
    ctx.response.status = 403;
    ctx.response.body = { error: "Only doctors can create prescriptions" };
    return;
  }
  const ac = requireActiveContext(ctx);
  if (!ac) return;

  const raw = await readJson(ctx);
  if (raw === null) return;

  const patientId = parseUuid(raw.patient_id);
  const medicationName = typeof raw.medication_name === "string"
    ? raw.medication_name.trim()
    : "";
  const dosage = typeof raw.dosage === "string" ? raw.dosage.trim() : "";
  const frequency = typeof raw.frequency === "string"
    ? raw.frequency.trim()
    : "";
  const duration = typeof raw.duration === "string" ? raw.duration.trim() : "";
  const notes = typeof raw.notes === "string" ? raw.notes.trim() : null;
  const statusRaw = typeof raw.status === "string"
    ? raw.status.trim().toLowerCase()
    : "draft";
  const allowedStatus = new Set(["draft", "active", "completed"]);
  const status = allowedStatus.has(statusRaw) ? statusRaw : "draft";

  if (!patientId || !medicationName || !dosage || !frequency || !duration) {
    ctx.response.status = 400;
    ctx.response.body = {
      error:
        "patient_id (uuid), medication_name, dosage, frequency, and duration are required",
    };
    return;
  }

  if (patientId === user.id) {
    ctx.response.status = 400;
    ctx.response.body = { error: "patient_id cannot be the prescribing doctor" };
    return;
  }

  if (!(await userExists(patientId))) {
    ctx.response.status = 400;
    ctx.response.body = { error: "Unknown patient_id" };
    return;
  }

  try {
    const result = await postgresService.query(
      `INSERT INTO public.legacy_prescriptions_v1
        (doctor_id, patient_id, medication_name, dosage, frequency, duration, notes, status,
         professional_tenant_id, created_by_membership_id)
       VALUES ($1::uuid, $2::uuid, $3, $4, $5, $6, $7, $8::prescription_status, $9::uuid, $10::uuid)
       RETURNING *`,
      [
        user.id,
        patientId,
        medicationName,
        dosage,
        frequency,
        duration,
        notes,
        status,
        ac.tenantId,
        ac.membershipId,
      ],
    );
    ctx.response.status = 201;
    ctx.response.body = { prescription: result.rows[0] };
  } catch (e) {
    console.error("[clinical] prescription create error:", e);
    ctx.response.status = 500;
    ctx.response.body = { error: "Failed to create prescription" };
  }
});

/** PUT /api/clinical/legacy/prescriptions/:id — doctor; scoped to same workspace as row (or legacy NULL). */
router.put("/api/clinical/legacy/prescriptions/:id", async (ctx) => {
  const user = ctx.state.user as JwtUser | undefined;
  if (!user?.id) {
    ctx.response.status = 401;
    ctx.response.body = { error: "Unauthorized" };
    return;
  }
  if (roleLower(ctx) !== "doctor") {
    ctx.response.status = 403;
    ctx.response.body = { error: "Only doctors can update prescriptions" };
    return;
  }
  const ac = requireActiveContext(ctx);
  if (!ac) return;

  const id = parseUuid(ctx.params.id);
  if (!id) {
    ctx.response.status = 400;
    ctx.response.body = { error: "Invalid prescription id" };
    return;
  }

  const raw = await readJson(ctx);
  if (raw === null) return;

  const medicationName = typeof raw.medication_name === "string"
    ? raw.medication_name.trim()
    : undefined;
  const dosage = typeof raw.dosage === "string" ? raw.dosage.trim() : undefined;
  const frequency = typeof raw.frequency === "string"
    ? raw.frequency.trim()
    : undefined;
  const duration = typeof raw.duration === "string"
    ? raw.duration.trim()
    : undefined;
  const notes = raw.notes === undefined
    ? undefined
    : typeof raw.notes === "string"
    ? raw.notes.trim()
    : null;
  const statusRaw = typeof raw.status === "string"
    ? raw.status.trim().toLowerCase()
    : undefined;
  const allowedStatus = new Set(["draft", "active", "completed"]);
  const status = statusRaw && allowedStatus.has(statusRaw)
    ? statusRaw
    : undefined;

  if (
    medicationName === undefined && dosage === undefined &&
    frequency === undefined && duration === undefined && notes === undefined &&
    status === undefined
  ) {
    ctx.response.status = 400;
    ctx.response.body = { error: "No fields to update" };
    return;
  }

  try {
    const meta = await postgresService.query(
      `SELECT p.id, p.professional_tenant_id, p.attribution_status::text AS attribution_status
       FROM public.legacy_prescriptions_v1 AS p
       WHERE p.id = $1::uuid AND p.doctor_id = $2::uuid`,
      [id, user.id],
    );
    const pr = meta.rows[0] as
      | {
        professional_tenant_id?: unknown;
        attribution_status?: string;
      }
      | undefined;
    if (!pr) {
      ctx.response.status = 404;
      ctx.response.body = { error: "Prescription not found or not in this workspace" };
      return;
    }
    if (!isAttributedWorkspaceRow(pr)) {
      ctx.response.status = 409;
      ctx.response.body = LEGACY_ROW_BODY;
      return;
    }
    if (String(pr.professional_tenant_id) !== ac.tenantId) {
      ctx.response.status = 404;
      ctx.response.body = { error: "Prescription not found or not in this workspace" };
      return;
    }

    const sets: string[] = ["updated_at = NOW()"];
    const params: unknown[] = [];
    let i = 1;

    if (medicationName !== undefined) {
      sets.push(`medication_name = $${i++}`);
      params.push(medicationName);
    }
    if (dosage !== undefined) {
      sets.push(`dosage = $${i++}`);
      params.push(dosage);
    }
    if (frequency !== undefined) {
      sets.push(`frequency = $${i++}`);
      params.push(frequency);
    }
    if (duration !== undefined) {
      sets.push(`duration = $${i++}`);
      params.push(duration);
    }
    if (notes !== undefined) {
      sets.push(`notes = $${i++}`);
      params.push(notes);
    }
    if (status !== undefined) {
      sets.push(`status = $${i++}::prescription_status`);
      params.push(status);
    }

    const baseLen = params.length;
    const idParam = baseLen + 1;
    const docParam = baseLen + 2;
    const tenParam = baseLen + 3;
    params.push(id, user.id, ac.tenantId);

    const sql =
      `UPDATE public.legacy_prescriptions_v1 AS p SET ${sets.join(", ")}
       WHERE p.id = $${idParam}::uuid AND p.doctor_id = $${docParam}::uuid
       ${TENANT_SCOPE("p", tenParam)}
       RETURNING *`;

    const result = await postgresService.query(sql, params);
    ctx.response.body = { prescription: result.rows[0] };
  } catch (e) {
    console.error("[clinical] prescription update error:", e);
    ctx.response.status = 500;
    ctx.response.body = { error: "Failed to update prescription" };
  }
});

/** GET /api/clinical/legacy/prescriptions/:id — one row; same scope rules as list. */
router.get("/api/clinical/legacy/prescriptions/:id", async (ctx) => {
  const user = ctx.state.user as JwtUser | undefined;
  if (!user?.id) {
    ctx.response.status = 401;
    ctx.response.body = { error: "Unauthorized" };
    return;
  }

  const id = parseUuid(ctx.params.id);
  if (!id) {
    ctx.response.status = 400;
    ctx.response.body = { error: "Invalid prescription id" };
    return;
  }

  const role = (user.role || "").toLowerCase();
  const activeContext = getActiveContext(ctx);

  try {
    const select =
      `SELECT p.*, doc.full_name AS doctor_full_name, pat.full_name AS patient_full_name
       FROM public.legacy_prescriptions_v1 p
       INNER JOIN auth.users doc ON doc.id = p.doctor_id
       INNER JOIN auth.users pat ON pat.id = p.patient_id
       WHERE p.id = $1::uuid`;

    const selectPatient =
      `SELECT p.*, doc.full_name AS doctor_full_name, pat.full_name AS patient_full_name,
          prof_t.name AS issued_by_workspace_name
       FROM public.legacy_prescriptions_v1 p
       INNER JOIN auth.users doc ON doc.id = p.doctor_id
       INNER JOIN auth.users pat ON pat.id = p.patient_id
       LEFT JOIN public.tenants prof_t ON prof_t.id = p.professional_tenant_id
       WHERE p.id = $1::uuid`;

    if (role === "superadmin") {
      const result = await postgresService.query(select, [id]);
      if (!result.rows.length) {
        ctx.response.status = 404;
        ctx.response.body = { error: "Prescription not found" };
        return;
      }
      ctx.response.body = { prescription: result.rows[0] };
      return;
    }

    if (role === "patient") {
      const result = await postgresService.query(
        `${selectPatient} AND p.patient_id = $2::uuid`,
        [id, user.id],
      );
      if (!result.rows.length) {
        ctx.response.status = 404;
        ctx.response.body = { error: "Prescription not found" };
        return;
      }
      ctx.response.body = {
        prescription: mapPrescriptionRowForPatient(
          result.rows[0] as Record<string, unknown>,
        ),
      };
      return;
    }

    if (role === "doctor") {
      if (!activeContext?.tenantId) {
        ctx.response.status = 403;
        ctx.response.body = { error: "No active workspace context" };
        return;
      }
      const result = await postgresService.query(
        `${select} AND p.doctor_id = $2::uuid ${TENANT_SCOPE("p", 3)}`,
        [id, user.id, activeContext.tenantId],
      );
      if (!result.rows.length) {
        ctx.response.status = 404;
        ctx.response.body = { error: "Prescription not found" };
        return;
      }
      ctx.response.body = { prescription: result.rows[0] };
      return;
    }

    if (isPharmacyProfessionalRole(role)) {
      if (!activeContext?.tenantId) {
        ctx.response.status = 403;
        ctx.response.body = { error: "No active workspace context" };
        return;
      }
      const result = await postgresService.query(
        `${select} ${TENANT_SCOPE("p", 2)}`,
        [id, activeContext.tenantId],
      );
      if (!result.rows.length) {
        ctx.response.status = 404;
        ctx.response.body = { error: "Prescription not found" };
        return;
      }
      ctx.response.body = { prescription: result.rows[0] };
      return;
    }

    ctx.response.status = 403;
    ctx.response.body = { error: "Not allowed" };
  } catch (e) {
    console.error("[clinical] prescription get error:", e);
    ctx.response.status = 500;
    ctx.response.body = { error: "Failed to load prescription" };
  }
});

/** DELETE /api/clinical/legacy/prescriptions/:id — doctor; tenant-scoped (excludes cross-tenant rows). */
router.delete("/api/clinical/legacy/prescriptions/:id", async (ctx) => {
  const user = ctx.state.user as JwtUser | undefined;
  if (!user?.id) {
    ctx.response.status = 401;
    ctx.response.body = { error: "Unauthorized" };
    return;
  }
  if (roleLower(ctx) !== "doctor") {
    ctx.response.status = 403;
    ctx.response.body = { error: "Only doctors can delete prescriptions" };
    return;
  }
  const ac = requireActiveContext(ctx);
  if (!ac) return;

  const id = parseUuid(ctx.params.id);
  if (!id) {
    ctx.response.status = 400;
    ctx.response.body = { error: "Invalid prescription id" };
    return;
  }

  try {
    const meta = await postgresService.query(
      `SELECT p.id, p.professional_tenant_id, p.attribution_status::text AS attribution_status
       FROM public.legacy_prescriptions_v1 AS p
       WHERE p.id = $1::uuid AND p.doctor_id = $2::uuid`,
      [id, user.id],
    );
    const pr = meta.rows[0] as
      | {
        professional_tenant_id?: unknown;
        attribution_status?: string;
      }
      | undefined;
    if (!pr) {
      ctx.response.status = 404;
      ctx.response.body = { error: "Prescription not found or not in this workspace" };
      return;
    }
    if (!isAttributedWorkspaceRow(pr)) {
      ctx.response.status = 409;
      ctx.response.body = LEGACY_ROW_BODY;
      return;
    }
    if (String(pr.professional_tenant_id) !== ac.tenantId) {
      ctx.response.status = 404;
      ctx.response.body = { error: "Prescription not found or not in this workspace" };
      return;
    }

    const result = await postgresService.query(
      `DELETE FROM public.legacy_prescriptions_v1 AS p
       WHERE p.id = $1::uuid AND p.doctor_id = $2::uuid
       ${TENANT_SCOPE("p", 3)}
       RETURNING id`,
      [id, user.id, ac.tenantId],
    );
    if (!result.rows.length) {
      ctx.response.status = 404;
      ctx.response.body = { error: "Prescription not found or not in this workspace" };
      return;
    }
    ctx.response.body = { ok: true, id: String(result.rows[0].id) };
  } catch (e) {
    console.error("[clinical] prescription delete error:", e);
    ctx.response.status = 500;
    ctx.response.body = { error: "Failed to delete prescription" };
  }
});

/** GET /api/teleconsultations — filtered by JWT role. Pharmacists may pass `?for_doctor_id=` for a colleague in the same workspace. */
router.get("/api/teleconsultations", async (ctx) => {
  const user = ctx.state.user as JwtUser | undefined;
  if (!user?.id) {
    ctx.response.status = 401;
    ctx.response.body = { error: "Unauthorized" };
    return;
  }

  const role = (user.role || "").toLowerCase();
  const activeContext = getActiveContext(ctx);
  const forDoctorRaw = ctx.request.url.searchParams.get("for_doctor_id");
  const forDoctorId = forDoctorRaw ? parseUuid(forDoctorRaw) : null;

  try {
    const baseSelect =
      `SELECT t.*,
        dp.id AS patient_user_id, dp.full_name AS patient_full_name, dp.email AS patient_email,
        dd.id AS doctor_user_id, dd.full_name AS doctor_full_name, dd.email AS doctor_email,
        prof_t.name AS issued_by_workspace_name,
        prof_t.visit_address_line AS practice_visit_address_line,
        prof_t.visit_lat AS practice_visit_lat,
        prof_t.visit_lng AS practice_visit_lng
       FROM public.teleconsultations t
       INNER JOIN auth.users dp ON dp.id = t.patient_id
       INNER JOIN auth.users dd ON dd.id = t.doctor_id
       LEFT JOIN public.tenants prof_t ON prof_t.id = t.professional_tenant_id`;

    if (role === "patient") {
      const result = await postgresService.query(
        `${baseSelect} WHERE t.patient_id = $1::uuid ORDER BY t.start_time ASC`,
        [user.id],
      );
      ctx.response.body = {
        consultations: mapTeleconsultationRows(result.rows, { forPatient: true }),
      };
      return;
    }

    if (role === "doctor") {
      if (!activeContext?.tenantId) {
        ctx.response.status = 403;
        ctx.response.body = { error: "No active workspace context" };
        return;
      }
      if (forDoctorId && forDoctorId !== user.id) {
        ctx.response.status = 403;
        ctx.response.body = { error: "Doctors may only list their own consultations" };
        return;
      }
      const result = await postgresService.query(
        `${baseSelect}
         WHERE t.doctor_id = $1::uuid
         ${TENANT_SCOPE("t", 2)}
         ORDER BY t.start_time ASC`,
        [user.id, activeContext.tenantId],
      );
      ctx.response.body = { consultations: mapTeleconsultationRows(result.rows) };
      return;
    }

    if (isPharmacyProfessionalRole(role)) {
      if (!activeContext?.tenantId) {
        ctx.response.status = 403;
        ctx.response.body = { error: "No active workspace context" };
        return;
      }
      if (forDoctorId) {
        const ok = await doctorHasMembershipInTenant(
          forDoctorId,
          activeContext.tenantId,
        );
        if (!ok) {
          ctx.response.status = 403;
          ctx.response.body = {
            error: "Doctor is not a member of this workspace",
          };
          return;
        }
        const result = await postgresService.query(
          `${baseSelect}
           WHERE t.doctor_id = $1::uuid
           ${TENANT_SCOPE("t", 2)}
           ORDER BY t.start_time ASC`,
          [forDoctorId, activeContext.tenantId],
        );
        ctx.response.body = { consultations: mapTeleconsultationRows(result.rows) };
        return;
      }
      const result = await postgresService.query(
        `${baseSelect}
         WHERE 1=1
         ${TENANT_SCOPE("t", 1)}
         ORDER BY t.start_time ASC`,
        [activeContext.tenantId],
      );
      ctx.response.body = { consultations: mapTeleconsultationRows(result.rows) };
      return;
    }

    ctx.response.body = { consultations: [] };
  } catch (e) {
    console.error("[clinical] teleconsultations list error:", e);
    ctx.response.status = 500;
    ctx.response.body = { error: "Failed to load teleconsultations" };
  }
});

/** GET /api/teleconsultations/:id — doctor (workspace-scoped) or patient (own row). */
router.get("/api/teleconsultations/:id", async (ctx) => {
  const user = ctx.state.user as JwtUser | undefined;
  if (!user?.id) {
    ctx.response.status = 401;
    ctx.response.body = { error: "Unauthorized" };
    return;
  }
  const id = parseUuid(ctx.params.id);
  if (!id) {
    ctx.response.status = 400;
    ctx.response.body = { error: "Invalid id" };
    return;
  }
  const role = (user.role || "").toLowerCase();

  try {
    const baseSelect =
      `SELECT t.*,
        dp.id AS patient_user_id, dp.full_name AS patient_full_name, dp.email AS patient_email,
        dd.id AS doctor_user_id, dd.full_name AS doctor_full_name, dd.email AS doctor_email,
        prof_t.name AS issued_by_workspace_name,
        prof_t.visit_address_line AS practice_visit_address_line,
        prof_t.visit_lat AS practice_visit_lat,
        prof_t.visit_lng AS practice_visit_lng
       FROM public.teleconsultations t
       INNER JOIN auth.users dp ON dp.id = t.patient_id
       INNER JOIN auth.users dd ON dd.id = t.doctor_id
       LEFT JOIN public.tenants prof_t ON prof_t.id = t.professional_tenant_id`;

    if (role === "patient") {
      const result = await postgresService.query(
        `${baseSelect} WHERE t.id = $1::uuid AND t.patient_id = $2::uuid`,
        [id, user.id],
      );
      if (!result.rows.length) {
        ctx.response.status = 404;
        ctx.response.body = { error: "Consultation not found" };
        return;
      }
      ctx.response.body = {
        consultation: mapTeleconsultationRows(result.rows, { forPatient: true })[0],
      };
      return;
    }

    if (role === "doctor") {
      const ac = requireActiveContext(ctx);
      if (!ac) return;
      const result = await postgresService.query(
        `${baseSelect}
         WHERE t.id = $1::uuid AND t.doctor_id = $2::uuid
         ${TENANT_SCOPE("t", 3)}`,
        [id, user.id, ac.tenantId],
      );
      if (!result.rows.length) {
        ctx.response.status = 404;
        ctx.response.body = { error: "Consultation not found or not in this workspace" };
        return;
      }
      ctx.response.body = {
        consultation: mapTeleconsultationRows(result.rows)[0],
      };
      return;
    }

    ctx.response.status = 403;
    ctx.response.body = { error: "Not allowed to read teleconsultations" };
  } catch (e) {
    console.error("[clinical] teleconsultation get error:", e);
    ctx.response.status = 500;
    ctx.response.body = { error: "Failed to load teleconsultation" };
  }
});

/**
 * POST /api/teleconsultations/:id/video-session/start
 * First join from Mediloop Jitsi (server clock). Patient or attributed-workspace doctor only.
 */
router.post("/api/teleconsultations/:id/video-session/start", async (ctx) => {
  const user = ctx.state.user as JwtUser | undefined;
  if (!user?.id) {
    ctx.response.status = 401;
    ctx.response.body = { error: "Unauthorized" };
    return;
  }
  const id = parseUuid(ctx.params.id);
  if (!id) {
    ctx.response.status = 400;
    ctx.response.body = { error: "Invalid id" };
    return;
  }
  const role = roleLower(ctx);
  try {
    let touched = false;
    if (role === "patient") {
      const up = await postgresService.query(
        `UPDATE public.teleconsultations t
         SET video_session_started_at = COALESCE(t.video_session_started_at, NOW()),
             updated_at = NOW()
         WHERE t.id = $1::uuid
           AND t.patient_id = $2::uuid
           AND t.status = 'confirmed'::teleconsultation_status
         RETURNING t.id`,
        [id, user.id],
      );
      touched = up.rows.length > 0;
    } else if (role === "doctor") {
      const ac = requireActiveContext(ctx);
      if (!ac) return;
      const up = await postgresService.query(
        `UPDATE public.teleconsultations t
         SET video_session_started_at = COALESCE(t.video_session_started_at, NOW()),
             updated_at = NOW()
         WHERE t.id = $1::uuid
           AND t.doctor_id = $2::uuid
           AND t.status = 'confirmed'::teleconsultation_status
           ${TENANT_SCOPE("t", 3)}
         RETURNING t.id`,
        [id, user.id, ac.tenantId],
      );
      touched = up.rows.length > 0;
    } else {
      ctx.response.status = 403;
      ctx.response.body = { error: "Not allowed" };
      return;
    }
    if (!touched) {
      ctx.response.status = 404;
      ctx.response.body = {
        error: "Consultation not found or not in a state that accepts a session start",
      };
      return;
    }
    const row = await fetchTeleconsultationDetailRow(id);
    if (!row) {
      ctx.response.status = 404;
      ctx.response.body = { error: "Consultation not found" };
      return;
    }
    const forPatient = role === "patient";
    ctx.response.body = {
      consultation: mapTeleconsultationRows([row], forPatient ? { forPatient: true } : undefined)[0],
    };
  } catch (e) {
    console.error("[clinical] video-session/start error:", e);
    ctx.response.status = 500;
    ctx.response.body = { error: "Failed to record session start" };
  }
});

/**
 * POST /api/teleconsultations/:id/video-session/end
 * Marks scheduled video end (server clock). Allowed while confirmed or completed.
 */
router.post("/api/teleconsultations/:id/video-session/end", async (ctx) => {
  const user = ctx.state.user as JwtUser | undefined;
  if (!user?.id) {
    ctx.response.status = 401;
    ctx.response.body = { error: "Unauthorized" };
    return;
  }
  const id = parseUuid(ctx.params.id);
  if (!id) {
    ctx.response.status = 400;
    ctx.response.body = { error: "Invalid id" };
    return;
  }
  const role = roleLower(ctx);
  try {
    let touched = false;
    if (role === "patient") {
      const up = await postgresService.query(
        `UPDATE public.teleconsultations t
         SET video_session_ended_at = NOW(),
             updated_at = NOW()
         WHERE t.id = $1::uuid
           AND t.patient_id = $2::uuid
           AND t.status IN (
             'confirmed'::teleconsultation_status,
             'completed'::teleconsultation_status
           )
         RETURNING t.id`,
        [id, user.id],
      );
      touched = up.rows.length > 0;
    } else if (role === "doctor") {
      const ac = requireActiveContext(ctx);
      if (!ac) return;
      const up = await postgresService.query(
        `UPDATE public.teleconsultations t
         SET video_session_ended_at = NOW(),
             updated_at = NOW()
         WHERE t.id = $1::uuid
           AND t.doctor_id = $2::uuid
           AND t.status IN (
             'confirmed'::teleconsultation_status,
             'completed'::teleconsultation_status
           )
           ${TENANT_SCOPE("t", 3)}
         RETURNING t.id`,
        [id, user.id, ac.tenantId],
      );
      touched = up.rows.length > 0;
    } else {
      ctx.response.status = 403;
      ctx.response.body = { error: "Not allowed" };
      return;
    }
    if (!touched) {
      ctx.response.status = 404;
      ctx.response.body = {
        error: "Consultation not found or not in a state that accepts a session end",
      };
      return;
    }
    const row = await fetchTeleconsultationDetailRow(id);
    if (!row) {
      ctx.response.status = 404;
      ctx.response.body = { error: "Consultation not found" };
      return;
    }
    const forPatient = role === "patient";
    ctx.response.body = {
      consultation: mapTeleconsultationRows([row], forPatient ? { forPatient: true } : undefined)[0],
    };
  } catch (e) {
    console.error("[clinical] video-session/end error:", e);
    ctx.response.status = 500;
    ctx.response.body = { error: "Failed to record session end" };
  }
});

const CHAT_AUDIO_PREFIX = "[[audio]]";
const CHAT_AUDIO_MAX_BYTES = 10 * 1024 * 1024;

function parseChatAudioBody(
  body: string,
): {
  key: string;
  contentType: string;
  durationMs: number;
  waveform: number[] | null;
} | null {
  if (!body.startsWith(CHAT_AUDIO_PREFIX)) return null;
  const payload = body.slice(CHAT_AUDIO_PREFIX.length);
  const [keyRaw, contentTypeRaw, durationRaw, waveformRaw] = payload.split("|");
  const key = String(keyRaw ?? "").trim();
  const contentType = String(contentTypeRaw ?? "").trim() || "audio/webm";
  const durationNum = Number(durationRaw ?? 0);
  const durationMs =
    Number.isFinite(durationNum) && durationNum > 0 ? Math.floor(durationNum) : 0;
  let waveform: number[] | null = null;
  if (typeof waveformRaw === "string" && waveformRaw.trim().length > 0) {
    const vals = waveformRaw.split(",")
      .map((part) => Number(part))
      .filter((n) => Number.isFinite(n))
      .map((n) => Math.max(0, Math.min(1, n)));
    waveform = vals.length > 0 ? vals : null;
  }
  if (!key) return null;
  return { key, contentType, durationMs, waveform };
}

function buildChatAudioBody(params: {
  key: string;
  contentType: string;
  durationMs: number;
  waveform?: number[] | null;
}): string {
  const duration = Number.isFinite(params.durationMs) && params.durationMs > 0
    ? Math.floor(params.durationMs)
    : 0;
  const waveform = Array.isArray(params.waveform)
    ? params.waveform
      .map((n) => (Number.isFinite(n) ? Math.max(0, Math.min(1, n)) : null))
      .filter((n): n is number => n !== null)
      .slice(0, 96)
      .map((n) => n.toFixed(3))
      .join(",")
    : "";
  return `${CHAT_AUDIO_PREFIX}${params.key}|${params.contentType}|${duration}|${waveform}`;
}

function inferAudioExt(contentType: string): string {
  const c = contentType.toLowerCase();
  if (c.includes("ogg")) return "ogg";
  if (c.includes("mpeg") || c.includes("mp3")) return "mp3";
  if (c.includes("wav")) return "wav";
  if (c.includes("mp4") || c.includes("m4a")) return "m4a";
  return "webm";
}

function buildTeleconsultationChatAudioKey(
  teleconsultationId: string,
  messageId: string,
  contentType: string,
): string {
  const ext = inferAudioExt(contentType);
  return `teleconsultation-chat-audio/${teleconsultationId}/${messageId}.${ext}`;
}

const CHAT_FILE_PREFIX = "[[tcfile]]";
const CHAT_FILE_MAX_BYTES = 12 * 1024 * 1024;

function chatFileContentTypeAllowed(contentType: string): boolean {
  const c = contentType.toLowerCase().split(";")[0]?.trim() ?? "";
  return (
    c === "application/pdf" ||
    c === "image/jpeg" ||
    c === "image/png" ||
    c === "image/gif" ||
    c === "image/webp"
  );
}

function sanitizeChatAttachmentFilename(name: string): string {
  const trimmed = String(name ?? "").trim().slice(0, 200);
  const base = trimmed.replace(/^.*[/\\]/, "") || "attachment";
  const cleaned = base.replace(/[^\w.\s()\-]/gi, "_").replace(/\s+/g, " ").trim();
  return cleaned.length > 0 ? cleaned : "attachment";
}

function inferChatFileExt(contentType: string): string {
  const c = contentType.toLowerCase();
  if (c.includes("pdf")) return "pdf";
  if (c.includes("jpeg") || c.includes("jpg")) return "jpg";
  if (c.includes("png")) return "png";
  if (c.includes("gif")) return "gif";
  if (c.includes("webp")) return "webp";
  return "bin";
}

function buildTeleconsultationChatFileKey(
  teleconsultationId: string,
  messageId: string,
  contentType: string,
): string {
  const ext = inferChatFileExt(contentType);
  return `teleconsultation-chat-files/${teleconsultationId}/${messageId}.${ext}`;
}

function parseChatFileBody(body: string): {
  key: string;
  content_type: string;
  filename: string;
  byte_length: number;
} | null {
  if (!body.startsWith(CHAT_FILE_PREFIX)) return null;
  try {
    const raw = JSON.parse(body.slice(CHAT_FILE_PREFIX.length)) as Record<string, unknown>;
    const key = String(raw?.key ?? "").trim();
    const content_type = String(raw?.content_type ?? "").trim() || "application/octet-stream";
    const filename = sanitizeChatAttachmentFilename(String(raw?.filename ?? "file"));
    const bl = Number(raw?.byte_length ?? 0);
    const byte_length = Number.isFinite(bl) && bl > 0 ? Math.floor(bl) : 0;
    if (!key) return null;
    if (!chatFileContentTypeAllowed(content_type)) return null;
    return { key, content_type, filename, byte_length };
  } catch {
    return null;
  }
}

function buildChatFileBody(meta: {
  key: string;
  content_type: string;
  filename: string;
  byte_length: number;
}): string {
  const payload = {
    key: meta.key,
    content_type: meta.content_type,
    filename: meta.filename,
    byte_length: Math.max(0, Math.floor(meta.byte_length)),
  };
  return `${CHAT_FILE_PREFIX}${JSON.stringify(payload)}`;
}

/**
 * GET /api/teleconsultations/:id/chat/messages
 * Lists Mediloop-hosted chat for this consultation (doctor + patient only; workspace-scoped for doctors).
 */
router.get("/api/teleconsultations/:id/chat/messages", async (ctx) => {
  const id = parseUuid(ctx.params.id);
  if (!id) {
    ctx.response.status = 400;
    ctx.response.body = { error: "Invalid id" };
    return;
  }
  const access = await authorizeTeleconsultationChatAccess(ctx, id);
  if (!access.ok) return;

  const limitRaw = ctx.request.url.searchParams.get("limit");
  let limit = 100;
  if (limitRaw) {
    const n = parseInt(limitRaw, 10);
    if (Number.isFinite(n) && n > 0) limit = Math.min(n, 200);
  }

  try {
    const result = await postgresService.query(
      `SELECT m.id, m.teleconsultation_id, m.sender_id, m.body, m.created_at,
              u.full_name AS sender_full_name
       FROM public.teleconsultation_chat_messages m
       INNER JOIN auth.users u ON u.id = m.sender_id
       WHERE m.teleconsultation_id = $1::uuid
       ORDER BY m.created_at ASC, m.id ASC
       LIMIT $2`,
      [id, limit],
    );
    const rows = result.rows as Record<string, unknown>[];
    const messages = await Promise.all(rows.map(async (r) => {
      const senderId = String(r.sender_id);
      const senderRole = senderId === access.patientId
        ? "patient"
        : senderId === access.doctorId
        ? "doctor"
        : "unknown";
      const rawBody = String(r.body ?? "");
      const audio = parseChatAudioBody(rawBody);
      const fileMeta = !audio ? parseChatFileBody(rawBody) : null;
      const audioUrl = audio ? await r2PresignedGetUrl(audio.key).catch(() => null) : null;
      const attachmentUrl = fileMeta
        ? await r2PresignedGetUrl(fileMeta.key).catch(() => null)
        : null;
      const messageKind = audio ? "audio" : fileMeta ? "attachment" : "text";
      return {
        id: String(r.id),
        teleconsultation_id: String(r.teleconsultation_id),
        sender_id: senderId,
        sender_role: senderRole,
        sender_display_name: String(r.sender_full_name ?? "").trim() ||
          (senderRole === "patient" ? "Patient" : "Doctor"),
        body: audio || fileMeta ? "" : rawBody,
        message_kind: messageKind,
        audio_url: audioUrl,
        audio_duration_ms: audio?.durationMs ?? null,
        audio_content_type: audio?.contentType ?? null,
        audio_waveform: audio?.waveform ?? null,
        attachment_url: attachmentUrl,
        attachment_filename: fileMeta?.filename ?? null,
        attachment_content_type: fileMeta?.content_type ?? null,
        attachment_byte_length: fileMeta?.byte_length ?? null,
        created_at: new Date(r.created_at as string).toISOString(),
      };
    }));
    ctx.response.body = { messages };
  } catch (e) {
    console.error("[clinical] teleconsultation chat list error:", e);
    ctx.response.status = 500;
    ctx.response.body = { error: "Failed to load messages" };
  }
});

/**
 * POST /api/teleconsultations/:id/chat/messages
 * Body: { "body": "text" } — sender must be the authenticated doctor or patient on the row.
 */
router.post("/api/teleconsultations/:id/chat/messages", async (ctx) => {
  const id = parseUuid(ctx.params.id);
  if (!id) {
    ctx.response.status = 400;
    ctx.response.body = { error: "Invalid id" };
    return;
  }
  const user = ctx.state.user as JwtUser | undefined;
  if (!user?.id) {
    ctx.response.status = 401;
    ctx.response.body = { error: "Unauthorized" };
    return;
  }
  const access = await authorizeTeleconsultationChatAccess(ctx, id);
  if (!access.ok) return;

  const raw = await readJson(ctx);
  if (raw === null) return;
  const bodyRaw = typeof raw.body === "string" ? raw.body : "";
  const body = bodyRaw.trim();
  if (!body.length) {
    ctx.response.status = 400;
    ctx.response.body = { error: "body is required" };
    return;
  }
  if (body.length > 8000) {
    ctx.response.status = 400;
    ctx.response.body = { error: "body exceeds maximum length (8000 characters)" };
    return;
  }

  const senderOk =
    user.id === access.patientId ||
    user.id === access.doctorId;
  if (!senderOk) {
    ctx.response.status = 403;
    ctx.response.body = { error: "Sender is not a participant on this consultation" };
    return;
  }

  try {
    const ins = await postgresService.query(
      `INSERT INTO public.teleconsultation_chat_messages
        (teleconsultation_id, sender_id, body)
       VALUES ($1::uuid, $2::uuid, $3)
       RETURNING id, teleconsultation_id, sender_id, body, created_at`,
      [id, user.id, body],
    );
    if (!ins.rows.length) {
      ctx.response.status = 500;
      ctx.response.body = { error: "Failed to save message" };
      return;
    }
    const r = ins.rows[0] as Record<string, unknown>;
    const nameRes = await postgresService.query(
      `SELECT full_name FROM auth.users WHERE id = $1::uuid LIMIT 1`,
      [user.id],
    );
    const displayName = String(
      (nameRes.rows[0] as { full_name?: string } | undefined)?.full_name ?? "",
    ).trim() || (access.viewerIsDoctor ? "Doctor" : "Patient");
    const senderRole = user.id === access.patientId ? "patient" : "doctor";
    ctx.response.status = 201;
    ctx.response.body = {
      message: {
        id: String(r.id),
        teleconsultation_id: String(r.teleconsultation_id),
        sender_id: String(r.sender_id),
        sender_role: senderRole,
        sender_display_name: displayName,
        body: String(r.body ?? ""),
        message_kind: "text",
        created_at: new Date(r.created_at as string).toISOString(),
      },
    };
  } catch (e) {
    console.error("[clinical] teleconsultation chat post error:", e);
    ctx.response.status = 500;
    ctx.response.body = { error: "Failed to send message" };
  }
});

/**
 * POST /api/teleconsultations/:id/chat/audio/presign
 * Body: { content_type?: string } => presigned PUT for browser audio upload.
 */
router.post("/api/teleconsultations/:id/chat/audio/presign", async (ctx) => {
  const id = parseUuid(ctx.params.id);
  if (!id) {
    ctx.response.status = 400;
    ctx.response.body = { error: "Invalid id" };
    return;
  }
  const user = ctx.state.user as JwtUser | undefined;
  if (!user?.id) {
    ctx.response.status = 401;
    ctx.response.body = { error: "Unauthorized" };
    return;
  }
  const access = await authorizeTeleconsultationChatAccess(ctx, id);
  if (!access.ok) return;
  if (!r2IsConfigured()) {
    ctx.response.status = 503;
    ctx.response.body = { error: "Audio upload storage is not configured" };
    return;
  }

  const raw = await readJson(ctx);
  if (raw === null) return;
  const contentType = typeof raw.content_type === "string" && raw.content_type.trim()
    ? raw.content_type.trim()
    : "audio/webm";
  const messageId = crypto.randomUUID();
  const key = buildTeleconsultationChatAudioKey(id, messageId, contentType);

  try {
    const putUrl = await r2PresignedPutUrl(key, contentType, 600);
    ctx.response.status = 200;
    ctx.response.body = {
      message_id: messageId,
      key,
      put_url: putUrl,
      content_type: contentType,
      max_bytes: CHAT_AUDIO_MAX_BYTES,
    };
  } catch (e) {
    console.error("[clinical] chat audio presign error:", e);
    ctx.response.status = 500;
    ctx.response.body = { error: "Failed to create audio upload URL" };
  }
});

/**
 * POST /api/teleconsultations/:id/chat/audio/complete
 * Body: { key, content_type, duration_ms? } => inserts chat row that references uploaded audio.
 */
router.post("/api/teleconsultations/:id/chat/audio/complete", async (ctx) => {
  const id = parseUuid(ctx.params.id);
  if (!id) {
    ctx.response.status = 400;
    ctx.response.body = { error: "Invalid id" };
    return;
  }
  const user = ctx.state.user as JwtUser | undefined;
  if (!user?.id) {
    ctx.response.status = 401;
    ctx.response.body = { error: "Unauthorized" };
    return;
  }
  const access = await authorizeTeleconsultationChatAccess(ctx, id);
  if (!access.ok) return;
  if (!r2IsConfigured()) {
    ctx.response.status = 503;
    ctx.response.body = { error: "Audio upload storage is not configured" };
    return;
  }

  const raw = await readJson(ctx);
  if (raw === null) return;
  const key = typeof raw.key === "string" ? raw.key.trim() : "";
  const contentType = typeof raw.content_type === "string" && raw.content_type.trim()
    ? raw.content_type.trim()
    : "audio/webm";
  const durationMsRaw = Number(raw.duration_ms ?? 0);
  const durationMs = Number.isFinite(durationMsRaw) && durationMsRaw > 0
    ? Math.floor(durationMsRaw)
    : 0;
  const waveform = Array.isArray(raw.waveform)
    ? raw.waveform
      .map((x) => Number(x))
      .filter((x) => Number.isFinite(x))
      .map((x) => Math.max(0, Math.min(1, x)))
      .slice(0, 96)
    : null;
  if (!key) {
    ctx.response.status = 400;
    ctx.response.body = { error: "key is required" };
    return;
  }
  if (!key.startsWith(`teleconsultation-chat-audio/${id}/`)) {
    ctx.response.status = 400;
    ctx.response.body = { error: "Invalid audio key for this consultation" };
    return;
  }

  try {
    const body = buildChatAudioBody({ key, contentType, durationMs, waveform });
    const ins = await postgresService.query(
      `INSERT INTO public.teleconsultation_chat_messages
        (teleconsultation_id, sender_id, body)
       VALUES ($1::uuid, $2::uuid, $3)
       RETURNING id, teleconsultation_id, sender_id, body, created_at`,
      [id, user.id, body],
    );
    if (!ins.rows.length) {
      ctx.response.status = 500;
      ctx.response.body = { error: "Failed to save audio message" };
      return;
    }
    const r = ins.rows[0] as Record<string, unknown>;
    const nameRes = await postgresService.query(
      `SELECT full_name FROM auth.users WHERE id = $1::uuid LIMIT 1`,
      [user.id],
    );
    const displayName = String(
      (nameRes.rows[0] as { full_name?: string } | undefined)?.full_name ?? "",
    ).trim() || (access.viewerIsDoctor ? "Doctor" : "Patient");
    const senderRole = user.id === access.patientId ? "patient" : "doctor";
    const audioUrl = await r2PresignedGetUrl(key).catch(() => null);

    ctx.response.status = 201;
    ctx.response.body = {
      message: {
        id: String(r.id),
        teleconsultation_id: String(r.teleconsultation_id),
        sender_id: String(r.sender_id),
        sender_role: senderRole,
        sender_display_name: displayName,
        body: "",
        message_kind: "audio",
        audio_url: audioUrl,
        audio_duration_ms: durationMs || null,
        audio_content_type: contentType,
        audio_waveform: waveform,
        created_at: new Date(r.created_at as string).toISOString(),
      },
    };
  } catch (e) {
    console.error("[clinical] teleconsultation chat audio complete error:", e);
    ctx.response.status = 500;
    ctx.response.body = { error: "Failed to send audio message" };
  }
});

/**
 * POST /api/teleconsultations/:id/chat/file/presign
 * Body: { content_type, filename, byte_length? } — presigned PUT for image/PDF uploads.
 */
router.post("/api/teleconsultations/:id/chat/file/presign", async (ctx) => {
  const id = parseUuid(ctx.params.id);
  if (!id) {
    ctx.response.status = 400;
    ctx.response.body = { error: "Invalid id" };
    return;
  }
  const user = ctx.state.user as JwtUser | undefined;
  if (!user?.id) {
    ctx.response.status = 401;
    ctx.response.body = { error: "Unauthorized" };
    return;
  }
  const access = await authorizeTeleconsultationChatAccess(ctx, id);
  if (!access.ok) return;
  if (!r2IsConfigured()) {
    ctx.response.status = 503;
    ctx.response.body = { error: "File upload storage is not configured" };
    return;
  }

  const raw = await readJson(ctx);
  if (raw === null) return;
  const contentType = typeof raw.content_type === "string" && raw.content_type.trim()
    ? raw.content_type.trim()
    : "";
  const filename = sanitizeChatAttachmentFilename(
    typeof raw.filename === "string" ? raw.filename : "",
  );
  const byteLenRaw = Number(raw.byte_length ?? 0);
  const byteLength = Number.isFinite(byteLenRaw) && byteLenRaw > 0 ? Math.floor(byteLenRaw) : 0;
  if (!contentType || !chatFileContentTypeAllowed(contentType)) {
    ctx.response.status = 400;
    ctx.response.body = {
      error: "Unsupported file type (use PDF, JPEG, PNG, GIF, or WebP)",
    };
    return;
  }
  if (!filename.length) {
    ctx.response.status = 400;
    ctx.response.body = { error: "filename is required" };
    return;
  }
  if (byteLength <= 0) {
    ctx.response.status = 400;
    ctx.response.body = { error: "byte_length is required" };
    return;
  }
  if (byteLength > CHAT_FILE_MAX_BYTES) {
    ctx.response.status = 400;
    ctx.response.body = { error: `File exceeds maximum size (${CHAT_FILE_MAX_BYTES} bytes)` };
    return;
  }

  const messageId = crypto.randomUUID();
  const key = buildTeleconsultationChatFileKey(id, messageId, contentType);

  try {
    const putUrl = await r2PresignedPutUrl(key, contentType, 600);
    ctx.response.status = 200;
    ctx.response.body = {
      message_id: messageId,
      key,
      put_url: putUrl,
      content_type: contentType,
      max_bytes: CHAT_FILE_MAX_BYTES,
      filename,
    };
  } catch (e) {
    console.error("[clinical] chat file presign error:", e);
    ctx.response.status = 500;
    ctx.response.body = { error: "Failed to create file upload URL" };
  }
});

/**
 * POST /api/teleconsultations/:id/chat/file/complete
 * Body: { key, content_type, filename, byte_length } — inserts chat row referencing uploaded file.
 */
router.post("/api/teleconsultations/:id/chat/file/complete", async (ctx) => {
  const id = parseUuid(ctx.params.id);
  if (!id) {
    ctx.response.status = 400;
    ctx.response.body = { error: "Invalid id" };
    return;
  }
  const user = ctx.state.user as JwtUser | undefined;
  if (!user?.id) {
    ctx.response.status = 401;
    ctx.response.body = { error: "Unauthorized" };
    return;
  }
  const access = await authorizeTeleconsultationChatAccess(ctx, id);
  if (!access.ok) return;
  if (!r2IsConfigured()) {
    ctx.response.status = 503;
    ctx.response.body = { error: "File upload storage is not configured" };
    return;
  }

  const raw = await readJson(ctx);
  if (raw === null) return;
  const key = typeof raw.key === "string" ? raw.key.trim() : "";
  const contentType = typeof raw.content_type === "string" && raw.content_type.trim()
    ? raw.content_type.trim()
    : "";
  const filename = sanitizeChatAttachmentFilename(
    typeof raw.filename === "string" ? raw.filename : "",
  );
  const blRaw = Number(raw.byte_length ?? 0);
  const byteLength = Number.isFinite(blRaw) && blRaw > 0 ? Math.floor(blRaw) : 0;
  if (!key) {
    ctx.response.status = 400;
    ctx.response.body = { error: "key is required" };
    return;
  }
  if (!key.startsWith(`teleconsultation-chat-files/${id}/`)) {
    ctx.response.status = 400;
    ctx.response.body = { error: "Invalid file key for this consultation" };
    return;
  }
  if (!contentType || !chatFileContentTypeAllowed(contentType)) {
    ctx.response.status = 400;
    ctx.response.body = { error: "Unsupported file type" };
    return;
  }
  if (!filename.length) {
    ctx.response.status = 400;
    ctx.response.body = { error: "filename is required" };
    return;
  }
  if (byteLength <= 0) {
    ctx.response.status = 400;
    ctx.response.body = { error: "byte_length is required" };
    return;
  }
  if (byteLength > CHAT_FILE_MAX_BYTES) {
    ctx.response.status = 400;
    ctx.response.body = { error: "File exceeds maximum size" };
    return;
  }

  try {
    const stored = buildChatFileBody({
      key,
      content_type: contentType,
      filename,
      byte_length: byteLength,
    });
    if (stored.length > 8000) {
      ctx.response.status = 400;
      ctx.response.body = { error: "Attachment metadata too large" };
      return;
    }
    const ins = await postgresService.query(
      `INSERT INTO public.teleconsultation_chat_messages
        (teleconsultation_id, sender_id, body)
       VALUES ($1::uuid, $2::uuid, $3)
       RETURNING id, teleconsultation_id, sender_id, body, created_at`,
      [id, user.id, stored],
    );
    if (!ins.rows.length) {
      ctx.response.status = 500;
      ctx.response.body = { error: "Failed to save attachment message" };
      return;
    }
    const r = ins.rows[0] as Record<string, unknown>;
    const nameRes = await postgresService.query(
      `SELECT full_name FROM auth.users WHERE id = $1::uuid LIMIT 1`,
      [user.id],
    );
    const displayName = String(
      (nameRes.rows[0] as { full_name?: string } | undefined)?.full_name ?? "",
    ).trim() || (access.viewerIsDoctor ? "Doctor" : "Patient");
    const senderRole = user.id === access.patientId ? "patient" : "doctor";
    const attachmentUrl = await r2PresignedGetUrl(key).catch(() => null);

    ctx.response.status = 201;
    ctx.response.body = {
      message: {
        id: String(r.id),
        teleconsultation_id: String(r.teleconsultation_id),
        sender_id: String(r.sender_id),
        sender_role: senderRole,
        sender_display_name: displayName,
        body: "",
        message_kind: "attachment",
        attachment_url: attachmentUrl,
        attachment_filename: filename,
        attachment_content_type: contentType,
        attachment_byte_length: byteLength,
        created_at: new Date(r.created_at as string).toISOString(),
      },
    };
  } catch (e) {
    console.error("[clinical] teleconsultation chat file complete error:", e);
    ctx.response.status = 500;
    ctx.response.body = { error: "Failed to send attachment" };
  }
});

/**
 * POST /api/teleconsultations/:id/jitsi/access-token
 * Issues a short-lived Jitsi JWT; persists opaque room_id when missing.
 */
router.post("/api/teleconsultations/:id/jitsi/access-token", async (ctx) => {
  const user = ctx.state.user as JwtUser | undefined;
  if (!user?.id) {
    ctx.response.status = 401;
    ctx.response.body = { error: "Unauthorized" };
    return;
  }
  const id = parseUuid(ctx.params.id);
  if (!id) {
    ctx.response.status = 400;
    ctx.response.body = { error: "Invalid id" };
    return;
  }
  const role = roleLower(ctx);
  if (role !== "doctor" && role !== "patient") {
    ctx.response.status = 403;
    ctx.response.body = { error: "Only doctors and patients can join teleconsultations" };
    return;
  }

  try {
    const displayName = await fetchUserFullName(user.id);
    const result = await issueTeleconsultationJitsiAccess({
      teleconsultationId: id,
      actorUserId: user.id,
      actorRole: role as "doctor" | "patient",
      actorTenantId: getActiveContext(ctx)?.tenantId,
      displayName,
      actorEmail: typeof user.email === "string" ? user.email : null,
    });
    ctx.response.body = result;
  } catch (e) {
    const mapped = mapJitsiAccessErrorToHttp(e);
    ctx.response.status = mapped.status;
    ctx.response.body = { error: mapped.body };
  }
});

/** POST /api/teleconsultations — doctor creates booking; pharmacist may book for a workspace doctor (`doctor_id`). */
router.post("/api/teleconsultations", async (ctx) => {
  const user = ctx.state.user as JwtUser | undefined;
  if (!user?.id) {
    ctx.response.status = 401;
    ctx.response.body = { error: "Unauthorized" };
    return;
  }
  const role = roleLower(ctx);
  if (!isDoctorProfessionalRole(role) && !isPharmacyProfessionalRole(role)) {
    ctx.response.status = 403;
    ctx.response.body = {
      error:
        "Only doctors or pharmacy professionals can create teleconsultations",
    };
    return;
  }
  const ac = requireActiveContext(ctx);
  if (!ac) return;

  const raw = await readJson(ctx);
  if (raw === null) return;

  const patientId = parseUuid(raw.patient_id);
  const startRaw = typeof raw.start_time === "string" ? raw.start_time : "";
  const endRaw = typeof raw.end_time === "string" ? raw.end_time : "";
  const reason = typeof raw.reason === "string" ? raw.reason.trim() : null;
  const roomId = typeof raw.room_id === "string" ? raw.room_id.trim() : null;
  const statusRaw = typeof raw.status === "string"
    ? raw.status.trim().toLowerCase()
    : "pending";
  const allowed = new Set(["pending", "confirmed", "cancelled", "completed"]);
  const status = allowed.has(statusRaw) ? statusRaw : "pending";

  let actingDoctorId = user.id;
  if (isPharmacyProfessionalRole(role)) {
    const bodyDoctorId = parseUuid(raw.doctor_id);
    if (!bodyDoctorId) {
      ctx.response.status = 400;
      ctx.response.body = {
        error:
          "doctor_id is required when creating a teleconsultation as pharmacy staff",
      };
      return;
    }
    const ok = await doctorHasMembershipInTenant(bodyDoctorId, ac.tenantId);
    if (!ok) {
      ctx.response.status = 403;
      ctx.response.body = {
        error: "Doctor is not a member of this workspace",
      };
      return;
    }
    actingDoctorId = bodyDoctorId;
  }

  if (!patientId || !startRaw || !endRaw) {
    ctx.response.status = 400;
    ctx.response.body = {
      error: "patient_id, start_time, and end_time (ISO 8601) are required",
    };
    return;
  }

  const start = new Date(startRaw);
  const end = new Date(endRaw);
  if (Number.isNaN(start.getTime()) || Number.isNaN(end.getTime())) {
    ctx.response.status = 400;
    ctx.response.body = { error: "Invalid start_time or end_time" };
    return;
  }
  if (end <= start) {
    ctx.response.status = 400;
    ctx.response.body = { error: "end_time must be after start_time" };
    return;
  }

  const leadErr = assertConsultationBookingLeadTime(start);
  if (leadErr) {
    ctx.response.status = 400;
    ctx.response.body = { error: leadErr };
    return;
  }

  if (patientId === actingDoctorId) {
    ctx.response.status = 400;
    ctx.response.body = { error: "patient_id cannot be the doctor" };
    return;
  }

  if (!(await userExists(patientId))) {
    ctx.response.status = 400;
    ctx.response.body = { error: "Unknown patient_id" };
    return;
  }

  // Slice 9c — refuse the booking if the doctor already has an
  // active teleconsultation overlapping this window in any workplace.
  if (status !== "cancelled") {
    const bookingConflict = await assertNoBookingConflict({
      doctorId: actingDoctorId,
      proposedStart: start.toISOString(),
      proposedEnd: end.toISOString(),
    });
    if (bookingConflict) {
      ctx.response.status = 409;
      ctx.response.body = {
        error:
          "The doctor already has an appointment that overlaps this time slot",
        conflict: bookingConflict,
      };
      return;
    }
  }

  try {
    const result = await postgresService.query(
      `INSERT INTO public.teleconsultations
        (patient_id, doctor_id, start_time, end_time, status, reason, room_id,
         professional_tenant_id, created_by_membership_id)
       VALUES ($1::uuid, $2::uuid, $3::timestamptz, $4::timestamptz, $5::teleconsultation_status, $6, $7, $8::uuid, $9::uuid)
       RETURNING *`,
      [
        patientId,
        actingDoctorId,
        start.toISOString(),
        end.toISOString(),
        status,
        reason,
        roomId,
        ac.tenantId,
        ac.membershipId,
      ],
    );
    const created = mapTeleconsultationRows(result.rows)[0] as Record<
      string,
      unknown
    >;
    const newTcId = String((result.rows[0] as Record<string, unknown>).id ?? "");
    if (status !== "cancelled" && newTcId) {
      const docName = await fetchUserDisplayName(actingDoctorId);
      void notifyPatientConsultationBookedByDoctor({
        patientId: String(patientId),
        doctorId: actingDoctorId,
        doctorName: docName,
        teleconsultationId: newTcId,
        reason: created.reason as string | null | undefined,
      });
    }
    ctx.response.status = 201;
    ctx.response.body = { consultation: created };
  } catch (e) {
    console.error("[clinical] teleconsultation create error:", e);
    ctx.response.status = 500;
    ctx.response.body = { error: "Failed to create teleconsultation" };
  }
});

/** PATCH /api/teleconsultations/:id — doctor (full) or patient (cancel only) in-scope row. */
router.patch("/api/teleconsultations/:id", async (ctx) => {
  const user = ctx.state.user as JwtUser | undefined;
  if (!user?.id) {
    ctx.response.status = 401;
    ctx.response.body = { error: "Unauthorized" };
    return;
  }

  const id = parseUuid(ctx.params.id);
  if (!id) {
    ctx.response.status = 400;
    ctx.response.body = { error: "Invalid id" };
    return;
  }

  const raw = await readJson(ctx);
  if (raw === null) return;

  const role = roleLower(ctx);

  try {
    if (role === "doctor") {
      const ac = requireActiveContext(ctx);
      if (!ac) return;

      const statusRaw = typeof raw.status === "string"
        ? raw.status.trim().toLowerCase()
        : undefined;
      const reason = typeof raw.reason === "string" ? raw.reason.trim() : undefined;
      const roomId = typeof raw.room_id === "string"
        ? raw.room_id.trim()
        : undefined;
      const startRaw = typeof raw.start_time === "string"
        ? raw.start_time
        : undefined;
      const endRaw = typeof raw.end_time === "string" ? raw.end_time : undefined;

      const allowed = new Set(["pending", "confirmed", "cancelled", "completed"]);
      const status = statusRaw && allowed.has(statusRaw) ? statusRaw : undefined;

      if (
        status === undefined && reason === undefined && roomId === undefined &&
        startRaw === undefined && endRaw === undefined
      ) {
        ctx.response.status = 400;
        ctx.response.body = { error: "No fields to update" };
        return;
      }

      const sets: string[] = ["updated_at = NOW()"];
      const params: unknown[] = [];
      let i = 1;

      if (status !== undefined) {
        sets.push(`status = $${i++}::teleconsultation_status`);
        params.push(status);
      }
      if (reason !== undefined) {
        sets.push(`reason = $${i++}`);
        params.push(reason);
      }
      if (roomId !== undefined) {
        sets.push(`room_id = $${i++}`);
        params.push(roomId);
      }
      if (startRaw !== undefined) {
        const d = new Date(startRaw);
        if (Number.isNaN(d.getTime())) {
          ctx.response.status = 400;
          ctx.response.body = { error: "Invalid start_time" };
          return;
        }
        sets.push(`start_time = $${i++}::timestamptz`);
        params.push(d.toISOString());
      }
      if (endRaw !== undefined) {
        const d = new Date(endRaw);
        if (Number.isNaN(d.getTime())) {
          ctx.response.status = 400;
          ctx.response.body = { error: "Invalid end_time" };
          return;
        }
        sets.push(`end_time = $${i++}::timestamptz`);
        params.push(d.toISOString());
      }

      const baseLen = params.length;
      const idP = baseLen + 1;
      const docP = baseLen + 2;
      const tenP = baseLen + 3;
      params.push(id, user.id, ac.tenantId);

      const metaTc = await postgresService.query(
        `SELECT t.id, t.professional_tenant_id, t.attribution_status::text AS attribution_status,
                t.status::text AS status, t.patient_id::text AS patient_id, t.reason
         FROM public.teleconsultations AS t
         WHERE t.id = $1::uuid AND t.doctor_id = $2::uuid`,
        [id, user.id],
      );
      const trow = metaTc.rows[0] as
        | {
          professional_tenant_id?: unknown;
          attribution_status?: string;
          status?: string;
          patient_id?: string;
          reason?: string | null;
        }
        | undefined;
      if (!trow) {
        ctx.response.status = 404;
        ctx.response.body = { error: "Consultation not found or not in this workspace" };
        return;
      }
      if (!isAttributedWorkspaceRow(trow)) {
        ctx.response.status = 409;
        ctx.response.body = LEGACY_ROW_BODY;
        return;
      }
      if (String(trow.professional_tenant_id) !== ac.tenantId) {
        ctx.response.status = 404;
        ctx.response.body = { error: "Consultation not found or not in this workspace" };
        return;
      }

      const prevStatus = String(trow.status ?? "").toLowerCase();
      const notifyPatientId = trow.patient_id ?? null;

      const sql =
        `UPDATE public.teleconsultations AS t SET ${sets.join(", ")}
         WHERE t.id = $${idP}::uuid AND t.doctor_id = $${docP}::uuid
         ${TENANT_SCOPE("t", tenP)}
         RETURNING *`;

      const result = await postgresService.query(sql, params);
      if (!result.rows.length) {
        ctx.response.status = 404;
        ctx.response.body = { error: "Consultation not found or not in this workspace" };
        return;
      }
      const updated = mapTeleconsultationRows(result.rows)[0] as Record<
        string,
        unknown
      >;
      if (
        status === "confirmed" &&
        prevStatus === "pending" &&
        notifyPatientId
      ) {
        const docName = await fetchUserDisplayName(user.id);
        void notifyPatientConsultationBookedByDoctor({
          patientId: notifyPatientId,
          doctorId: user.id,
          doctorName: docName,
          teleconsultationId: id,
          reason: (updated.reason as string | null | undefined) ?? trow.reason,
        });
      }
      ctx.response.body = { consultation: updated };
      return;
    }

    if (role === "patient") {
      const statusRaw = typeof raw.status === "string"
        ? raw.status.trim().toLowerCase()
        : "";
      if (statusRaw !== "cancelled" && statusRaw !== "completed") {
        ctx.response.status = 400;
        ctx.response.body = {
          error: "Patients may only set status to cancelled or completed",
        };
        return;
      }
      const result = await postgresService.query(
        `UPDATE public.teleconsultations
         SET status = $3::teleconsultation_status, updated_at = NOW()
         WHERE id = $1::uuid AND patient_id = $2::uuid
         RETURNING *`,
        [id, user.id, statusRaw],
      );
      if (!result.rows.length) {
        ctx.response.status = 404;
        ctx.response.body = { error: "Consultation not found" };
        return;
      }
      const patched = await postgresService.query(
        `SELECT t.*,
          dp.id AS patient_user_id, dp.full_name AS patient_full_name, dp.email AS patient_email,
          dd.id AS doctor_user_id, dd.full_name AS doctor_full_name, dd.email AS doctor_email,
          prof_t.name AS issued_by_workspace_name,
          prof_t.visit_address_line AS practice_visit_address_line,
          prof_t.visit_lat AS practice_visit_lat,
          prof_t.visit_lng AS practice_visit_lng
         FROM public.teleconsultations t
         INNER JOIN auth.users dp ON dp.id = t.patient_id
         INNER JOIN auth.users dd ON dd.id = t.doctor_id
         LEFT JOIN public.tenants prof_t ON prof_t.id = t.professional_tenant_id
         WHERE t.id = $1::uuid`,
        [id],
      );
      ctx.response.body = {
        consultation: mapTeleconsultationRows(patched.rows, { forPatient: true })[0],
      };
      return;
    }

    ctx.response.status = 403;
    ctx.response.body = { error: "Not allowed to update teleconsultations" };
  } catch (e) {
    console.error("[clinical] teleconsultation patch error:", e);
    ctx.response.status = 500;
    ctx.response.body = { error: "Failed to update teleconsultation" };
  }
});

function teleconsultationRescheduleHttpStatus(
  err: TeleconsultationRescheduleError,
): number {
  switch (err.code) {
    case "NOT_AUTHORIZED":
      return 403;
    case "APPOINTMENT_NOT_FOUND":
    case "NOT_FOUND":
      return 404;
    case "legacy_row_not_mutable":
    case "DOCTOR_DOUBLE_BOOKED":
    case "RESCHEDULE_REQUEST_PENDING":
    case "INVALID_STATE":
      return 409;
    default:
      return 400;
  }
}

/**
 * POST /api/teleconsultations/:id/reschedule-requests
 * Patient or doctor proposes new start/end (same duration); counterparty must approve.
 */
router.post("/api/teleconsultations/:id/reschedule-requests", async (ctx) => {
  const user = ctx.state.user as JwtUser | undefined;
  if (!user?.id) {
    ctx.response.status = 401;
    ctx.response.body = { error: "Unauthorized" };
    return;
  }
  const id = parseUuid(ctx.params.id);
  if (!id) {
    ctx.response.status = 400;
    ctx.response.body = { error: "Invalid id" };
    return;
  }
  const raw = await readJson(ctx);
  if (raw === null) return;
  const startRaw = typeof raw.requested_start_time === "string"
    ? raw.requested_start_time
    : "";
  const endRaw = typeof raw.requested_end_time === "string"
    ? raw.requested_end_time
    : "";
  const reason = typeof raw.reason === "string" ? raw.reason : undefined;
  if (!startRaw || !endRaw) {
    ctx.response.status = 400;
    ctx.response.body = {
      error: "requested_start_time and requested_end_time are required",
    };
    return;
  }
  const requestedStart = new Date(startRaw);
  const requestedEnd = new Date(endRaw);
  if (Number.isNaN(requestedStart.getTime()) || Number.isNaN(requestedEnd.getTime())) {
    ctx.response.status = 400;
    ctx.response.body = { error: "Invalid datetime" };
    return;
  }

  const role = roleLower(ctx);
  const requesterRole = role === "doctor"
    ? "doctor"
    : role === "patient"
    ? "patient"
    : null;
  if (!requesterRole) {
    ctx.response.status = 403;
    ctx.response.body = { error: "Only patients or doctors may request a reschedule" };
    return;
  }

  if (requesterRole === "doctor") {
    const ac = requireActiveContext(ctx);
    if (!ac) return;
    const tcRow = await postgresService.query(
      `SELECT professional_tenant_id::text AS professional_tenant_id
       FROM public.teleconsultations WHERE id = $1::uuid LIMIT 1`,
      [id],
    );
    const tid = (tcRow.rows[0] as { professional_tenant_id?: string } | undefined)
      ?.professional_tenant_id;
    if (tid !== ac.tenantId) {
      ctx.response.status = 403;
      ctx.response.body = { error: "Consultation not in active workspace" };
      return;
    }
  }

  try {
    const { id: requestId } = await createRescheduleRequest({
      teleconsultationId: id,
      requesterUserId: user.id,
      requesterRole,
      requestedStart,
      requestedEnd,
      reason,
    });

    const detail = await fetchTeleconsultationDetailRow(id);
    const patientId = detail
      ? String((detail as { patient_user_id?: unknown }).patient_user_id ?? "")
      : "";
    const doctorId = detail
      ? String((detail as { doctor_user_id?: unknown }).doctor_user_id ?? "")
      : "";
    const patientName = detail
      ? String(
        (detail as { patient_full_name?: unknown }).patient_full_name ?? "Patient",
      )
      : "Patient";
    const doctorName = detail
      ? String(
        (detail as { doctor_full_name?: unknown }).doctor_full_name ?? "Doctor",
      )
      : "Doctor";

    if (requesterRole === "patient" && doctorId) {
      void notifyConsultationReschedulePending({
        recipientUserId: doctorId,
        recipientRole: "doctor",
        teleconsultationId: id,
        rescheduleRequestId: requestId,
        requestedBy: "patient",
        requestedStartIso: requestedStart.toISOString(),
        requestedEndIso: requestedEnd.toISOString(),
        counterpartDisplayName: patientName,
      });
    } else if (requesterRole === "doctor" && patientId) {
      void notifyConsultationReschedulePending({
        recipientUserId: patientId,
        recipientRole: "patient",
        teleconsultationId: id,
        rescheduleRequestId: requestId,
        requestedBy: "doctor",
        requestedStartIso: requestedStart.toISOString(),
        requestedEndIso: requestedEnd.toISOString(),
        counterpartDisplayName: doctorName,
      });
    }

    ctx.response.status = 201;
    ctx.response.body = {
      reschedule_request: {
        id: requestId,
        teleconsultation_id: id,
        status: "pending",
      },
    };
  } catch (e) {
    if (e instanceof TeleconsultationRescheduleError) {
      ctx.response.status = teleconsultationRescheduleHttpStatus(e);
      ctx.response.body = { error: e.code, message: e.message };
      return;
    }
    console.error("[clinical] reschedule-request error:", e);
    ctx.response.status = 500;
    ctx.response.body = { error: "Failed to create reschedule request" };
  }
});

router.post(
  "/api/teleconsultations/:id/reschedule-requests/:requestId/approve",
  async (ctx) => {
    const user = ctx.state.user as JwtUser | undefined;
    if (!user?.id) {
      ctx.response.status = 401;
      ctx.response.body = { error: "Unauthorized" };
      return;
    }
    const tcId = parseUuid(ctx.params.id);
    const requestId = parseUuid(ctx.params.requestId);
    if (!tcId || !requestId) {
      ctx.response.status = 400;
      ctx.response.body = { error: "Invalid id" };
      return;
    }
    const raw = await readJson(ctx);
    if (raw === null) return;
    const decisionReason = typeof raw.decision_reason === "string"
      ? raw.decision_reason
      : undefined;

    const role = roleLower(ctx);
    const approverRole = role === "doctor"
      ? "doctor"
      : role === "patient"
      ? "patient"
      : null;
    if (!approverRole) {
      ctx.response.status = 403;
      ctx.response.body = { error: "Not allowed" };
      return;
    }

    let doctorWorkspaceTenantId: string | undefined;
    if (approverRole === "doctor") {
      const ac = requireActiveContext(ctx);
      if (!ac) return;
      doctorWorkspaceTenantId = ac.tenantId;
      const tcRow = await postgresService.query(
        `SELECT professional_tenant_id::text AS professional_tenant_id
         FROM public.teleconsultations WHERE id = $1::uuid LIMIT 1`,
        [tcId],
      );
      const tid = (tcRow.rows[0] as { professional_tenant_id?: string } | undefined)
        ?.professional_tenant_id;
      if (tid !== ac.tenantId) {
        ctx.response.status = 403;
        ctx.response.body = { error: "Consultation not in active workspace" };
        return;
      }
    }

    try {
      await approveRescheduleRequest({
        teleconsultationId: tcId,
        requestId,
        approverUserId: user.id,
        approverRole,
        decisionReason,
      });

      const baseSelect =
        `SELECT t.*,
        dp.id AS patient_user_id, dp.full_name AS patient_full_name, dp.email AS patient_email,
        dd.id AS doctor_user_id, dd.full_name AS doctor_full_name, dd.email AS doctor_email,
        prof_t.name AS issued_by_workspace_name,
        prof_t.visit_address_line AS practice_visit_address_line,
        prof_t.visit_lat AS practice_visit_lat,
        prof_t.visit_lng AS practice_visit_lng
       FROM public.teleconsultations t
       INNER JOIN auth.users dp ON dp.id = t.patient_id
       INNER JOIN auth.users dd ON dd.id = t.doctor_id
       LEFT JOIN public.tenants prof_t ON prof_t.id = t.professional_tenant_id`;

      const patched = approverRole === "patient"
        ? await postgresService.query(
          `${baseSelect} WHERE t.id = $1::uuid AND t.patient_id = $2::uuid`,
          [tcId, user.id],
        )
        : await postgresService.query(
          `${baseSelect}
           WHERE t.id = $1::uuid AND t.doctor_id = $2::uuid
           ${TENANT_SCOPE("t", 3)}`,
          [tcId, user.id, doctorWorkspaceTenantId!],
        );

      const row = patched.rows[0] as Record<string, unknown> | undefined;
      const patientId = row ? String(row.patient_id) : "";
      const doctorId = row ? String(row.doctor_id) : "";
      const deciderName = await fetchUserDisplayName(user.id);
      const newStartIso = new Date(row?.start_time as string).toISOString();
      const newEndIso = new Date(row?.end_time as string).toISOString();
      if (approverRole === "doctor" && patientId) {
        void notifyConsultationRescheduleApproved({
          recipientUserId: patientId,
          recipientRole: "patient",
          teleconsultationId: tcId,
          newStartIso,
          newEndIso,
          deciderDisplayName: deciderName,
        });
      } else if (approverRole === "patient" && doctorId) {
        void notifyConsultationRescheduleApproved({
          recipientUserId: doctorId,
          recipientRole: "doctor",
          teleconsultationId: tcId,
          newStartIso,
          newEndIso,
          deciderDisplayName: deciderName,
        });
      }

      ctx.response.status = 200;
      ctx.response.body = {
        consultation: mapTeleconsultationRows(patched.rows, {
          forPatient: approverRole === "patient",
        })[0],
      };
    } catch (e) {
      if (e instanceof TeleconsultationRescheduleError) {
        ctx.response.status = teleconsultationRescheduleHttpStatus(e);
        ctx.response.body = { error: e.code, message: e.message };
        return;
      }
      console.error("[clinical] reschedule approve error:", e);
      ctx.response.status = 500;
      ctx.response.body = { error: "Failed to approve reschedule" };
    }
  },
);

router.post(
  "/api/teleconsultations/:id/reschedule-requests/:requestId/deny",
  async (ctx) => {
    const user = ctx.state.user as JwtUser | undefined;
    if (!user?.id) {
      ctx.response.status = 401;
      ctx.response.body = { error: "Unauthorized" };
      return;
    }
    const tcId = parseUuid(ctx.params.id);
    const requestId = parseUuid(ctx.params.requestId);
    if (!tcId || !requestId) {
      ctx.response.status = 400;
      ctx.response.body = { error: "Invalid id" };
      return;
    }
    const raw = await readJson(ctx);
    if (raw === null) return;
    const decisionReason = typeof raw.decision_reason === "string"
      ? raw.decision_reason
      : undefined;

    const role = roleLower(ctx);
    const denierRole = role === "doctor"
      ? "doctor"
      : role === "patient"
      ? "patient"
      : null;
    if (!denierRole) {
      ctx.response.status = 403;
      ctx.response.body = { error: "Not allowed" };
      return;
    }

    if (denierRole === "doctor") {
      const ac = requireActiveContext(ctx);
      if (!ac) return;
      const tcRow = await postgresService.query(
        `SELECT professional_tenant_id::text AS professional_tenant_id
         FROM public.teleconsultations WHERE id = $1::uuid LIMIT 1`,
        [tcId],
      );
      const tid = (tcRow.rows[0] as { professional_tenant_id?: string } | undefined)
        ?.professional_tenant_id;
      if (tid !== ac.tenantId) {
        ctx.response.status = 403;
        ctx.response.body = { error: "Consultation not in active workspace" };
        return;
      }
    }

    try {
      const before = await postgresService.query(
        `SELECT r.requested_by_user_id::text AS requested_by_user_id,
                r.requested_by_role::text AS requested_by_role
           FROM public.teleconsultation_reschedule_requests r
          WHERE r.id = $1::uuid AND r.teleconsultation_id = $2::uuid`,
        [requestId, tcId],
      );
      const meta = before.rows[0] as
        | { requested_by_user_id?: string; requested_by_role?: string }
        | undefined;

      await denyRescheduleRequest({
        teleconsultationId: tcId,
        requestId,
        denierUserId: user.id,
        denierRole,
        decisionReason,
      });

      const deciderName = await fetchUserDisplayName(user.id);
      const requesterId = meta?.requested_by_user_id;
      const requesterRole = meta?.requested_by_role === "doctor"
        ? "doctor"
        : "patient";
      if (requesterId) {
        void notifyConsultationRescheduleDenied({
          recipientUserId: requesterId,
          recipientRole: requesterRole,
          teleconsultationId: tcId,
          deciderDisplayName: deciderName,
          decisionReason,
        });
      }

      ctx.response.status = 200;
      ctx.response.body = { ok: true };
    } catch (e) {
      if (e instanceof TeleconsultationRescheduleError) {
        ctx.response.status = teleconsultationRescheduleHttpStatus(e);
        ctx.response.body = { error: e.code, message: e.message };
        return;
      }
      console.error("[clinical] reschedule deny error:", e);
      ctx.response.status = 500;
      ctx.response.body = { error: "Failed to deny reschedule" };
    }
  },
);

function practiceVisitFromRow(
  row: Record<string, unknown>,
): Record<string, unknown> | null {
  const line = row.practice_visit_address_line;
  const lat = row.practice_visit_lat;
  const lng = row.practice_visit_lng;
  const lineStr = line != null ? String(line).trim() : "";
  const hasLine = lineStr.length > 0;
  const latN = lat != null && lat !== "" ? Number(lat) : NaN;
  const lngN = lng != null && lng !== "" ? Number(lng) : NaN;
  const hasCoords = Number.isFinite(latN) && Number.isFinite(lngN);
  if (!hasLine && !hasCoords) return null;
  return {
    address_line: hasLine ? lineStr : null,
    lat: hasCoords ? latN : null,
    lng: hasCoords ? lngN : null,
  };
}

function mapTeleconsultationRows(
  rows: Record<string, unknown>[],
  options?: { forPatient?: boolean },
): Record<string, unknown>[] {
  const iso = (v: unknown) =>
    v == null ? "" : new Date(v as string).toISOString();
  const isoOpt = (v: unknown): string | null => {
    if (v == null || v === "") return null;
    const d = new Date(v as string);
    return Number.isNaN(d.getTime()) ? null : d.toISOString();
  };
  return rows.map((row) => {
    if (options?.forPatient) {
      return {
        id: String(row.id),
        patient_id: String(row.patient_id),
        doctor_id: String(row.doctor_id),
        start_time: iso(row.start_time),
        end_time: iso(row.end_time),
        status: row.status,
        reason: row.reason,
        room_id: row.room_id,
        created_at: iso(row.created_at),
        updated_at: iso(row.updated_at),
        video_session_started_at: isoOpt(row.video_session_started_at),
        video_session_ended_at: isoOpt(row.video_session_ended_at),
        issued_by_workspace_name: row.issued_by_workspace_name ?? null,
        practice_visit: practiceVisitFromRow(row),
        patient: {
          id: row.patient_user_id != null ? String(row.patient_user_id) : undefined,
          full_name: (row.patient_full_name as string) ?? "Unknown Patient",
          email: (row.patient_email as string | null) ?? null,
        },
        doctor: {
          id: row.doctor_user_id != null ? String(row.doctor_user_id) : undefined,
          full_name: (row.doctor_full_name as string) ?? "Unknown Doctor",
          email: (row.doctor_email as string | null) ?? null,
        },
        meta: {},
      };
    }
    return {
      id: String(row.id),
      patient_id: String(row.patient_id),
      doctor_id: String(row.doctor_id),
      start_time: iso(row.start_time),
      end_time: iso(row.end_time),
      status: row.status,
      reason: row.reason,
      room_id: row.room_id,
      created_at: iso(row.created_at),
      updated_at: iso(row.updated_at),
      video_session_started_at: isoOpt(row.video_session_started_at),
      video_session_ended_at: isoOpt(row.video_session_ended_at),
      professional_tenant_id: row.professional_tenant_id ?? null,
      created_by_membership_id: row.created_by_membership_id ?? null,
      attribution_status: row.attribution_status ?? null,
      issued_by_workspace_name: row.issued_by_workspace_name ?? null,
      practice_visit: practiceVisitFromRow(row),
      patient: {
        id: row.patient_user_id != null ? String(row.patient_user_id) : undefined,
        full_name: (row.patient_full_name as string) ?? "Unknown Patient",
        email: (row.patient_email as string | null) ?? null,
      },
      doctor: {
        id: row.doctor_user_id != null ? String(row.doctor_user_id) : undefined,
        full_name: (row.doctor_full_name as string) ?? "Unknown Doctor",
        email: (row.doctor_email as string | null) ?? null,
      },
      meta: {},
    };
  });
}

/** GET /api/clinical/has-accepted-doctor — patient: any accepted doctor link? */
router.get("/api/clinical/has-accepted-doctor", async (ctx) => {
  const user = ctx.state.user as JwtUser | undefined;
  if (!user?.id) {
    ctx.response.status = 401;
    ctx.response.body = { error: "Unauthorized" };
    return;
  }

  const role = (user.role || "").toLowerCase();

  if (role !== "patient") {
    ctx.response.body = { hasAcceptedDoctor: true };
    return;
  }

  try {
    const result = await postgresService.query(
      `SELECT COUNT(*)::int AS n
       FROM public.doctor_patient_connections
       WHERE patient_id = $1::uuid AND status = 'accepted'`,
      [user.id],
    );
    const n = (result.rows[0] as { n?: number })?.n ?? 0;
    ctx.response.body = { hasAcceptedDoctor: n > 0 };
  } catch (e) {
    console.error("[clinical] doctor-connections error:", e);
    ctx.response.status = 500;
    ctx.response.body = { error: "Failed to check doctor connections" };
  }
});

/** GET /api/clinical/patient/default-pharmacy — patient: one linked pharmacy or null. */
router.get("/api/clinical/patient/default-pharmacy", async (ctx) => {
  const user = ctx.state.user as JwtUser | undefined;
  if (!user?.id) {
    ctx.response.status = 401;
    ctx.response.body = { error: "Unauthorized" };
    return;
  }
  if (roleLower(ctx) !== "patient") {
    ctx.response.status = 403;
    ctx.response.body = { error: "Patients only" };
    return;
  }

  try {
    const r = await postgresService.query(
      `SELECT p.id, p.name, p.address, p.city, p.postal_code, p.phone, p.hours,
              p.email, p.endorsed, p.created_at::text AS created_at
       FROM public.user_pharmacies up
       INNER JOIN public.pharmacies p ON p.id = up.pharmacy_id
       WHERE up.user_id = $1::uuid
       LIMIT 1`,
      [user.id],
    );
    if (!r.rows.length) {
      ctx.response.body = { pharmacy: null };
      return;
    }
    const row = r.rows[0] as Record<string, unknown>;
    ctx.response.body = {
      pharmacy: {
        id: String(row.id),
        name: String(row.name ?? ""),
        address: String(row.address ?? ""),
        city: String(row.city ?? ""),
        postal_code: String(row.postal_code ?? ""),
        phone: row.phone != null ? String(row.phone) : null,
        hours: row.hours != null ? String(row.hours) : null,
        email: row.email != null ? String(row.email) : null,
        endorsed: Boolean(row.endorsed),
        created_at: row.created_at != null ? String(row.created_at) : null,
      },
    };
  } catch (e) {
    console.error("[clinical] patient default pharmacy GET error:", e);
    ctx.response.status = 500;
    ctx.response.body = { error: "Failed to load default pharmacy" };
  }
});

/**
 * PUT /api/clinical/patient/default-pharmacy
 * Body: `{ "pharmacy_id": "<uuid>" | null }` — null clears all links for the patient.
 */
router.put("/api/clinical/patient/default-pharmacy", async (ctx) => {
  const user = ctx.state.user as JwtUser | undefined;
  if (!user?.id) {
    ctx.response.status = 401;
    ctx.response.body = { error: "Unauthorized" };
    return;
  }
  if (roleLower(ctx) !== "patient") {
    ctx.response.status = 403;
    ctx.response.body = { error: "Patients only" };
    return;
  }

  const raw = await readJson(ctx);
  if (raw === null || typeof raw !== "object") {
    ctx.response.status = 400;
    ctx.response.body = { error: "Invalid JSON body" };
    return;
  }

  const body = raw as Record<string, unknown>;
  if (!("pharmacy_id" in body)) {
    ctx.response.status = 400;
    ctx.response.body = { error: "pharmacy_id is required (use null to clear)" };
    return;
  }

  const pidRaw = body.pharmacy_id;
  if (pidRaw === null) {
    try {
      await postgresService.query(
        `DELETE FROM public.user_pharmacies WHERE user_id = $1::uuid`,
        [user.id],
      );
      ctx.response.body = { ok: true };
    } catch (e) {
      console.error("[clinical] patient default pharmacy clear error:", e);
      ctx.response.status = 500;
      ctx.response.body = { error: "Failed to clear default pharmacy" };
    }
    return;
  }

  if (typeof pidRaw !== "string") {
    ctx.response.status = 400;
    ctx.response.body = { error: "pharmacy_id must be a UUID string or null" };
    return;
  }

  const pharmacyId = parseUuid(pidRaw);
  if (!pharmacyId) {
    ctx.response.status = 400;
    ctx.response.body = { error: "Invalid pharmacy_id" };
    return;
  }

  try {
    const exists = await postgresService.query(
      `SELECT 1 FROM public.pharmacies WHERE id = $1::uuid LIMIT 1`,
      [pharmacyId],
    );
    if (!exists.rows.length) {
      ctx.response.status = 400;
      ctx.response.body = { error: "Unknown pharmacy_id" };
      return;
    }

    await postgresService.query(
      `DELETE FROM public.user_pharmacies WHERE user_id = $1::uuid`,
      [user.id],
    );
    await postgresService.query(
      `INSERT INTO public.user_pharmacies (user_id, pharmacy_id) VALUES ($1::uuid, $2::uuid)`,
      [user.id, pharmacyId],
    );
    ctx.response.body = { ok: true };
  } catch (e) {
    console.error("[clinical] patient default pharmacy PUT error:", e);
    ctx.response.status = 500;
    ctx.response.body = { error: "Failed to set default pharmacy" };
  }
});

/** GET /api/clinical/patient/addresses — current user’s saved addresses (patient/doctor/pharmacist). */
router.get("/api/clinical/patient/addresses", async (ctx) => {
  const user = ctx.state.user as JwtUser | undefined;
  if (!user?.id) {
    ctx.response.status = 401;
    ctx.response.body = { error: "Unauthorized" };
    return;
  }
  if (!canManageOwnSavedAddresses(ctx)) {
    ctx.response.status = 403;
    ctx.response.body = { error: "Not allowed for this role" };
    return;
  }

  try {
    const r = await postgresService.query(
      `SELECT id, user_id::text AS user_id, street, city, postal_code, country, type,
              COALESCE(is_default, false) AS is_default
       FROM public.addresses
       WHERE user_id = $1::uuid
       ORDER BY CASE WHEN COALESCE(is_default, false) THEN 0 ELSE 1 END, created_at ASC`,
      [user.id],
    );
    ctx.response.body = {
      addresses: r.rows.map((row) =>
        mapPatientAddressRow(row as Record<string, unknown>)
      ),
    };
  } catch (e) {
    console.error("[clinical] patient addresses GET error:", e);
    ctx.response.status = 500;
    ctx.response.body = { error: "Failed to load addresses" };
  }
});

/** POST /api/clinical/patient/addresses — create a saved address for the current user. */
router.post("/api/clinical/patient/addresses", async (ctx) => {
  const user = ctx.state.user as JwtUser | undefined;
  if (!user?.id) {
    ctx.response.status = 401;
    ctx.response.body = { error: "Unauthorized" };
    return;
  }
  if (!canManageOwnSavedAddresses(ctx)) {
    ctx.response.status = 403;
    ctx.response.body = { error: "Not allowed for this role" };
    return;
  }

  const raw = await readJson(ctx);
  if (raw === null) return;

  const street = typeof raw.street === "string" ? raw.street.trim() : "";
  const city = typeof raw.city === "string" ? raw.city.trim() : "";
  const postal_code = typeof raw.postal_code === "string"
    ? raw.postal_code.trim()
    : "";
  const country = typeof raw.country === "string" ? raw.country.trim() : "";
  if (!street || !city || !postal_code || !country) {
    ctx.response.status = 400;
    ctx.response.body = {
      error: "street, city, postal_code, and country are required",
    };
    return;
  }

  const type = parsePatientAddressType(raw.type);
  if (!type) {
    ctx.response.status = 400;
    ctx.response.body = { error: "type must be main, secondary, or work" };
    return;
  }

  const wantDefault = raw.is_default === true;
  try {
    const cnt = await postgresService.query(
      `SELECT COUNT(*)::int AS n FROM public.addresses WHERE user_id = $1::uuid`,
      [user.id],
    );
    const n = (cnt.rows[0] as { n?: number })?.n ?? 0;
    const makeDefault = n === 0 || wantDefault;

    if (makeDefault) {
      await postgresService.query(
        `UPDATE public.addresses SET is_default = false, updated_at = NOW() WHERE user_id = $1::uuid`,
        [user.id],
      );
    }

    const ins = await postgresService.query(
      `INSERT INTO public.addresses (user_id, street, city, postal_code, country, type, is_default)
       VALUES ($1::uuid, $2, $3, $4, $5, $6, $7)
       RETURNING id, user_id::text AS user_id, street, city, postal_code, country, type,
                 COALESCE(is_default, false) AS is_default`,
      [user.id, street, city, postal_code, country, type, makeDefault],
    );
    ctx.response.status = 201;
    ctx.response.body = {
      address: mapPatientAddressRow(ins.rows[0] as Record<string, unknown>),
    };
  } catch (e) {
    console.error("[clinical] patient addresses POST error:", e);
    ctx.response.status = 500;
    ctx.response.body = { error: "Failed to create address" };
  }
});

/** PATCH /api/clinical/patient/addresses/:id — set this row as default for the current user. */
router.patch("/api/clinical/patient/addresses/:id", async (ctx) => {
  const user = ctx.state.user as JwtUser | undefined;
  if (!user?.id) {
    ctx.response.status = 401;
    ctx.response.body = { error: "Unauthorized" };
    return;
  }
  if (!canManageOwnSavedAddresses(ctx)) {
    ctx.response.status = 403;
    ctx.response.body = { error: "Not allowed for this role" };
    return;
  }

  const id = parseUuid(ctx.params.id);
  if (!id) {
    ctx.response.status = 400;
    ctx.response.body = { error: "Invalid id" };
    return;
  }

  const raw = await readJson(ctx);
  if (raw === null) return;

  if (raw.is_default !== true) {
    ctx.response.status = 400;
    ctx.response.body = { error: "Only is_default: true is supported" };
    return;
  }

  try {
    const own = await postgresService.query(
      `SELECT id FROM public.addresses WHERE id = $1::uuid AND user_id = $2::uuid LIMIT 1`,
      [id, user.id],
    );
    if (!own.rows.length) {
      ctx.response.status = 404;
      ctx.response.body = { error: "Address not found" };
      return;
    }

    await postgresService.query(
      `UPDATE public.addresses SET is_default = false, updated_at = NOW() WHERE user_id = $1::uuid`,
      [user.id],
    );
    await postgresService.query(
      `UPDATE public.addresses SET is_default = true, updated_at = NOW() WHERE id = $1::uuid AND user_id = $2::uuid`,
      [id, user.id],
    );

    const full = await postgresService.query(
      `SELECT id, user_id::text AS user_id, street, city, postal_code, country, type,
              COALESCE(is_default, false) AS is_default
       FROM public.addresses WHERE id = $1::uuid`,
      [id],
    );
    ctx.response.body = {
      address: mapPatientAddressRow(full.rows[0] as Record<string, unknown>),
    };
  } catch (e) {
    console.error("[clinical] patient addresses PATCH error:", e);
    ctx.response.status = 500;
    ctx.response.body = { error: "Failed to update address" };
  }
});

/** DELETE /api/clinical/patient/addresses/:id — delete own saved address row. */
router.delete("/api/clinical/patient/addresses/:id", async (ctx) => {
  const user = ctx.state.user as JwtUser | undefined;
  if (!user?.id) {
    ctx.response.status = 401;
    ctx.response.body = { error: "Unauthorized" };
    return;
  }
  if (!canManageOwnSavedAddresses(ctx)) {
    ctx.response.status = 403;
    ctx.response.body = { error: "Not allowed for this role" };
    return;
  }

  const id = parseUuid(ctx.params.id);
  if (!id) {
    ctx.response.status = 400;
    ctx.response.body = { error: "Invalid id" };
    return;
  }

  try {
    const sel = await postgresService.query(
      `SELECT id, COALESCE(is_default, false) AS is_default
       FROM public.addresses WHERE id = $1::uuid AND user_id = $2::uuid LIMIT 1`,
      [id, user.id],
    );
    if (!sel.rows.length) {
      ctx.response.status = 404;
      ctx.response.body = { error: "Address not found" };
      return;
    }

    const wasDefault = Boolean(
      (sel.rows[0] as { is_default?: unknown }).is_default,
    );

    await postgresService.query(
      `DELETE FROM public.addresses WHERE id = $1::uuid AND user_id = $2::uuid`,
      [id, user.id],
    );

    if (wasDefault) {
      const pick = await postgresService.query(
        `SELECT id FROM public.addresses WHERE user_id = $1::uuid ORDER BY created_at ASC LIMIT 1`,
        [user.id],
      );
      if (pick.rows.length) {
        const nextId = String((pick.rows[0] as { id: unknown }).id);
        await postgresService.query(
          `UPDATE public.addresses SET is_default = true, updated_at = NOW() WHERE id = $1::uuid`,
          [nextId],
        );
      }
    }

    ctx.response.status = 204;
  } catch (e) {
    console.error("[clinical] patient addresses DELETE error:", e);
    ctx.response.status = 500;
    ctx.response.body = { error: "Failed to delete address" };
  }
});

/** GET /api/clinical/patient/next-of-kin — current user’s next-of-kin rows (patient/doctor/pharmacist). */
router.get("/api/clinical/patient/next-of-kin", async (ctx) => {
  const user = ctx.state.user as JwtUser | undefined;
  if (!user?.id) {
    ctx.response.status = 401;
    ctx.response.body = { error: "Unauthorized" };
    return;
  }
  if (!canManageOwnSavedAddresses(ctx)) {
    ctx.response.status = 403;
    ctx.response.body = { error: "Not allowed for this role" };
    return;
  }

  try {
    const r = await postgresService.query(
      `SELECT id, user_id::text AS user_id, full_name, phone_number, relation,
              street, city, postal_code, country, created_at, updated_at
       FROM public.next_of_kin
       WHERE user_id = $1::uuid
       ORDER BY created_at ASC`,
      [user.id],
    );
    ctx.response.body = {
      contacts: r.rows.map((row) =>
        mapNextOfKinRow(row as Record<string, unknown>)
      ),
    };
  } catch (e) {
    console.error("[clinical] next-of-kin GET error:", e);
    ctx.response.status = 500;
    ctx.response.body = { error: "Failed to load next of kin" };
  }
});

/** POST /api/clinical/patient/next-of-kin — create next-of-kin row for the current user. */
router.post("/api/clinical/patient/next-of-kin", async (ctx) => {
  const user = ctx.state.user as JwtUser | undefined;
  if (!user?.id) {
    ctx.response.status = 401;
    ctx.response.body = { error: "Unauthorized" };
    return;
  }
  if (!canManageOwnSavedAddresses(ctx)) {
    ctx.response.status = 403;
    ctx.response.body = { error: "Not allowed for this role" };
    return;
  }

  const raw = await readJson(ctx);
  if (raw === null) return;

  const full_name = typeof raw.full_name === "string" ? raw.full_name.trim() : "";
  const phone_number = typeof raw.phone_number === "string"
    ? raw.phone_number.trim()
    : "";
  const street = typeof raw.street === "string" ? raw.street.trim() : "";
  const city = typeof raw.city === "string" ? raw.city.trim() : "";
  const postal_code = typeof raw.postal_code === "string"
    ? raw.postal_code.trim()
    : "";
  const country = typeof raw.country === "string" ? raw.country.trim() : "";
  const relation = parseNextOfKinRelation(raw.relation);
  if (
    !full_name || !phone_number || !street || !city || !postal_code || !country ||
    !relation
  ) {
    ctx.response.status = 400;
    ctx.response.body = {
      error:
        "full_name, phone_number, relation, street, city, postal_code, and country are required",
    };
    return;
  }

  try {
    const ins = await postgresService.query(
      `INSERT INTO public.next_of_kin
         (user_id, full_name, phone_number, relation, street, city, postal_code, country)
       VALUES ($1::uuid, $2, $3, $4, $5, $6, $7, $8)
       RETURNING id, user_id::text AS user_id, full_name, phone_number, relation,
                 street, city, postal_code, country, created_at, updated_at`,
      [
        user.id,
        full_name,
        phone_number,
        relation,
        street,
        city,
        postal_code,
        country,
      ],
    );
    ctx.response.status = 201;
    ctx.response.body = {
      contact: mapNextOfKinRow(ins.rows[0] as Record<string, unknown>),
    };
  } catch (e) {
    console.error("[clinical] next-of-kin POST error:", e);
    ctx.response.status = 500;
    ctx.response.body = { error: "Failed to create next of kin" };
  }
});

/** PATCH /api/clinical/patient/next-of-kin/:id — update own next-of-kin row. */
router.patch("/api/clinical/patient/next-of-kin/:id", async (ctx) => {
  const user = ctx.state.user as JwtUser | undefined;
  if (!user?.id) {
    ctx.response.status = 401;
    ctx.response.body = { error: "Unauthorized" };
    return;
  }
  if (!canManageOwnSavedAddresses(ctx)) {
    ctx.response.status = 403;
    ctx.response.body = { error: "Not allowed for this role" };
    return;
  }

  const id = parseUuid(ctx.params.id);
  if (!id) {
    ctx.response.status = 400;
    ctx.response.body = { error: "Invalid id" };
    return;
  }

  const raw = await readJson(ctx);
  if (raw === null) return;

  const full_name = typeof raw.full_name === "string" ? raw.full_name.trim() : "";
  const phone_number = typeof raw.phone_number === "string"
    ? raw.phone_number.trim()
    : "";
  const street = typeof raw.street === "string" ? raw.street.trim() : "";
  const city = typeof raw.city === "string" ? raw.city.trim() : "";
  const postal_code = typeof raw.postal_code === "string"
    ? raw.postal_code.trim()
    : "";
  const country = typeof raw.country === "string" ? raw.country.trim() : "";
  const relation = parseNextOfKinRelation(raw.relation);
  if (
    !full_name || !phone_number || !street || !city || !postal_code || !country ||
    !relation
  ) {
    ctx.response.status = 400;
    ctx.response.body = {
      error:
        "full_name, phone_number, relation, street, city, postal_code, and country are required",
    };
    return;
  }

  try {
    const own = await postgresService.query(
      `SELECT id FROM public.next_of_kin WHERE id = $1::uuid AND user_id = $2::uuid LIMIT 1`,
      [id, user.id],
    );
    if (!own.rows.length) {
      ctx.response.status = 404;
      ctx.response.body = { error: "Contact not found" };
      return;
    }

    const upd = await postgresService.query(
      `UPDATE public.next_of_kin SET
         full_name = $3,
         phone_number = $4,
         relation = $5,
         street = $6,
         city = $7,
         postal_code = $8,
         country = $9,
         updated_at = NOW()
       WHERE id = $1::uuid AND user_id = $2::uuid
       RETURNING id, user_id::text AS user_id, full_name, phone_number, relation,
                 street, city, postal_code, country, created_at, updated_at`,
      [
        id,
        user.id,
        full_name,
        phone_number,
        relation,
        street,
        city,
        postal_code,
        country,
      ],
    );
    ctx.response.body = {
      contact: mapNextOfKinRow(upd.rows[0] as Record<string, unknown>),
    };
  } catch (e) {
    console.error("[clinical] next-of-kin PATCH error:", e);
    ctx.response.status = 500;
    ctx.response.body = { error: "Failed to update next of kin" };
  }
});

/** DELETE /api/clinical/patient/next-of-kin/:id — delete own next-of-kin row. */
router.delete("/api/clinical/patient/next-of-kin/:id", async (ctx) => {
  const user = ctx.state.user as JwtUser | undefined;
  if (!user?.id) {
    ctx.response.status = 401;
    ctx.response.body = { error: "Unauthorized" };
    return;
  }
  if (!canManageOwnSavedAddresses(ctx)) {
    ctx.response.status = 403;
    ctx.response.body = { error: "Not allowed for this role" };
    return;
  }

  const id = parseUuid(ctx.params.id);
  if (!id) {
    ctx.response.status = 400;
    ctx.response.body = { error: "Invalid id" };
    return;
  }

  try {
    const del = await postgresService.query(
      `DELETE FROM public.next_of_kin WHERE id = $1::uuid AND user_id = $2::uuid`,
      [id, user.id],
    );
    if ((del.rowCount ?? 0) === 0) {
      ctx.response.status = 404;
      ctx.response.body = { error: "Contact not found" };
      return;
    }
    ctx.response.status = 204;
  } catch (e) {
    console.error("[clinical] next-of-kin DELETE error:", e);
    ctx.response.status = 500;
    ctx.response.body = { error: "Failed to delete next of kin" };
  }
});

function randomInviteTokenHex(): string {
  const buf = new Uint8Array(24);
  crypto.getRandomValues(buf);
  return Array.from(buf, (b) => b.toString(16).padStart(2, "0")).join("");
}

function escapeHtmlForEmail(text: string): string {
  return text
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}

const PRACTICE_INVITES_PER_24H_MAX = 40;

/** POST /api/clinical/patient/practice-invites — invite an externally listed practice to register. */
router.post("/api/clinical/patient/practice-invites", async (ctx) => {
  const user = ctx.state.user as JwtUser | undefined;
  if (!user?.id) {
    ctx.response.status = 401;
    ctx.response.body = { error: "Unauthorized" };
    return;
  }
  if (roleLower(ctx) !== "patient") {
    ctx.response.status = 403;
    ctx.response.body = { error: "Patients only" };
    return;
  }

  const raw = await readJson(ctx);
  if (raw === null) return;

  const listing_external_id = typeof raw.listing_external_id === "string"
    ? raw.listing_external_id.trim()
    : "";
  const listing_source = typeof raw.listing_source === "string" &&
      raw.listing_source.trim()
    ? raw.listing_source.trim().slice(0, 64)
    : "overpass";
  const practice_name = typeof raw.practice_name === "string"
    ? raw.practice_name.trim()
    : "";
  const practice_address = typeof raw.practice_address === "string"
    ? raw.practice_address.trim()
    : "";
  const practice_city = typeof raw.practice_city === "string"
    ? raw.practice_city.trim()
    : "";
  const practice_phone = typeof raw.practice_phone === "string"
    ? raw.practice_phone.trim()
    : "";
  const contact_email = typeof raw.contact_email === "string"
    ? raw.contact_email.trim().toLowerCase()
    : "";
  const contact_phone = typeof raw.contact_phone === "string"
    ? raw.contact_phone.trim()
    : "";
  const message = typeof raw.message === "string" ? raw.message.trim() : "";

  if (!listing_external_id || !practice_name) {
    ctx.response.status = 400;
    ctx.response.body = {
      error: "listing_external_id and practice_name are required",
    };
    return;
  }

  const emailOk = contact_email.length > 3 &&
    /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(contact_email);

  try {
    const cnt = await postgresService.query(
      `SELECT COUNT(*)::int AS n FROM public.practice_invites
       WHERE patient_user_id = $1::uuid
         AND created_at > NOW() - INTERVAL '24 hours'`,
      [user.id],
    );
    const n = (cnt.rows[0] as { n?: number })?.n ?? 0;
    if (n >= PRACTICE_INVITES_PER_24H_MAX) {
      ctx.response.status = 429;
      ctx.response.body = {
        error: "Too many invites in the last 24 hours. Try again tomorrow.",
      };
      return;
    }

    let invite_token = randomInviteTokenHex();
    let ins;
    for (let attempt = 0; attempt < 3; attempt++) {
      try {
        ins = await postgresService.query(
          `INSERT INTO public.practice_invites (
             patient_user_id, invite_token, listing_source, listing_external_id,
             practice_name, practice_address, practice_city, practice_phone,
             contact_email, contact_phone, patient_message
           ) VALUES (
             $1::uuid, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11
           )
           RETURNING id, invite_token`,
          [
            user.id,
            invite_token,
            listing_source,
            listing_external_id,
            practice_name,
            practice_address || null,
            practice_city || null,
            practice_phone || null,
            contact_email || null,
            contact_phone || null,
            message || null,
          ],
        );
        break;
      } catch (e: unknown) {
        const code =
          (e as { fields?: { code?: string } })?.fields?.code ??
          (e as { code?: string })?.code;
        if (code === "23505" && attempt < 2) {
          invite_token = randomInviteTokenHex();
          continue;
        }
        throw e;
      }
    }

    const firstRow = ins?.rows?.[0] as { id?: string; invite_token?: string } | undefined;
    if (!firstRow?.id) {
      ctx.response.status = 500;
      ctx.response.body = { error: "Could not create invite" };
      return;
    }
    const row = firstRow;
    const token = String(row.invite_token || invite_token);
    const signupUrl =
      `${config.PUBLIC_FRONTEND_URL}/signup?invite=${encodeURIComponent(token)}`;

    let email_sent = false;
    let email_error: string | null = null;

    if (emailOk && !isOutboundEmailDisabled() && config.RESEND_API_KEY) {
      const addrParts: string[] = [];
      if (practice_address) {
        addrParts.push(escapeHtmlForEmail(practice_address));
      }
      if (practice_city) addrParts.push(escapeHtmlForEmail(practice_city));
      if (practice_phone) {
        addrParts.push("Phone: " + escapeHtmlForEmail(practice_phone));
      }
      const PracticeAddressBlock = addrParts.length
        ? addrParts.join("<br/>")
        : "<span style=\"color:#9ca3af\">No address details were included.</span>";

      const PatientMessageBlock = message
        ? `<p style="margin:0 0 8px;font-size:14px;color:#4b5563"><strong>Message from the patient</strong></p><blockquote style="margin:0;border-left:4px solid #2563eb;padding-left:12px;color:#374151">${
          escapeHtmlForEmail(message).replace(/\r\n/g, "\n").split("\n").join("<br/>")
        }</blockquote>`
        : "";

      const ok = await emailTemplateService.sendTemplatedEmail(
        "practice-invite-doctor",
        contact_email,
        {
          Subject: "Invitation to join Mediloop",
          PracticeName: escapeHtmlForEmail(practice_name),
          PracticeAddressBlock,
          PatientMessageBlock,
          SignupURL: signupUrl,
        },
        user.id,
      );
      email_sent = ok;
      if (!ok) email_error = "send_failed";
    } else if (emailOk && isOutboundEmailDisabled()) {
      email_error = "outbound_disabled";
    } else if (emailOk && !config.RESEND_API_KEY) {
      email_error = "email_not_configured";
    }

    await postgresService.query(
      `UPDATE public.practice_invites
       SET email_sent = $2, email_error = $3
       WHERE id = $1::uuid`,
      [String(row.id), email_sent, email_error],
    );

    ctx.response.status = 201;
    ctx.response.body = {
      ok: true,
      invite_token: token,
      signup_url: signupUrl,
      email_sent,
      email_error: email_sent ? null : email_error,
    };
  } catch (e) {
    console.error("[clinical] practice-invites POST error:", e);
    ctx.response.status = 500;
    ctx.response.body = { error: "Failed to create invite" };
  }
});

/** GET /api/clinical/doctor-patient-connections — patient or doctor; scoped lists. */
router.get("/api/clinical/doctor-patient-connections", async (ctx) => {
  const user = ctx.state.user as JwtUser | undefined;
  if (!user?.id) {
    ctx.response.status = 401;
    ctx.response.body = { error: "Unauthorized" };
    return;
  }

  const role = roleLower(ctx);
  const ac = getActiveContext(ctx);

  try {
    const base =
      `SELECT c.*,
        doc.full_name AS doctor_full_name, doc.email AS doctor_email,
        pat.full_name AS patient_full_name, pat.email AS patient_email
       FROM public.doctor_patient_connections c
       INNER JOIN auth.users doc ON doc.id = c.doctor_id
       INNER JOIN auth.users pat ON pat.id = c.patient_id`;

    if (role === "patient") {
      const result = await postgresService.query(
        `${base} WHERE c.patient_id = $1::uuid ORDER BY c.created_at DESC`,
        [user.id],
      );
      ctx.response.body = {
        connections: mapDoctorPatientConnectionRows(result.rows, {
          forPatient: true,
        }),
      };
      return;
    }

    if (role === "doctor") {
      if (!ac?.tenantId) {
        ctx.response.status = 403;
        ctx.response.body = { error: "No active workspace context" };
        return;
      }
      /** Patient-initiated requests omit `professional_tenant_id` until the doctor accepts. */
      const result = await postgresService.query(
        `${base}
         WHERE c.doctor_id = $1::uuid
           AND (
             (
               c.professional_tenant_id = $2::uuid
               AND c.attribution_status = 'attributed'::public.clinical_attribution_status
             )
             OR (
               c.professional_tenant_id IS NULL
               AND c.status IN ('pending'::connection_status, 'accepted'::connection_status)
             )
           )
         ORDER BY c.created_at DESC`,
        [user.id, ac.tenantId],
      );
      ctx.response.body = {
        connections: mapDoctorPatientConnectionRows(result.rows),
      };
      return;
    }

    if (isPharmacyProfessionalRole(role)) {
      if (!ac?.tenantId) {
        ctx.response.status = 403;
        ctx.response.body = { error: "No active workspace context" };
        return;
      }
      const result = await postgresService.query(
        `${base}
         WHERE 1=1
         ${TENANT_SCOPE("c", 1)}
         ORDER BY c.created_at DESC`,
        [ac.tenantId],
      );
      ctx.response.body = {
        connections: mapDoctorPatientConnectionRows(result.rows),
      };
      return;
    }

    ctx.response.status = 403;
    ctx.response.body = { error: "Not allowed to list connections" };
  } catch (e) {
    console.error("[clinical] doctor-patient connections list error:", e);
    ctx.response.status = 500;
    ctx.response.body = { error: "Failed to load connections" };
  }
});

/**
 * POST /api/clinical/doctor-patient-connections
 * - Doctor: body `{ patient_id }`, sets workspace attribution.
 * - Patient: body `{ doctor_id }`, pending request (no professional tenant on row).
 */
router.post("/api/clinical/doctor-patient-connections", async (ctx) => {
  const user = ctx.state.user as JwtUser | undefined;
  if (!user?.id) {
    ctx.response.status = 401;
    ctx.response.body = { error: "Unauthorized" };
    return;
  }

  const raw = await readJson(ctx);
  if (raw === null) return;

  const role = roleLower(ctx);

  if (role === "doctor") {
    const ac = requireActiveContext(ctx);
    if (!ac) return;

    const patientId = parseUuid(raw.patient_id);
    if (!patientId) {
      ctx.response.status = 400;
      ctx.response.body = { error: "patient_id (uuid) is required" };
      return;
    }
    if (patientId === user.id) {
      ctx.response.status = 400;
      ctx.response.body = { error: "patient_id cannot be the doctor" };
      return;
    }
    if (!(await userExists(patientId))) {
      ctx.response.status = 400;
      ctx.response.body = { error: "Unknown patient_id" };
      return;
    }

    try {
      const result = await postgresService.query(
        `INSERT INTO public.doctor_patient_connections
          (doctor_id, patient_id, status, professional_tenant_id, created_by_membership_id)
         VALUES ($1::uuid, $2::uuid, 'pending'::connection_status, $3::uuid, $4::uuid)
         RETURNING *`,
        [user.id, patientId, ac.tenantId, ac.membershipId],
      );
      ctx.response.status = 201;
      ctx.response.body = { connection: result.rows[0] };
    } catch (e: unknown) {
      const msg = e instanceof Error ? e.message : String(e);
      if (msg.includes("unique") || msg.includes("duplicate")) {
        ctx.response.status = 409;
        ctx.response.body = {
          error: "Connection already exists for this doctor and patient",
        };
        return;
      }
      console.error("[clinical] doctor-patient connection create error:", e);
      ctx.response.status = 500;
      ctx.response.body = { error: "Failed to create connection" };
    }
    return;
  }

  if (role === "patient") {
    const doctorId = parseUuid(raw.doctor_id);
    if (!doctorId) {
      ctx.response.status = 400;
      ctx.response.body = { error: "doctor_id (uuid) is required" };
      return;
    }
    if (doctorId === user.id) {
      ctx.response.status = 400;
      ctx.response.body = { error: "doctor_id cannot be yourself" };
      return;
    }
    if (!(await userExists(doctorId))) {
      ctx.response.status = 400;
      ctx.response.body = { error: "Unknown doctor_id" };
      return;
    }

    try {
      const result = await postgresService.query(
        `INSERT INTO public.doctor_patient_connections
          (doctor_id, patient_id, status, professional_tenant_id, created_by_membership_id)
         VALUES ($1::uuid, $2::uuid, 'pending'::connection_status, NULL, NULL)
         RETURNING id`,
        [doctorId, user.id],
      );
      const newId = (result.rows[0] as { id: unknown }).id;
      const full = await postgresService.query(
        `SELECT c.*,
          doc.full_name AS doctor_full_name, doc.email AS doctor_email,
          pat.full_name AS patient_full_name, pat.email AS patient_email
         FROM public.doctor_patient_connections c
         INNER JOIN auth.users doc ON doc.id = c.doctor_id
         INNER JOIN auth.users pat ON pat.id = c.patient_id
         WHERE c.id = $1::uuid`,
        [newId],
      );
      ctx.response.status = 201;
      ctx.response.body = {
        connection: mapDoctorPatientConnectionRows(full.rows, { forPatient: true })[0],
      };

      const mapped = mapDoctorPatientConnectionRows(full.rows, {
        forPatient: true,
      })[0] as {
        patient?: { full_name?: string };
      };
      const patientName =
        mapped?.patient?.full_name ||
        (full.rows[0] as { patient_full_name?: string })?.patient_full_name ||
        "A patient";
      const connId = String(newId);
      await notifyDoctorPatientConnectionRequested({
        doctorId,
        patientId: user.id,
        patientName: String(patientName),
        connectionId: connId,
      });
    } catch (e: unknown) {
      const msg = e instanceof Error ? e.message : String(e);
      if (msg.includes("unique") || msg.includes("duplicate")) {
        ctx.response.status = 409;
        ctx.response.body = {
          error: "Connection already exists for this doctor and patient",
        };
        return;
      }
      console.error("[clinical] patient connection request error:", e);
      ctx.response.status = 500;
      ctx.response.body = { error: "Failed to create connection request" };
    }
    return;
  }

  ctx.response.status = 403;
  ctx.response.body = { error: "Only doctors or patients can create connections" };
});

/** PATCH /api/clinical/doctor-patient-connections/:id — patient or doctor accepts/rejects pending row. */
router.patch("/api/clinical/doctor-patient-connections/:id", async (ctx) => {
  const user = ctx.state.user as JwtUser | undefined;
  if (!user?.id) {
    ctx.response.status = 401;
    ctx.response.body = { error: "Unauthorized" };
    return;
  }

  const id = parseUuid(ctx.params.id);
  if (!id) {
    ctx.response.status = 400;
    ctx.response.body = { error: "Invalid id" };
    return;
  }

  const raw = await readJson(ctx);
  if (raw === null) return;

  const statusRaw = typeof raw.status === "string"
    ? raw.status.trim().toLowerCase()
    : "";
  if (statusRaw !== "accepted" && statusRaw !== "rejected") {
    ctx.response.status = 400;
    ctx.response.body = { error: "status must be accepted or rejected" };
    return;
  }

  const role = roleLower(ctx);

  try {
    let result: { rows: Record<string, unknown>[] };
    if (role === "patient") {
      result = await postgresService.query(
        `UPDATE public.doctor_patient_connections
         SET status = $1::connection_status, updated_at = NOW()
         WHERE id = $2::uuid AND patient_id = $3::uuid AND status = 'pending'::connection_status
         RETURNING *`,
        [statusRaw, id, user.id],
      );
    } else if (role === "doctor") {
      const ac = requireActiveContext(ctx);
      if (!ac) return;
      if (statusRaw === "accepted") {
        result = await postgresService.query(
          `UPDATE public.doctor_patient_connections
           SET status = 'accepted'::connection_status,
               updated_at = NOW(),
               professional_tenant_id = COALESCE(professional_tenant_id, $3::uuid),
               created_by_membership_id = COALESCE(created_by_membership_id, $4::uuid)
           WHERE id = $1::uuid AND doctor_id = $2::uuid AND status = 'pending'::connection_status
           RETURNING *`,
          [id, user.id, ac.tenantId, ac.membershipId],
        );
      } else {
        result = await postgresService.query(
          `UPDATE public.doctor_patient_connections
           SET status = 'rejected'::connection_status, updated_at = NOW()
           WHERE id = $1::uuid AND doctor_id = $2::uuid AND status = 'pending'::connection_status
           RETURNING *`,
          [id, user.id],
        );
      }
    } else {
      ctx.response.status = 403;
      ctx.response.body = {
        error: "Only patients or doctors can respond to connection requests",
      };
      return;
    }

    if (!result.rows.length) {
      ctx.response.status = 404;
      ctx.response.body = {
        error: "Pending connection not found or already resolved",
      };
      return;
    }
    const full = await postgresService.query(
      `SELECT c.*,
        doc.full_name AS doctor_full_name, doc.email AS doctor_email,
        pat.full_name AS patient_full_name, pat.email AS patient_email
       FROM public.doctor_patient_connections c
       INNER JOIN auth.users doc ON doc.id = c.doctor_id
       INNER JOIN auth.users pat ON pat.id = c.patient_id
       WHERE c.id = $1::uuid`,
      [id],
    );
    const mapped = mapDoctorPatientConnectionRows(full.rows, {
      forPatient: role === "patient",
    });
    ctx.response.body = { connection: mapped[0] };
  } catch (e) {
    console.error("[clinical] doctor-patient connection patch error:", e);
    ctx.response.status = 500;
    ctx.response.body = { error: "Failed to update connection" };
  }
});

/**
 * POST /api/clinical/doctor-patient-connections/:id/primary-gp
 * Patient only: designate one accepted connection as primary GP (clears others).
 */
router.post(
  "/api/clinical/doctor-patient-connections/:id/primary-gp",
  async (ctx) => {
    const user = ctx.state.user as JwtUser | undefined;
    if (!user?.id) {
      ctx.response.status = 401;
      ctx.response.body = { error: "Unauthorized" };
      return;
    }
    if (roleLower(ctx) !== "patient") {
      ctx.response.status = 403;
      ctx.response.body = { error: "Only patients can set a primary GP" };
      return;
    }

    const id = parseUuid(ctx.params.id);
    if (!id) {
      ctx.response.status = 400;
      ctx.response.body = { error: "Invalid id" };
      return;
    }

    try {
      const check = await postgresService.query(
        `SELECT id FROM public.doctor_patient_connections
         WHERE id = $1::uuid AND patient_id = $2::uuid AND status = 'accepted'::connection_status`,
        [id, user.id],
      );
      if (!check.rows.length) {
        ctx.response.status = 404;
        ctx.response.body = {
          error: "Accepted connection not found",
        };
        return;
      }

      await postgresService.query(
        `UPDATE public.doctor_patient_connections
         SET is_primary_gp = false, updated_at = NOW()
         WHERE patient_id = $1::uuid AND status = 'accepted'::connection_status`,
        [user.id],
      );

      await postgresService.query(
        `UPDATE public.doctor_patient_connections
         SET is_primary_gp = true, updated_at = NOW()
         WHERE id = $1::uuid AND patient_id = $2::uuid AND status = 'accepted'::connection_status`,
        [id, user.id],
      );

      const full = await postgresService.query(
        `SELECT c.*,
          doc.full_name AS doctor_full_name, doc.email AS doctor_email,
          pat.full_name AS patient_full_name, pat.email AS patient_email
         FROM public.doctor_patient_connections c
         INNER JOIN auth.users doc ON doc.id = c.doctor_id
         INNER JOIN auth.users pat ON pat.id = c.patient_id
         WHERE c.id = $1::uuid`,
        [id],
      );
      const mapped = mapDoctorPatientConnectionRows(full.rows, {
        forPatient: true,
      });
      ctx.response.status = 200;
      ctx.response.body = { connection: mapped[0] };
    } catch (e) {
      console.error("[clinical] primary-gp error:", e);
      ctx.response.status = 500;
      ctx.response.body = { error: "Failed to update primary GP" };
    }
  },
);

/** DELETE /api/clinical/doctor-patient-connections/:id — patient (own row) or doctor (workspace-scoped). */
router.delete("/api/clinical/doctor-patient-connections/:id", async (ctx) => {
  const user = ctx.state.user as JwtUser | undefined;
  if (!user?.id) {
    ctx.response.status = 401;
    ctx.response.body = { error: "Unauthorized" };
    return;
  }

  const id = parseUuid(ctx.params.id);
  if (!id) {
    ctx.response.status = 400;
    ctx.response.body = { error: "Invalid id" };
    return;
  }

  const role = roleLower(ctx);

  try {
    if (role === "patient") {
      const result = await postgresService.query(
        `DELETE FROM public.doctor_patient_connections
         WHERE id = $1::uuid AND patient_id = $2::uuid
         RETURNING id`,
        [id, user.id],
      );
      if (!result.rows.length) {
        ctx.response.status = 404;
        ctx.response.body = { error: "Connection not found" };
        return;
      }
      ctx.response.status = 204;
      return;
    }

    if (role === "doctor") {
      const ac = getActiveContext(ctx);
      if (!ac?.tenantId) {
        ctx.response.status = 403;
        ctx.response.body = { error: "No active workspace context" };
        return;
      }
      const result = await postgresService.query(
        `DELETE FROM public.doctor_patient_connections c
         WHERE c.id = $1::uuid AND c.doctor_id = $2::uuid
           AND (
             (
               c.professional_tenant_id = $3::uuid
               AND c.attribution_status = 'attributed'::public.clinical_attribution_status
             )
             OR (
               c.professional_tenant_id IS NULL
               AND c.status = 'pending'::connection_status
             )
           )
         RETURNING c.id`,
        [id, user.id, ac.tenantId],
      );
      if (!result.rows.length) {
        ctx.response.status = 404;
        ctx.response.body = { error: "Connection not found" };
        return;
      }
      ctx.response.status = 204;
      return;
    }

    ctx.response.status = 403;
    ctx.response.body = { error: "Not allowed to delete connections" };
  } catch (e) {
    console.error("[clinical] doctor-patient connection delete error:", e);
    ctx.response.status = 500;
    ctx.response.body = { error: "Failed to delete connection" };
  }
});

/** GET /api/clinical/pharmacy-dashboard-stats — pharmacist; workspace-scoped aggregates (Neon). */
router.get("/api/clinical/pharmacy-dashboard-stats", async (ctx) => {
  const user = ctx.state.user as JwtUser | undefined;
  if (!user?.id) {
    ctx.response.status = 401;
    ctx.response.body = { error: "Unauthorized" };
    return;
  }
  if (!isPharmacyProfessionalRole(roleLower(ctx))) {
    ctx.response.status = 403;
    ctx.response.body = {
      error: "Only pharmacy staff can load pharmacy dashboard stats",
    };
    return;
  }
  const ac = requireActiveContext(ctx);
  if (!ac) return;

  const now = new Date();
  const startOfMonth = new Date(now.getFullYear(), now.getMonth(), 1);

  try {
    const result = await postgresService.query(
      `SELECT
        (SELECT COUNT(DISTINCT p.patient_id)::int
         FROM public.legacy_prescriptions_v1 p
         WHERE p.professional_tenant_id = $1::uuid
           AND p.attribution_status = 'attributed'::public.clinical_attribution_status)
          AS total_patients,
        (SELECT COUNT(*)::int
         FROM public.legacy_prescriptions_v1 p
         WHERE p.professional_tenant_id = $1::uuid
           AND p.attribution_status = 'attributed'::public.clinical_attribution_status)
          AS total_prescriptions,
        (SELECT COUNT(*)::int
         FROM public.orders o
         WHERE LOWER(TRIM(COALESCE(o.status, ''))) = 'pending'
           AND EXISTS (
             SELECT 1 FROM public.legacy_prescriptions_v1 p
             WHERE p.patient_id = o.user_id
               AND p.professional_tenant_id = $1::uuid
               AND p.attribution_status = 'attributed'::public.clinical_attribution_status
           )) AS pending_orders,
        (SELECT COALESCE(SUM(o.total), 0)::float8
         FROM public.orders o
         WHERE LOWER(TRIM(COALESCE(o.status, ''))) = 'delivered'
           AND o.created_at >= $2::timestamptz
           AND EXISTS (
             SELECT 1 FROM public.legacy_prescriptions_v1 p
             WHERE p.patient_id = o.user_id
               AND p.professional_tenant_id = $1::uuid
               AND p.attribution_status = 'attributed'::public.clinical_attribution_status
           )) AS monthly_revenue`,
      [ac.tenantId, startOfMonth.toISOString()],
    );
    const row = result.rows[0] as Record<string, unknown>;
    ctx.response.body = {
      total_patients: Number(row.total_patients ?? 0),
      total_prescriptions: Number(row.total_prescriptions ?? 0),
      pending_orders: Number(row.pending_orders ?? 0),
      monthly_revenue: Number(row.monthly_revenue ?? 0),
    };
  } catch (e) {
    console.error("[clinical] pharmacy-dashboard-stats error:", e);
    ctx.response.status = 500;
    ctx.response.body = { error: "Failed to load pharmacy dashboard stats" };
  }
});

/** GET /api/clinical/pharmacy-patients — distinct patients with prescriptions attributed to workspace. */
router.get("/api/clinical/pharmacy-patients", async (ctx) => {
  const user = ctx.state.user as JwtUser | undefined;
  if (!user?.id) {
    ctx.response.status = 401;
    ctx.response.body = { error: "Unauthorized" };
    return;
  }
  if (!isPharmacyProfessionalRole(roleLower(ctx))) {
    ctx.response.status = 403;
    ctx.response.body = {
      error: "Only pharmacy staff can list pharmacy patients",
    };
    return;
  }
  const ac = requireActiveContext(ctx);
  if (!ac) return;

  try {
    const result = await postgresService.query(
      `SELECT u.id::text AS id,
              u.full_name,
              u.email,
              u.created_at
       FROM auth.users u
       WHERE u.id IN (
         SELECT DISTINCT p.patient_id
         FROM public.legacy_prescriptions_v1 p
         WHERE p.professional_tenant_id = $1::uuid
           AND p.attribution_status = 'attributed'::public.clinical_attribution_status
       )
       ORDER BY u.created_at DESC
       LIMIT 200`,
      [ac.tenantId],
    );
    ctx.response.body = { patients: result.rows };
  } catch (e) {
    console.error("[clinical] pharmacy-patients list error:", e);
    ctx.response.status = 500;
    ctx.response.body = { error: "Failed to load patients" };
  }
});

/** GET /api/clinical/pharmacy-patients/:patientId — one patient if linked to workspace via prescriptions. */
router.get("/api/clinical/pharmacy-patients/:patientId", async (ctx) => {
  const user = ctx.state.user as JwtUser | undefined;
  if (!user?.id) {
    ctx.response.status = 401;
    ctx.response.body = { error: "Unauthorized" };
    return;
  }
  if (!isPharmacyProfessionalRole(roleLower(ctx))) {
    ctx.response.status = 403;
    ctx.response.body = {
      error: "Only pharmacy staff can view pharmacy patient details",
    };
    return;
  }
  const ac = requireActiveContext(ctx);
  if (!ac) return;

  const patientId = parseUuid(ctx.params.patientId);
  if (!patientId) {
    ctx.response.status = 400;
    ctx.response.body = { error: "Invalid patient id" };
    return;
  }

  try {
    const result = await postgresService.query(
      `SELECT u.id::text AS id,
              u.full_name,
              u.email,
              u.created_at
       FROM auth.users u
       WHERE u.id = $2::uuid
         AND EXISTS (
           SELECT 1 FROM public.legacy_prescriptions_v1 p
           WHERE p.patient_id = u.id
             AND p.professional_tenant_id = $1::uuid
             AND p.attribution_status = 'attributed'::public.clinical_attribution_status
         )
       LIMIT 1`,
      [ac.tenantId, patientId],
    );
    if (!result.rows.length) {
      ctx.response.status = 404;
      ctx.response.body = { error: "Patient not found in this workspace" };
      return;
    }
    ctx.response.body = { patient: result.rows[0] };
  } catch (e) {
    console.error("[clinical] pharmacy-patient detail error:", e);
    ctx.response.status = 500;
    ctx.response.body = { error: "Failed to load patient" };
  }
});

/**
 * GET /api/clinical/bank-holidays?country=Luxembourg|France
 * Read-only list for scheduling UIs (Neon `public.bank_holidays`).
 */
router.get("/api/clinical/bank-holidays", async (ctx) => {
  const user = ctx.state.user as JwtUser | undefined;
  if (!user?.id) {
    ctx.response.status = 401;
    ctx.response.body = { error: "Unauthorized" };
    return;
  }

  const country = ctx.request.url.searchParams.get("country") || "";
  if (country !== "Luxembourg" && country !== "France") {
    ctx.response.status = 400;
    ctx.response.body = { error: "country must be Luxembourg or France" };
    return;
  }

  try {
    const result = await postgresService.query(
      `SELECT id::text AS id, country, holiday_name, holiday_date::text AS holiday_date,
              created_at, updated_at
       FROM public.bank_holidays
       WHERE country::text = $1
       ORDER BY holiday_date ASC`,
      [country],
    );
    ctx.response.body = { holidays: result.rows };
  } catch (e) {
    console.error("[clinical] bank-holidays list error:", e);
    ctx.response.status = 500;
    ctx.response.body = { error: "Failed to load bank holidays" };
  }
});

/**
 * GET /api/clinical/cabinet-planning/feed?from=ISO&to=ISO
 * Doctor + active workspace: attributed pending/confirmed consultations overlapping the range
 * (for cabinet / week calendar UIs such as react-big-calendar).
 */
router.get("/api/clinical/cabinet-planning/feed", async (ctx) => {
  const user = ctx.state.user as JwtUser | undefined;
  if (!user?.id) {
    ctx.response.status = 401;
    ctx.response.body = { error: "Unauthorized" };
    return;
  }
  if (roleLower(ctx) !== "doctor") {
    ctx.response.status = 403;
    ctx.response.body = { error: "Only doctors may load cabinet planning" };
    return;
  }
  const ac = requireActiveContext(ctx);
  if (!ac) return;

  const fromRaw = ctx.request.url.searchParams.get("from") || "";
  const toRaw = ctx.request.url.searchParams.get("to") || "";
  const from = new Date(fromRaw);
  const to = new Date(toRaw);
  if (
    Number.isNaN(from.getTime()) ||
    Number.isNaN(to.getTime()) ||
    from.getTime() >= to.getTime()
  ) {
    ctx.response.status = 400;
    ctx.response.body = {
      error: "from and to must be valid ISO-8601 datetimes with from < to",
    };
    return;
  }
  const maxMs = 120 * 24 * 60 * 60 * 1000;
  if (to.getTime() - from.getTime() > maxMs) {
    ctx.response.status = 400;
    ctx.response.body = { error: "Range too large (maximum 120 days)" };
    return;
  }

  try {
    const result = await postgresService.query(
      `SELECT t.id::text AS id,
              t.start_time, t.end_time, t.status::text AS status, t.reason,
              dp.full_name AS patient_full_name
       FROM public.teleconsultations t
       INNER JOIN auth.users dp ON dp.id = t.patient_id
       WHERE t.doctor_id = $1::uuid
         AND t.start_time < $3::timestamptz
         AND t.end_time > $2::timestamptz
         AND t.status IN (
           'pending'::teleconsultation_status,
           'confirmed'::teleconsultation_status
         )
         AND t.professional_tenant_id = $4::uuid
         AND t.attribution_status = 'attributed'::public.clinical_attribution_status
       ORDER BY t.start_time ASC`,
      [user.id, from.toISOString(), to.toISOString(), ac.tenantId],
    );
    const events = (result.rows as Record<string, unknown>[]).map((r) => {
      const kind = appointmentKindFromReason(r.reason);
      const pn = String(r.patient_full_name ?? "Patient").trim() || "Patient";
      const kindLabel = kind === "in-person" ? "In-person" : "Teleconsultation";
      return {
        id: String(r.id),
        resource_type: "consultation",
        title: `${pn} — ${kindLabel}`,
        start: new Date(r.start_time as string).toISOString(),
        end: new Date(r.end_time as string).toISOString(),
        status: String(r.status ?? ""),
        patient_name: pn,
        appointment_kind: kind,
      };
    });
    ctx.response.body = { events };
  } catch (e) {
    console.error("[clinical] cabinet-planning feed error:", e);
    ctx.response.status = 500;
    ctx.response.body = { error: "Failed to load cabinet planning feed" };
  }
});

/**
 * GET /api/clinical/workspace-doctors
 * Doctors in the active professional tenant (for pharmacy management calendars, etc.).
 */
router.get("/api/clinical/workspace-doctors", async (ctx) => {
  const user = ctx.state.user as JwtUser | undefined;
  if (!user?.id) {
    ctx.response.status = 401;
    ctx.response.body = { error: "Unauthorized" };
    return;
  }
  const role = roleLower(ctx);
  if (!isDoctorProfessionalRole(role) && !isPharmacyProfessionalRole(role)) {
    ctx.response.status = 403;
    ctx.response.body = { error: "Not allowed to list workspace doctors" };
    return;
  }
  const ac = requireActiveContext(ctx);
  if (!ac) return;

  try {
    const result = await postgresService.query(
      `SELECT DISTINCT u.id::text AS id, u.full_name
       FROM auth.users u
       INNER JOIN public.user_tenants ut ON ut.user_id = u.id
       WHERE ut.tenant_id = $1::uuid
         AND LOWER(TRIM(COALESCE(u.role::text, ''))) = 'doctor'
       ORDER BY u.full_name ASC NULLS LAST`,
      [ac.tenantId],
    );
    ctx.response.body = { doctors: result.rows };
  } catch (e) {
    console.error("[clinical] workspace-doctors list error:", e);
    ctx.response.status = 500;
    ctx.response.body = { error: "Failed to load workspace doctors" };
  }
});

/**
 * GET /api/clinical/doctor-home — doctor + active workspace.
 * Aggregates dashboard stats, recent connected patients, and activity feed rows (no Supabase client on the frontend).
 */
router.get("/api/clinical/doctor-home", async (ctx: Context) => {
  const user = ctx.state.user as JwtUser | undefined;
  if (!user?.id) {
    ctx.response.status = 401;
    ctx.response.body = { error: "Unauthorized" };
    return;
  }
  if (roleLower(ctx) !== "doctor") {
    ctx.response.status = 403;
    ctx.response.body = { error: "Only doctors can load this resource" };
    return;
  }
  const ac = requireActiveContext(ctx);
  if (!ac) return;

  const doctorId = user.id;
  const tenantId = ac.tenantId;

  const now = new Date();
  const oneMonthAgo = new Date(
    now.getFullYear(),
    now.getMonth() - 1,
    now.getDate(),
  );
  const twoMonthsAgo = new Date(
    now.getFullYear(),
    now.getMonth() - 2,
    now.getDate(),
  );

  try {
    const [
      patientsRes,
      teleRes,
      rxRes,
      lastMonthRes,
      prevMonthRes,
      recentRes,
    ] = await Promise.all([
      postgresService.query(
        `SELECT COUNT(*)::int AS n FROM public.doctor_patient_connections c
         WHERE c.doctor_id = $1::uuid AND c.status = 'accepted'${TENANT_SCOPE("c", 2)}`,
        [doctorId, tenantId],
      ),
      postgresService.query(
        `SELECT COUNT(*)::int AS n FROM public.teleconsultations t
         WHERE t.doctor_id = $1::uuid AND t.status::text IN ('pending','confirmed')${TENANT_SCOPE("t", 2)}`,
        [doctorId, tenantId],
      ),
      postgresService.query(
        `SELECT COUNT(*)::int AS n FROM public.legacy_prescriptions_v1 p
         WHERE p.doctor_id = $1::uuid${TENANT_SCOPE("p", 2)}`,
        [doctorId, tenantId],
      ),
      postgresService.query(
        `SELECT COUNT(*)::int AS n FROM public.doctor_patient_connections c
         WHERE c.doctor_id = $1::uuid AND c.status = 'accepted'
           AND c.created_at >= $3::timestamptz AND c.created_at < $4::timestamptz${TENANT_SCOPE("c", 2)}`,
        [doctorId, tenantId, oneMonthAgo.toISOString(), now.toISOString()],
      ),
      postgresService.query(
        `SELECT COUNT(*)::int AS n FROM public.doctor_patient_connections c
         WHERE c.doctor_id = $1::uuid AND c.status = 'accepted'
           AND c.created_at >= $3::timestamptz AND c.created_at < $4::timestamptz${TENANT_SCOPE("c", 2)}`,
        [doctorId, tenantId, twoMonthsAgo.toISOString(), oneMonthAgo.toISOString()],
      ),
      postgresService.query(
        `SELECT pat.id AS id, pat.full_name AS full_name, c.created_at AS created_at
         FROM public.doctor_patient_connections c
         INNER JOIN auth.users pat ON pat.id = c.patient_id
         WHERE c.doctor_id = $1::uuid AND c.status = 'accepted'${TENANT_SCOPE("c", 2)}
         ORDER BY c.created_at DESC
         LIMIT 12`,
        [doctorId, tenantId],
      ),
    ]);

    const patientsCount = (patientsRes.rows[0] as { n?: number })?.n ?? 0;
    const teleCount = (teleRes.rows[0] as { n?: number })?.n ?? 0;
    const rxCount = (rxRes.rows[0] as { n?: number })?.n ?? 0;
    const lastMonthCount = (lastMonthRes.rows[0] as { n?: number })?.n ?? 0;
    const previousMonthCount = (prevMonthRes.rows[0] as { n?: number })?.n ?? 0;

    const percentChange = previousMonthCount
      ? Number(
        (((lastMonthCount - previousMonthCount) / previousMonthCount) * 100).toFixed(1),
      )
      : 0;

    const recent_patients = (recentRes.rows as Record<string, unknown>[]).map(
      (row) => ({
        id: String(row.id),
        full_name: (row.full_name as string) ?? "Patient",
        avatar_url: null as string | null,
        created_at: row.created_at
          ? new Date(row.created_at as string).toISOString()
          : new Date().toISOString(),
      }),
    );

    let activities: Record<string, unknown>[] = [];
    try {
      const actRes = await postgresService.query(
        `SELECT a.id, a.type, a.title, a.description,
                a.created_at AS ts,
                a.read, a.meta, a.created_at
         FROM public.activities a
         WHERE a.user_id = $1::uuid
         ORDER BY a.created_at DESC
         LIMIT 12`,
        [doctorId],
      );
      activities = actRes.rows.map((row) => {
        let metaObj: Record<string, unknown> = {};
        const rawMeta = row.meta;
        if (rawMeta != null && typeof rawMeta === "object" && !Array.isArray(rawMeta)) {
          metaObj = rawMeta as Record<string, unknown>;
        } else if (typeof rawMeta === "string") {
          try {
            const parsed = JSON.parse(rawMeta) as unknown;
            if (parsed && typeof parsed === "object" && !Array.isArray(parsed)) {
              metaObj = parsed as Record<string, unknown>;
            }
          } catch {
            /* ignore */
          }
        }
        return {
          id: String(row.id),
          type: String(row.type ?? "system_alert"),
          title: String(row.title ?? ""),
          description: (row.description as string) ?? "",
          timestamp: row.ts
            ? new Date(row.ts as string).toISOString()
            : new Date().toISOString(),
          read: Boolean(row.read),
          metadata: metaObj,
        };
      });
    } catch (actErr) {
      console.warn(
        "[clinical] doctor-home: activities unavailable:",
        actErr instanceof Error ? actErr.message : actErr,
      );
      activities = [];
    }

    ctx.response.body = {
      stats: {
        total_patients: patientsCount,
        active_teleconsultations: teleCount,
        active_consultations: 0,
        active_prescriptions: rxCount,
        percent_change: percentChange,
      },
      recent_patients,
      activities,
    };
  } catch (e) {
    console.error("[clinical] doctor-home error:", e);
    ctx.response.status = 500;
    ctx.response.body = { error: "Failed to load doctor home" };
  }
});

/** SQL fragment: rows visible for teleconsultation vs in-person calendars (legacy OR logic). */
function doctorAvailabilityTypePredicate(
  alias: string,
  filterType: string,
): string {
  if (filterType === "in-person") {
    return `(${alias}.appointment_type IS NULL OR ${alias}.appointment_type = 'both' OR ${alias}.appointment_type = 'in-person')`;
  }
  return `(${alias}.appointment_type IS NULL OR ${alias}.appointment_type = 'both' OR ${alias}.appointment_type = 'teleconsultation')`;
}

/** Mirrors frontend `teleconsultationMatchesAppointmentType` for calendar busy-slot filtering. */
function teleconsultationReasonMatchesAppointmentType(
  reason: unknown,
  appointmentType: "teleconsultation" | "in-person",
): boolean {
  const r = typeof reason === "string" ? reason.trim() : "";
  const m = r.match(/^\[appointment:(teleconsultation|in-person)\]\s*/i);
  if (m) {
    const tag = m[1]?.toLowerCase();
    if (appointmentType === "teleconsultation") return tag === "teleconsultation";
    return tag === "in-person";
  }
  if (appointmentType === "teleconsultation") return true;
  return /in.person|in-person/i.test(r);
}

function appointmentKindFromReason(reason: unknown): "teleconsultation" | "in-person" {
  const r = typeof reason === "string" ? reason.trim() : "";
  const m = r.match(/^\[appointment:(teleconsultation|in-person)\]\s*/i);
  if (m) {
    return m[1]?.toLowerCase() === "in-person" ? "in-person" : "teleconsultation";
  }
  if (/in.person|in-person/i.test(r)) return "in-person";
  return "teleconsultation";
}

/** Reject bookings only after the selected 15-minute cell has fully ended. */
function assertConsultationBookingLeadTime(start: Date): string | null {
  return consultationBookingLeadTimeError(start);
}

function mapDoctorAvailabilityRow(
  row: Record<string, unknown>,
): Record<string, unknown> {
  return {
    id: String(row.id),
    doctor_id: String(row.doctor_id),
    // Slice 9g — surface the workplace this row belongs to so the
    // Workplaces UI can scope its weekly schedule per workplace.
    // Legacy rows have tenant_id = NULL until a backfill assigns
    // them; we send `null` through faithfully.
    tenant_id: row.tenant_id ? String(row.tenant_id) : null,
    day_of_week: Number(row.day_of_week),
    start_time: row.start_time ?? null,
    end_time: row.end_time ?? null,
    additional_time_slots: row.additional_time_slots ?? null,
    is_available: Boolean(row.is_available),
    appointment_type: row.appointment_type ?? null,
    created_at: row.created_at
      ? new Date(row.created_at as string).toISOString()
      : new Date().toISOString(),
    updated_at: row.updated_at
      ? new Date(row.updated_at as string).toISOString()
      : new Date().toISOString(),
  };
}

/**
 * Slice 9g — confirm the doctor is an active member of `tenantId`
 * before letting them write availability against that workplace.
 * Returns null when the membership exists, otherwise an HTTP-style
 * `{ status, message }` the caller can echo to the client.
 *
 * `personal_health` tenants are always allowed (every authenticated
 * user owns one) so the helper is robust against legacy callers that
 * may pass the personal tenant id explicitly.
 */
async function assertDoctorMemberOfTenant(
  doctorId: string,
  tenantId: string,
): Promise<{ status: number; message: string } | null> {
  const r = await postgresService.query(
    `SELECT 1
     FROM public.user_tenants
     WHERE user_id = $1::uuid
       AND tenant_id = $2::uuid
       AND is_active = true
       AND status = 'active'
     LIMIT 1`,
    [doctorId, tenantId],
  );
  if (r.rows.length) return null;
  return {
    status: 403,
    message: "You are not a member of that workplace",
  };
}

function isMissingDoctorAvailabilityTable(error: unknown): boolean {
  if (!error || typeof error !== "object") return false;
  const fields = (error as { fields?: { code?: unknown; message?: unknown } }).fields;
  const code = typeof fields?.code === "string" ? fields.code : "";
  const message = typeof fields?.message === "string" ? fields.message : "";
  return (
    code === "42P01" &&
    message.toLowerCase().includes("doctor_availability")
  );
}

let ensureDoctorAvailabilitySchemaPromise: Promise<void> | null = null;
async function ensureDoctorAvailabilitySchema(): Promise<void> {
  if (!ensureDoctorAvailabilitySchemaPromise) {
    ensureDoctorAvailabilitySchemaPromise = (async () => {
      await postgresService.query(
        `CREATE TABLE IF NOT EXISTS public.doctor_availability (
           id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
           doctor_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
           day_of_week INTEGER NOT NULL CHECK (day_of_week >= 0 AND day_of_week <= 6),
           start_time TEXT,
           end_time TEXT,
           additional_time_slots JSONB,
           is_available BOOLEAN NOT NULL DEFAULT false,
           appointment_type TEXT,
           created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
           updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
         )`,
      );
      await postgresService.query(
        `CREATE INDEX IF NOT EXISTS doctor_availability_doctor_id_idx
         ON public.doctor_availability (doctor_id)`,
      );
      // Slice 9g — mirror migration_050 so fresh test/dev databases
      // pick up the tenant_id column without needing the migration
      // runner. Production goes through `migration_050_doctor_availability_tenant_id.sql`
      // — this is a safety net, idempotent.
      await postgresService.query(
        `ALTER TABLE public.doctor_availability
           ADD COLUMN IF NOT EXISTS tenant_id UUID NULL
             REFERENCES public.tenants(id) ON DELETE CASCADE`,
      );
      await postgresService.query(
        `CREATE INDEX IF NOT EXISTS doctor_availability_tenant_id_idx
           ON public.doctor_availability (tenant_id)`,
      );
      await postgresService.query(
        `CREATE INDEX IF NOT EXISTS doctor_availability_doctor_tenant_idx
           ON public.doctor_availability (doctor_id, tenant_id)`,
      );
    })().catch((e) => {
      ensureDoctorAvailabilitySchemaPromise = null;
      throw e;
    });
  }
  await ensureDoctorAvailabilitySchemaPromise;
}

/**
 * GET /api/clinical/doctor-availability?doctor_id=&appointment_type=
 * Any authenticated user may read a doctor's availability (booking UIs).
 * Optional doctor_id defaults to the current user.
 */
router.get("/api/clinical/doctor-availability", async (ctx: Context) => {
  const user = ctx.state.user as JwtUser | undefined;
  if (!user?.id) {
    ctx.response.status = 401;
    ctx.response.body = { error: "Unauthorized" };
    return;
  }

  const qpDoctor = ctx.request.url.searchParams.get("doctor_id");
  const targetDoctorId = parseUuid(qpDoctor) ?? user.id;
  if (targetDoctorId !== user.id && roleLower(ctx) === "doctor") {
    ctx.response.status = 403;
    ctx.response.body = { error: "Doctors may only read their own availability here" };
    return;
  }

  const aptRaw = (ctx.request.url.searchParams.get("appointment_type") ||
    "teleconsultation").toLowerCase();
  // Slice 9g — optional `tenant_id` filter scopes the response to a
  // single workplace. Omitting it preserves the legacy behavior the
  // booking surface relies on (returns rows from every workplace,
  // including legacy tenant_id=NULL ones).
  const qpTenant = ctx.request.url.searchParams.get("tenant_id");
  const tenantFilter = parseUuid(qpTenant);

  try {
    await ensureDoctorAvailabilitySchema();
    const pred = aptRaw === "both"
      ? `(a.appointment_type IS NULL OR a.appointment_type = 'both' OR a.appointment_type = 'in-person' OR a.appointment_type = 'teleconsultation')`
      : doctorAvailabilityTypePredicate(
        "a",
        aptRaw === "in-person" ? "in-person" : "teleconsultation",
      );
    const result = await postgresService.query(
      `SELECT a.* FROM public.doctor_availability a
       WHERE a.doctor_id = $1::uuid AND ${pred}
         AND ($2::uuid IS NULL OR a.tenant_id = $2::uuid)
       ORDER BY a.day_of_week ASC`,
      [targetDoctorId, tenantFilter],
    );
    ctx.response.body = {
      availability: result.rows.map((r) =>
        mapDoctorAvailabilityRow(r as Record<string, unknown>)
      ),
    };
  } catch (e) {
    if (isMissingDoctorAvailabilityTable(e)) {
      console.warn(
        "[clinical] doctor-availability table missing; returning empty availability list",
      );
      ctx.response.status = 200;
      ctx.response.body = { availability: [] };
      return;
    }
    console.error("[clinical] doctor-availability list error:", e);
    ctx.response.status = 500;
    ctx.response.body = { error: "Failed to load availability" };
  }
});

/**
 * GET /api/clinical/patient/doctor-busy-slots?doctor_id=&appointment_type=
 * Patient-only: booked/pending intervals for a connected doctor in the same workspace
 * as the accepted connection (no patient-identifying fields).
 */
router.get("/api/clinical/patient/doctor-busy-slots", async (ctx: Context) => {
  const user = ctx.state.user as JwtUser | undefined;
  if (!user?.id) {
    ctx.response.status = 401;
    ctx.response.body = { error: "Unauthorized" };
    return;
  }
  if (roleLower(ctx) !== "patient") {
    ctx.response.status = 403;
    ctx.response.body = { error: "Only patients can use this endpoint" };
    return;
  }

  const doctorId = parseUuid(ctx.request.url.searchParams.get("doctor_id"));
  if (!doctorId) {
    ctx.response.status = 400;
    ctx.response.body = { error: "doctor_id is required" };
    return;
  }

  const aptRaw = (ctx.request.url.searchParams.get("appointment_type") ||
    "teleconsultation").toLowerCase();
  const isCombined = aptRaw === "both";
  const filterType: "teleconsultation" | "in-person" = aptRaw === "in-person"
    ? "in-person"
    : "teleconsultation";

  try {
    const conn = await postgresService.query(
      `SELECT professional_tenant_id
       FROM public.doctor_patient_connections
       WHERE patient_id = $1::uuid AND doctor_id = $2::uuid
         AND status = 'accepted'::connection_status
       LIMIT 1`,
      [user.id, doctorId],
    );
    if (!conn.rows.length) {
      ctx.response.status = 403;
      ctx.response.body = { error: "No accepted connection with this doctor" };
      return;
    }
    const tenantId = (conn.rows[0] as { professional_tenant_id?: unknown })
      .professional_tenant_id as string | null;

    const result = await postgresService.query(
      `SELECT t.id, t.start_time, t.end_time, t.reason
       FROM public.teleconsultations t
       WHERE t.doctor_id = $1::uuid
         AND t.status IN (
           'pending'::teleconsultation_status,
           'confirmed'::teleconsultation_status
         )
         AND (
           ($2::uuid IS NULL AND t.professional_tenant_id IS NULL)
           OR (
             t.professional_tenant_id = $2::uuid
             AND t.attribution_status = 'attributed'::public.clinical_attribution_status
           )
         )
       ORDER BY t.start_time ASC`,
      [doctorId, tenantId],
    );

    const slots = (result.rows as Record<string, unknown>[])
      .filter((row) =>
        isCombined ||
        teleconsultationReasonMatchesAppointmentType(row.reason, filterType)
      )
      .map((row) => ({
        id: String(row.id),
        start_time: new Date(row.start_time as string).toISOString(),
        end_time: new Date(row.end_time as string).toISOString(),
        appointment_kind: appointmentKindFromReason(row.reason),
      }));

    ctx.response.body = { slots };
  } catch (e) {
    console.error("[clinical] patient doctor-busy-slots error:", e);
    ctx.response.status = 500;
    ctx.response.body = { error: "Failed to load calendar" };
  }
});

/**
 * POST /api/clinical/patient/consultation-bookings
 * Patient requests a teleconsultation or in-person visit (pending until the practice confirms).
 */
router.post("/api/clinical/patient/consultation-bookings", async (ctx: Context) => {
  const user = ctx.state.user as JwtUser | undefined;
  if (!user?.id) {
    ctx.response.status = 401;
    ctx.response.body = { error: "Unauthorized" };
    return;
  }
  if (roleLower(ctx) !== "patient") {
    ctx.response.status = 403;
    ctx.response.body = { error: "Only patients can use this endpoint" };
    return;
  }

  const raw = await readJson(ctx);
  if (raw === null) return;

  const doctorId = parseUuid(raw.doctor_id);
  const startRaw = typeof raw.start_time === "string" ? raw.start_time : "";
  const endRaw = typeof raw.end_time === "string" ? raw.end_time : "";
  const title = typeof raw.title === "string" ? raw.title.trim() : "";
  const detail = typeof raw.reason === "string" ? raw.reason.trim() : "";
  const durationNum = typeof raw.duration_minutes === "number"
    ? raw.duration_minutes
    : Number(raw.duration_minutes);
  const duration = Number.isFinite(durationNum)
    ? Math.min(120, Math.max(10, Math.floor(durationNum)))
    : 30;
  const reminderRaw = typeof raw.reminder === "string" ? raw.reminder.trim() : "none";
  const aptRaw = typeof raw.appointment_type === "string"
    ? raw.appointment_type.toLowerCase()
    : "teleconsultation";
  const appointmentType: "teleconsultation" | "in-person" = aptRaw === "in-person"
    ? "in-person"
    : "teleconsultation";

  if (!doctorId || !startRaw || !endRaw) {
    ctx.response.status = 400;
    ctx.response.body = {
      error:
        "doctor_id, start_time, and end_time (ISO 8601) are required",
    };
    return;
  }
  if (title.length < 3) {
    ctx.response.status = 400;
    ctx.response.body = { error: "title must be at least 3 characters" };
    return;
  }
  if (detail.length < 5) {
    ctx.response.status = 400;
    ctx.response.body = { error: "reason must be at least 5 characters" };
    return;
  }

  const start = new Date(startRaw);
  const end = new Date(endRaw);
  if (Number.isNaN(start.getTime()) || Number.isNaN(end.getTime())) {
    ctx.response.status = 400;
    ctx.response.body = { error: "Invalid start_time or end_time" };
    return;
  }
  if (end <= start) {
    ctx.response.status = 400;
    ctx.response.body = { error: "end_time must be after start_time" };
    return;
  }

  const leadErrPatient = assertConsultationBookingLeadTime(start);
  if (leadErrPatient) {
    ctx.response.status = 400;
    ctx.response.body = { error: leadErrPatient };
    return;
  }

  const reminderLabel =
    reminderRaw === "at_time"
      ? "At time of event"
      : reminderRaw === "5min"
      ? "5 minutes before"
      : reminderRaw === "15min"
      ? "15 minutes before"
      : reminderRaw === "30min"
      ? "30 minutes before"
      : reminderRaw === "1hour"
      ? "1 hour before"
      : reminderRaw === "2hours"
      ? "2 hours before"
      : reminderRaw === "12hours"
      ? "12 hours before"
      : reminderRaw === "1day"
      ? "1 day before"
      : reminderRaw === "1week"
      ? "1 week before"
      : "Don't remind me";

  const reasonText =
    `[appointment:${appointmentType}] ${title}\n\n${detail}\n\n— ${duration} min · reminder: ${reminderLabel}`;

  try {
    const sameDoctorActive = await postgresService.query(
      `SELECT 1 FROM public.teleconsultations t
       WHERE t.patient_id = $1::uuid
         AND t.doctor_id = $2::uuid
         AND t.status IN (
           'pending'::teleconsultation_status,
           'confirmed'::teleconsultation_status
         )
         AND t.end_time > NOW()
       LIMIT 1`,
      [user.id, doctorId],
    );
    if (sameDoctorActive.rows.length > 0) {
      ctx.response.status = 409;
      ctx.response.body = {
        error:
          "You already have an active or upcoming consultation with this doctor. Finish or cancel it before booking another visit with them.",
      };
      return;
    }

    const patientSlotOverlap = await postgresService.query(
      `SELECT 1 FROM public.teleconsultations t
       WHERE t.patient_id = $1::uuid
         AND t.status IN (
           'pending'::teleconsultation_status,
           'confirmed'::teleconsultation_status
         )
         AND t.start_time < $3::timestamptz
         AND t.end_time > $2::timestamptz
       LIMIT 1`,
      [user.id, start.toISOString(), end.toISOString()],
    );
    if (patientSlotOverlap.rows.length > 0) {
      ctx.response.status = 409;
      ctx.response.body = {
        error:
          "That time overlaps another consultation you already have scheduled (including with another doctor).",
      };
      return;
    }

    const conn = await postgresService.query(
      `SELECT professional_tenant_id
       FROM public.doctor_patient_connections
       WHERE patient_id = $1::uuid AND doctor_id = $2::uuid
         AND status = 'accepted'::connection_status
       LIMIT 1`,
      [user.id, doctorId],
    );
    if (!conn.rows.length) {
      ctx.response.status = 403;
      ctx.response.body = { error: "No accepted connection with this doctor" };
      return;
    }
    const tenantId = (conn.rows[0] as { professional_tenant_id?: unknown })
      .professional_tenant_id as string | null;

    const overlap = await postgresService.query(
      `SELECT 1 FROM public.teleconsultations t
       WHERE t.doctor_id = $1::uuid
         AND t.status IN (
           'pending'::teleconsultation_status,
           'confirmed'::teleconsultation_status
         )
         AND t.start_time < $3::timestamptz AND t.end_time > $2::timestamptz
         AND (
           ($4::uuid IS NULL AND t.professional_tenant_id IS NULL)
           OR (
             t.professional_tenant_id = $4::uuid
             AND t.attribution_status = 'attributed'::public.clinical_attribution_status
           )
         )
       LIMIT 1`,
      [doctorId, start.toISOString(), end.toISOString(), tenantId],
    );
    if (overlap.rows.length > 0) {
      ctx.response.status = 409;
      ctx.response.body = { error: "That time slot is no longer available" };
      return;
    }

    // Slice 9c — cross-tenant booking guard: refuse the booking if the
    // doctor already has an active teleconsultation overlapping this
    // window in any *other* workplace too. The same-tenant check above
    // catches conflicts inside the active workspace; this catches the
    // multi-workplace case the legacy query intentionally excluded.
    const crossConflict = await assertNoBookingConflict({
      doctorId,
      proposedStart: start.toISOString(),
      proposedEnd: end.toISOString(),
    });
    if (crossConflict) {
      ctx.response.status = 409;
      ctx.response.body = {
        error:
          "The doctor already has an appointment that overlaps this time slot",
        conflict: crossConflict,
      };
      return;
    }

    const insert = await postgresService.query(
      `INSERT INTO public.teleconsultations
        (patient_id, doctor_id, start_time, end_time, status, reason, room_id,
         professional_tenant_id, created_by_membership_id, attribution_status)
       VALUES ($1::uuid, $2::uuid, $3::timestamptz, $4::timestamptz,
         'pending'::teleconsultation_status, $5, NULL, $6::uuid, NULL,
         CASE WHEN $6::uuid IS NOT NULL
           THEN 'attributed'::public.clinical_attribution_status
           ELSE 'legacy_pending'::public.clinical_attribution_status
         END)
       RETURNING *`,
      [
        user.id,
        doctorId,
        start.toISOString(),
        end.toISOString(),
        reasonText,
        tenantId,
      ],
    );

    const row = insert.rows[0] as Record<string, unknown>;
    const issued = await postgresService.query(
      `SELECT t.*,
        dp.id AS patient_user_id, dp.full_name AS patient_full_name, dp.email AS patient_email,
        dd.id AS doctor_user_id, dd.full_name AS doctor_full_name, dd.email AS doctor_email,
        prof_t.name AS issued_by_workspace_name,
        prof_t.visit_address_line AS practice_visit_address_line,
        prof_t.visit_lat AS practice_visit_lat,
        prof_t.visit_lng AS practice_visit_lng
       FROM public.teleconsultations t
       INNER JOIN auth.users dp ON dp.id = t.patient_id
       INNER JOIN auth.users dd ON dd.id = t.doctor_id
       LEFT JOIN public.tenants prof_t ON prof_t.id = t.professional_tenant_id
       WHERE t.id = $1::uuid`,
      [row.id],
    );

    const mappedPatient = mapTeleconsultationRows(issued.rows, {
      forPatient: true,
    })[0] as Record<string, unknown>;
    const patientName =
      typeof issued.rows[0] === "object" && issued.rows[0] != null
        ? String(
          (issued.rows[0] as Record<string, unknown>).patient_full_name ??
            "Patient",
        )
        : "Patient";
    void notifyDoctorConsultationRequestPending({
      doctorId,
      patientId: user.id,
      patientName,
      teleconsultationId: String(row.id),
      appointmentKind: appointmentType,
    });

    ctx.response.status = 201;
    ctx.response.body = {
      consultation: mappedPatient,
    };
  } catch (e) {
    console.error("[clinical] patient consultation-bookings error:", e);
    ctx.response.status = 500;
    ctx.response.body = { error: "Failed to create booking request" };
  }
});

/**
 * PUT /api/clinical/doctor-availability — upsert one day (doctor only, own rows).
 */
router.put("/api/clinical/doctor-availability", async (ctx: Context) => {
  const user = ctx.state.user as JwtUser | undefined;
  if (!user?.id) {
    ctx.response.status = 401;
    ctx.response.body = { error: "Unauthorized" };
    return;
  }
  if (roleLower(ctx) !== "doctor") {
    ctx.response.status = 403;
    ctx.response.body = { error: "Only doctors can update availability" };
    return;
  }

  const raw = await readJson(ctx);
  if (raw === null) return;

  const dayOfWeek = typeof raw.day_of_week === "number"
    ? raw.day_of_week
    : Number(raw.day_of_week);
  if (!Number.isInteger(dayOfWeek) || dayOfWeek < 0 || dayOfWeek > 6) {
    ctx.response.status = 400;
    ctx.response.body = { error: "day_of_week must be 0–6" };
    return;
  }

  const appointmentType = typeof raw.appointment_type === "string" &&
      raw.appointment_type.length > 0
    ? raw.appointment_type
    : "teleconsultation";
  const startTime = typeof raw.start_time === "string" ? raw.start_time : "09:00";
  const endTime = typeof raw.end_time === "string" ? raw.end_time : "17:00";
  const isAvailable = Boolean(raw.is_available);
  const additional = raw.additional_time_slots;
  let additionalJson: string | null = null;
  if (additional != null) {
    try {
      additionalJson = JSON.stringify(additional);
    } catch {
      ctx.response.status = 400;
      ctx.response.body = { error: "Invalid additional_time_slots" };
      return;
    }
  }

  const idRaw = typeof raw.id === "string" ? raw.id.trim() : "";
  const existingId = UUID_RE.test(idRaw) ? idRaw : null;

  // Slice 9g — `tenant_id` is the workplace this row belongs to. It's
  // optional for backward compat (legacy callers that don't yet know
  // about workplaces), but when supplied we verify the doctor is an
  // active member of that tenant before writing — a doctor must not
  // be able to publish availability against a workplace they don't
  // belong to.
  const tenantIdRaw = typeof raw.tenant_id === "string"
    ? raw.tenant_id.trim()
    : "";
  const tenantId = UUID_RE.test(tenantIdRaw) ? tenantIdRaw : null;

  if (tenantId) {
    const guard = await assertDoctorMemberOfTenant(user.id, tenantId);
    if (guard) {
      ctx.response.status = guard.status;
      ctx.response.body = { error: guard.message };
      return;
    }
  }

  try {
    await ensureDoctorAvailabilitySchema();

    // Slice 9c — refuse cross-tenant overlap when publishing an active
    // availability slot. We skip the guard for is_available=false rows
    // because they don't claim any of the doctor's time.
    if (isAvailable) {
      const conflict = await assertNoAvailabilityConflict({
        doctorId: user.id,
        slot: { dayOfWeek, startTime, endTime },
        excludeRowId: existingId,
      });
      if (conflict) {
        ctx.response.status = 409;
        ctx.response.body = {
          error:
            "This availability overlaps with another workplace's slot for the same day",
          conflict,
        };
        return;
      }
    }

    if (existingId) {
      // When tenant_id is provided we keep it on the row; otherwise we
      // leave the existing tenant_id alone (COALESCE on the existing
      // column value), so callers that don't pass tenant_id don't
      // accidentally NULL it out.
      const upd = await postgresService.query(
        `UPDATE public.doctor_availability
         SET is_available = $3,
             start_time = $4,
             end_time = $5,
             additional_time_slots = $6::jsonb,
             appointment_type = $7,
             tenant_id = COALESCE($8::uuid, tenant_id),
             updated_at = now()
         WHERE id = $1::uuid AND doctor_id = $2::uuid
         RETURNING *`,
        [
          existingId,
          user.id,
          isAvailable,
          startTime,
          endTime,
          additionalJson,
          appointmentType,
          tenantId,
        ],
      );
      if (!upd.rows.length) {
        ctx.response.status = 404;
        ctx.response.body = { error: "Availability row not found" };
        return;
      }
      ctx.response.body = {
        availability: mapDoctorAvailabilityRow(
          upd.rows[0] as Record<string, unknown>,
        ),
      };
      return;
    }

    // Find an existing row scoped to (doctor, day, type, tenant). The
    // tenant_id IS NOT DISTINCT FROM trick lets the same query handle
    // both the "no tenant_id" legacy case and the tenant-scoped case
    // without two code paths.
    const pred = doctorAvailabilityTypePredicate("a", appointmentType);
    const find = await postgresService.query(
      `SELECT a.id FROM public.doctor_availability a
       WHERE a.doctor_id = $1::uuid
         AND a.day_of_week = $2::int
         AND ${pred}
         AND a.tenant_id IS NOT DISTINCT FROM $3::uuid
       LIMIT 1`,
      [user.id, dayOfWeek, tenantId],
    );

    if (find.rows.length) {
      const rid = String((find.rows[0] as { id: string }).id);
      const upd = await postgresService.query(
        `UPDATE public.doctor_availability
         SET is_available = $3,
             start_time = $4,
             end_time = $5,
             additional_time_slots = $6::jsonb,
             appointment_type = $7,
             tenant_id = COALESCE($8::uuid, tenant_id),
             updated_at = now()
         WHERE id = $1::uuid AND doctor_id = $2::uuid
         RETURNING *`,
        [
          rid,
          user.id,
          isAvailable,
          startTime,
          endTime,
          additionalJson,
          appointmentType,
          tenantId,
        ],
      );
      ctx.response.body = {
        availability: mapDoctorAvailabilityRow(
          upd.rows[0] as Record<string, unknown>,
        ),
      };
      return;
    }

    const ins = await postgresService.query(
      `INSERT INTO public.doctor_availability (
         doctor_id, day_of_week, start_time, end_time,
         additional_time_slots, is_available, appointment_type, tenant_id
       ) VALUES ($1::uuid, $2::int, $3, $4, $5::jsonb, $6, $7, $8::uuid)
       RETURNING *`,
      [
        user.id,
        dayOfWeek,
        startTime,
        endTime,
        additionalJson,
        isAvailable,
        appointmentType,
        tenantId,
      ],
    );
    ctx.response.body = {
      availability: mapDoctorAvailabilityRow(
        ins.rows[0] as Record<string, unknown>,
      ),
    };
  } catch (e) {
    console.error("[clinical] doctor-availability put error:", e);
    ctx.response.status = 500;
    ctx.response.body = { error: "Failed to save availability" };
  }
});

/**
 * POST /api/clinical/doctor-availability/bulk-replace — replace all days for one appointment_type bucket (legacy delete + insert).
 */
router.post("/api/clinical/doctor-availability/bulk-replace", async (ctx: Context) => {
  const user = ctx.state.user as JwtUser | undefined;
  if (!user?.id) {
    ctx.response.status = 401;
    ctx.response.body = { error: "Unauthorized" };
    return;
  }
  if (roleLower(ctx) !== "doctor") {
    ctx.response.status = 403;
    ctx.response.body = { error: "Only doctors can update availability" };
    return;
  }

  const raw = await readJson(ctx);
  if (raw === null) return;

  const appointmentType = typeof raw.appointment_type === "string" &&
      raw.appointment_type.length > 0
    ? raw.appointment_type
    : "teleconsultation";
  const rows = raw.rows;
  if (!Array.isArray(rows) || rows.length === 0) {
    ctx.response.status = 400;
    ctx.response.body = { error: "rows array required" };
    return;
  }

  // Slice 9g — when `tenant_id` is supplied the bulk replace is scoped
  // to ONE workplace: only that workplace's rows are deleted before
  // re-insert. Other workplaces' schedules + legacy tenant_id=NULL
  // rows are untouched. Required for the new Workplaces UI which
  // saves a per-workplace weekly schedule.
  const tenantIdRaw = typeof raw.tenant_id === "string"
    ? raw.tenant_id.trim()
    : "";
  const tenantId = UUID_RE.test(tenantIdRaw) ? tenantIdRaw : null;

  if (tenantId) {
    const guard = await assertDoctorMemberOfTenant(user.id, tenantId);
    if (guard) {
      ctx.response.status = guard.status;
      ctx.response.body = { error: guard.message };
      return;
    }
  }

  try {
    await ensureDoctorAvailabilitySchema();

    // Slice 9g — also block bulk-replace if any row would conflict
    // with the doctor's existing availability in another workplace.
    // We only need to check rows the doctor wants to PUBLISH
    // (`is_available = true`) — non-published placeholders don't
    // claim any of the doctor's time. Self-conflicts within the
    // workplace being replaced are ignored because those rows are
    // about to be deleted anyway (cross-tenant guard scans by
    // doctor_id, but we don't actually have the row ids yet so
    // tenant_id-based exclusion is what we need).
    for (const r of rows as Record<string, unknown>[]) {
      const dow = typeof r.day_of_week === "number"
        ? r.day_of_week
        : Number(r.day_of_week);
      if (!Number.isInteger(dow) || dow < 0 || dow > 6) continue;
      if (!r.is_available) continue;
      const st = typeof r.start_time === "string" ? r.start_time : "09:00";
      const en = typeof r.end_time === "string" ? r.end_time : "17:00";
      const conflictRow = await postgresService.query(
        `SELECT a.id::text AS id, a.tenant_id::text AS tenant_id,
                a.day_of_week, a.start_time, a.end_time,
                t.name AS tenant_name
         FROM public.doctor_availability a
         LEFT JOIN public.tenants t ON t.id = a.tenant_id
         WHERE a.doctor_id = $1::uuid
           AND a.is_available = true
           AND a.day_of_week = $2::int
           AND a.tenant_id IS DISTINCT FROM $3::uuid
           AND a.start_time < $5::text
           AND a.end_time   > $4::text
         LIMIT 1`,
        [user.id, dow, tenantId, st, en],
      );
      if (conflictRow.rows.length) {
        const c = conflictRow.rows[0] as {
          id: string;
          tenant_id: string | null;
          day_of_week: number;
          start_time: string;
          end_time: string;
          tenant_name: string | null;
        };
        ctx.response.status = 409;
        ctx.response.body = {
          error:
            "This schedule overlaps with another workplace's availability for the same day",
          conflict: {
            rowId: c.id,
            tenantId: c.tenant_id,
            tenantName: c.tenant_name,
            dayOfWeek: c.day_of_week,
            startTime: c.start_time,
            endTime: c.end_time,
          },
        };
        return;
      }
    }

    await postgresService.query(
      `DELETE FROM public.doctor_availability
       WHERE doctor_id = $1::uuid
         AND (appointment_type IS NULL OR appointment_type = $2::text)
         AND tenant_id IS NOT DISTINCT FROM $3::uuid`,
      [user.id, appointmentType, tenantId],
    );

    const out: Record<string, unknown>[] = [];
    for (const r of rows as Record<string, unknown>[]) {
      const dow = typeof r.day_of_week === "number"
        ? r.day_of_week
        : Number(r.day_of_week);
      if (!Number.isInteger(dow) || dow < 0 || dow > 6) continue;
      const st = typeof r.start_time === "string" ? r.start_time : "09:00";
      const en = typeof r.end_time === "string" ? r.end_time : "17:00";
      const avail = Boolean(r.is_available);
      let addJson: string | null = null;
      if (r.additional_time_slots != null) {
        addJson = JSON.stringify(r.additional_time_slots);
      }
      const ins = await postgresService.query(
        `INSERT INTO public.doctor_availability (
           doctor_id, day_of_week, start_time, end_time,
           additional_time_slots, is_available, appointment_type, tenant_id
         ) VALUES ($1::uuid, $2::int, $3, $4, $5::jsonb, $6, $7, $8::uuid)
         RETURNING *`,
        [user.id, dow, st, en, addJson, avail, appointmentType, tenantId],
      );
      if (ins.rows[0]) {
        out.push(mapDoctorAvailabilityRow(ins.rows[0] as Record<string, unknown>));
      }
    }

    ctx.response.body = { availability: out };
  } catch (e) {
    console.error("[clinical] doctor-availability bulk-replace error:", e);
    ctx.response.status = 500;
    ctx.response.body = { error: "Failed to replace availability" };
  }
});

export const clinicalRoutes = router;
