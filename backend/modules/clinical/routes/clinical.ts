import { Context, Router } from "https://deno.land/x/oak@v12.6.1/mod.ts";
import type { ResolvedActiveContext } from "../../auth/types/activeContext.ts";
import { postgresService } from "../../../shared/services/postgresService.ts";
import {
  issueTeleconsultationJitsiAccess,
  mapJitsiAccessErrorToHttp,
} from "../services/teleconsultationJitsiAccessService.ts";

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

/** Option C Phase 4: workspace lists only see rows attributed to that tenant. */
const TENANT_SCOPE = (alias: string, paramIndex: number) =>
  ` AND ${alias}.professional_tenant_id = $${paramIndex}::uuid
    AND ${alias}.attribution_status = 'attributed'::public.clinical_attribution_status`;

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

async function readJson(
  ctx: Context,
): Promise<Record<string, unknown> | null> {
  try {
    const body = await ctx.request.body({ type: "json" }).value;
    if (body != null && typeof body === "object" && !Array.isArray(body)) {
      return body as Record<string, unknown>;
    }
    return {};
  } catch {
    ctx.response.status = 400;
    ctx.response.body = { error: "Invalid JSON body" };
    return null;
  }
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
        (SELECT COUNT(*)::int FROM public.prescriptions) AS prescriptions_count,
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

/** GET /api/prescriptions — filtered by JWT role (patient / doctor / pharmacist). */
router.get("/api/prescriptions", async (ctx) => {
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
         FROM public.prescriptions p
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
         FROM public.prescriptions p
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

    if (role === "pharmacist") {
      if (!activeContext?.tenantId) {
        ctx.response.status = 403;
        ctx.response.body = { error: "No active workspace context" };
        return;
      }
      const result = await postgresService.query(
        `SELECT p.*, doc.full_name AS doctor_full_name, pat.full_name AS patient_full_name
         FROM public.prescriptions p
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

/** POST /api/prescriptions — doctor; sets professional_tenant_id + created_by_membership_id. */
router.post("/api/prescriptions", async (ctx) => {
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
      `INSERT INTO public.prescriptions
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

/** PUT /api/prescriptions/:id — doctor; scoped to same workspace as row (or legacy NULL). */
router.put("/api/prescriptions/:id", async (ctx) => {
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
       FROM public.prescriptions AS p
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
      `UPDATE public.prescriptions AS p SET ${sets.join(", ")}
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

/** GET /api/prescriptions/:id — one row; same scope rules as list. */
router.get("/api/prescriptions/:id", async (ctx) => {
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
       FROM public.prescriptions p
       INNER JOIN auth.users doc ON doc.id = p.doctor_id
       INNER JOIN auth.users pat ON pat.id = p.patient_id
       WHERE p.id = $1::uuid`;

    const selectPatient =
      `SELECT p.*, doc.full_name AS doctor_full_name, pat.full_name AS patient_full_name,
          prof_t.name AS issued_by_workspace_name
       FROM public.prescriptions p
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

    if (role === "pharmacist") {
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

/** DELETE /api/prescriptions/:id — doctor; tenant-scoped (excludes cross-tenant rows). */
router.delete("/api/prescriptions/:id", async (ctx) => {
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
       FROM public.prescriptions AS p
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
      `DELETE FROM public.prescriptions AS p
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
        prof_t.name AS issued_by_workspace_name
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

    if (role === "pharmacist") {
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
        prof_t.name AS issued_by_workspace_name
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
  if (role !== "doctor" && role !== "pharmacist") {
    ctx.response.status = 403;
    ctx.response.body = {
      error: "Only doctors or pharmacists can create teleconsultations",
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
  if (role === "pharmacist") {
    const bodyDoctorId = parseUuid(raw.doctor_id);
    if (!bodyDoctorId) {
      ctx.response.status = 400;
      ctx.response.body = {
        error: "doctor_id is required when creating a teleconsultation as a pharmacist",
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
    ctx.response.status = 201;
    ctx.response.body = { consultation: mapTeleconsultationRows(result.rows)[0] };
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
        `SELECT t.id, t.professional_tenant_id, t.attribution_status::text AS attribution_status
         FROM public.teleconsultations AS t
         WHERE t.id = $1::uuid AND t.doctor_id = $2::uuid`,
        [id, user.id],
      );
      const trow = metaTc.rows[0] as
        | {
          professional_tenant_id?: unknown;
          attribution_status?: string;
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
      ctx.response.body = { consultation: mapTeleconsultationRows(result.rows)[0] };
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
          prof_t.name AS issued_by_workspace_name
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

function mapTeleconsultationRows(
  rows: Record<string, unknown>[],
  options?: { forPatient?: boolean },
): Record<string, unknown>[] {
  const iso = (v: unknown) =>
    v == null ? "" : new Date(v as string).toISOString();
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
        issued_by_workspace_name: row.issued_by_workspace_name ?? null,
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
      professional_tenant_id: row.professional_tenant_id ?? null,
      created_by_membership_id: row.created_by_membership_id ?? null,
      attribution_status: row.attribution_status ?? null,
      issued_by_workspace_name: row.issued_by_workspace_name ?? null,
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
      const result = await postgresService.query(
        `${base}
         WHERE c.doctor_id = $1::uuid
         ${TENANT_SCOPE("c", 2)}
         ORDER BY c.created_at DESC`,
        [user.id, ac.tenantId],
      );
      ctx.response.body = {
        connections: mapDoctorPatientConnectionRows(result.rows),
      };
      return;
    }

    if (role === "pharmacist") {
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
      result = await postgresService.query(
        `UPDATE public.doctor_patient_connections
         SET status = $1::connection_status, updated_at = NOW()
         WHERE id = $2::uuid AND doctor_id = $3::uuid AND status = 'pending'::connection_status
         RETURNING *`,
        [statusRaw, id, user.id],
      );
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

/** GET /api/clinical/pharmacy-dashboard-stats — pharmacist; workspace-scoped aggregates (Neon). */
router.get("/api/clinical/pharmacy-dashboard-stats", async (ctx) => {
  const user = ctx.state.user as JwtUser | undefined;
  if (!user?.id) {
    ctx.response.status = 401;
    ctx.response.body = { error: "Unauthorized" };
    return;
  }
  if (roleLower(ctx) !== "pharmacist") {
    ctx.response.status = 403;
    ctx.response.body = { error: "Only pharmacists can load pharmacy dashboard stats" };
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
         FROM public.prescriptions p
         WHERE p.professional_tenant_id = $1::uuid
           AND p.attribution_status = 'attributed'::public.clinical_attribution_status)
          AS total_patients,
        (SELECT COUNT(*)::int
         FROM public.prescriptions p
         WHERE p.professional_tenant_id = $1::uuid
           AND p.attribution_status = 'attributed'::public.clinical_attribution_status)
          AS total_prescriptions,
        (SELECT COUNT(*)::int
         FROM public.orders o
         WHERE LOWER(TRIM(COALESCE(o.status, ''))) = 'pending'
           AND EXISTS (
             SELECT 1 FROM public.prescriptions p
             WHERE p.patient_id = o.user_id
               AND p.professional_tenant_id = $1::uuid
               AND p.attribution_status = 'attributed'::public.clinical_attribution_status
           )) AS pending_orders,
        (SELECT COALESCE(SUM(o.total), 0)::float8
         FROM public.orders o
         WHERE LOWER(TRIM(COALESCE(o.status, ''))) = 'delivered'
           AND o.created_at >= $2::timestamptz
           AND EXISTS (
             SELECT 1 FROM public.prescriptions p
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
  if (roleLower(ctx) !== "pharmacist") {
    ctx.response.status = 403;
    ctx.response.body = { error: "Only pharmacists can list pharmacy patients" };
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
         FROM public.prescriptions p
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
  if (roleLower(ctx) !== "pharmacist") {
    ctx.response.status = 403;
    ctx.response.body = { error: "Only pharmacists can view pharmacy patient details" };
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
           SELECT 1 FROM public.prescriptions p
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
  if (role !== "doctor" && role !== "pharmacist") {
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
        `SELECT COUNT(*)::int AS n FROM public.prescriptions p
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

function mapDoctorAvailabilityRow(
  row: Record<string, unknown>,
): Record<string, unknown> {
  return {
    id: String(row.id),
    doctor_id: String(row.doctor_id),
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
  const filterType = aptRaw === "in-person" ? "in-person" : "teleconsultation";

  try {
    const pred = doctorAvailabilityTypePredicate("a", filterType);
    const result = await postgresService.query(
      `SELECT a.* FROM public.doctor_availability a
       WHERE a.doctor_id = $1::uuid AND ${pred}
       ORDER BY a.day_of_week ASC`,
      [targetDoctorId],
    );
    ctx.response.body = {
      availability: result.rows.map((r) =>
        mapDoctorAvailabilityRow(r as Record<string, unknown>)
      ),
    };
  } catch (e) {
    console.error("[clinical] doctor-availability list error:", e);
    ctx.response.status = 500;
    ctx.response.body = { error: "Failed to load availability" };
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

  try {
    if (existingId) {
      const upd = await postgresService.query(
        `UPDATE public.doctor_availability
         SET is_available = $3,
             start_time = $4,
             end_time = $5,
             additional_time_slots = $6::jsonb,
             appointment_type = $7,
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

    const pred = doctorAvailabilityTypePredicate("a", appointmentType);
    const find = await postgresService.query(
      `SELECT a.id FROM public.doctor_availability a
       WHERE a.doctor_id = $1::uuid AND a.day_of_week = $2::int AND ${pred}
       LIMIT 1`,
      [user.id, dayOfWeek],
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
         additional_time_slots, is_available, appointment_type
       ) VALUES ($1::uuid, $2::int, $3, $4, $5::jsonb, $6, $7)
       RETURNING *`,
      [
        user.id,
        dayOfWeek,
        startTime,
        endTime,
        additionalJson,
        isAvailable,
        appointmentType,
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

  try {
    await postgresService.query(
      `DELETE FROM public.doctor_availability
       WHERE doctor_id = $1::uuid
         AND (appointment_type IS NULL OR appointment_type = $2::text)`,
      [user.id, appointmentType],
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
           additional_time_slots, is_available, appointment_type
         ) VALUES ($1::uuid, $2::int, $3, $4, $5::jsonb, $6, $7)
         RETURNING *`,
        [user.id, dow, st, en, addJson, avail, appointmentType],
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
