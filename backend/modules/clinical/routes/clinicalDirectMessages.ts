/**
 * Direct 1:1 clinical messaging (doctor–patient, pharmacist–patient), workspace-scoped.
 */
import { Context, Router } from "https://deno.land/x/oak@v12.6.1/mod.ts";
import type { ResolvedActiveContext } from "../../auth/types/activeContext.ts";
import { postgresService } from "../../../shared/services/postgresService.ts";
import { notifyRecipientOfClinicalDirectMessage } from "../services/clinicalDirectMessageNotify.ts";
import { rejectForbiddenCredentialKeysInRequestBody } from "../../../shared/utils/authUsersRequestBodyGuard.ts";

const router = new Router();

type JwtUser = { id: string; role?: string };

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

function isJwtPharmacistLike(r: string): boolean {
  return r === "pharmacist" || r === "pharmacy_owner";
}

function isJwtDoctorLike(r: string): boolean {
  return r === "doctor" || r === "cabinet_owner" || r === "doctor_owner";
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

function normalizeBody(raw: unknown): string | null {
  if (typeof raw !== "string") return null;
  const t = raw.trim();
  if (t.length === 0 || t.length > 8000) return null;
  return t;
}

async function fetchConversationRow(
  id: string,
): Promise<Record<string, unknown> | null> {
  const r = await postgresService.query(
    `SELECT c.*
       FROM public.clinical_conversations c
       WHERE c.id = $1::uuid
       LIMIT 1`,
    [id],
  );
  return r.rows.length ? (r.rows[0] as Record<string, unknown>) : null;
}

async function resolveDoctorPatientTenant(
  doctorId: string,
  patientId: string,
): Promise<string | null> {
  const r = await postgresService.query(
    `SELECT c.professional_tenant_id::text AS tid
       FROM public.doctor_patient_connections c
       WHERE c.doctor_id = $1::uuid AND c.patient_id = $2::uuid
         AND c.status = 'accepted'::connection_status
         AND c.attribution_status = 'attributed'::public.clinical_attribution_status
       LIMIT 1`,
    [doctorId, patientId],
  );
  return r.rows.length ? String(r.rows[0].tid) : null;
}

async function resolvePharmacistPatientTenant(
  pharmacistId: string,
  patientId: string,
): Promise<string | null> {
  const inbox = await postgresService.query(
    `SELECT i.pharmacy_tenant_id::text AS tid
       FROM public.pharmacy_prescription_inbox i
       INNER JOIN public.user_tenants ut
         ON ut.tenant_id = i.pharmacy_tenant_id AND ut.user_id = $1::uuid
       WHERE i.patient_id = $2::uuid
         AND i.status IN ('received', 'accepted', 'preparing', 'ready', 'dispensed')
       ORDER BY i.updated_at DESC NULLS LAST, i.created_at DESC
       LIMIT 1`,
    [pharmacistId, patientId],
  );
  if (inbox.rows.length) {
    return String(inbox.rows[0].tid);
  }

  const r = await postgresService.query(
    `SELECT pr.professional_tenant_id::text AS tid
       FROM public.legacy_prescriptions_v1 pr
       INNER JOIN public.user_tenants ut
         ON ut.tenant_id = pr.professional_tenant_id AND ut.user_id = $1::uuid
       WHERE pr.patient_id = $2::uuid
         AND pr.attribution_status = 'attributed'::public.clinical_attribution_status
       ORDER BY pr.updated_at DESC NULLS LAST, pr.created_at DESC
       LIMIT 1`,
    [pharmacistId, patientId],
  );
  return r.rows.length ? String(r.rows[0].tid) : null;
}

async function userRole(userId: string): Promise<string> {
  const r = await postgresService.query(
    `SELECT LOWER(TRIM(COALESCE(role::text, ''))) AS r FROM auth.users WHERE id = $1::uuid`,
    [userId],
  );
  return r.rows.length ? String(r.rows[0].r ?? "") : "";
}

type AuthzConv =
  | { ok: true; viewerIsProfessional: boolean }
  | { ok: false };

async function authorizeConversation(
  ctx: Context,
  conv: Record<string, unknown>,
): Promise<AuthzConv> {
  const user = ctx.state.user as JwtUser | undefined;
  if (!user?.id) {
    ctx.response.status = 401;
    ctx.response.body = { error: "Unauthorized" };
    return { ok: false };
  }
  const profId = String(conv.professional_user_id);
  const patId = String(conv.patient_user_id);
  const tenantId = String(conv.tenant_id);
  const context = String(conv.context);

  if (user.id === patId) {
    if (context === "doctor_patient") {
      const tid = await resolveDoctorPatientTenant(profId, patId);
      if (!tid || tid !== tenantId) {
        ctx.response.status = 403;
        ctx.response.body = { error: "No access to this conversation" };
        return { ok: false };
      }
    } else {
      const tid = await resolvePharmacistPatientTenant(profId, patId);
      if (!tid || tid !== tenantId) {
        ctx.response.status = 403;
        ctx.response.body = { error: "No access to this conversation" };
        return { ok: false };
      }
    }
    return { ok: true, viewerIsProfessional: false };
  }

  if (user.id === profId) {
    const ac = requireActiveContext(ctx);
    if (!ac) return { ok: false };
    if (ac.tenantId !== tenantId) {
      ctx.response.status = 403;
      ctx.response.body = { error: "Conversation is not in this workspace" };
      return { ok: false };
    }
    const rl = roleLower(ctx);
    if (context === "doctor_patient" && !isJwtDoctorLike(rl)) {
      ctx.response.status = 403;
      ctx.response.body = { error: "Invalid role for this conversation" };
      return { ok: false };
    }
    if (context === "pharmacist_patient" && !isJwtPharmacistLike(rl)) {
      ctx.response.status = 403;
      ctx.response.body = { error: "Invalid role for this conversation" };
      return { ok: false };
    }
    return { ok: true, viewerIsProfessional: true };
  }

  ctx.response.status = 403;
  ctx.response.body = { error: "Forbidden" };
  return { ok: false };
}

/** GET /api/clinical/conversations */
router.get("/api/clinical/conversations", async (ctx) => {
  const user = ctx.state.user as JwtUser | undefined;
  if (!user?.id) {
    ctx.response.status = 401;
    ctx.response.body = { error: "Unauthorized" };
    return;
  }

  const q = (ctx.request.url.searchParams.get("q") || "").trim();
  const unreadOnly =
    ctx.request.url.searchParams.get("unreadOnly") === "1" ||
    ctx.request.url.searchParams.get("unreadOnly") === "true";

  const ilike = q.length > 0 ? `%${q.replace(/%/g, "\\%").replace(/_/g, "\\_")}%` : null;

  const role = roleLower(ctx);

  try {
    if (role === "patient") {
      const unreadClause = unreadOnly
        ? `AND (
            (c.last_message_at IS NOT NULL AND c.patient_last_read_at IS NULL AND EXISTS (
              SELECT 1 FROM public.clinical_conversation_messages m
              WHERE m.conversation_id = c.id AND m.sender_id = c.professional_user_id
            ))
            OR EXISTS (
              SELECT 1 FROM public.clinical_conversation_messages m
              WHERE m.conversation_id = c.id
                AND m.sender_id = c.professional_user_id
                AND m.created_at > COALESCE(c.patient_last_read_at, '-infinity'::timestamptz)
            )
          )`
        : "";
      const searchClause = ilike
        ? `AND (prof.full_name ILIKE $2 ESCAPE '\\' OR prof.email ILIKE $2 ESCAPE '\\')`
        : "";
      const params = ilike ? [user.id, ilike] : [user.id];
      const res = await postgresService.query(
        `SELECT c.id,
                c.tenant_id::text AS tenant_id,
                c.context::text AS context,
                c.professional_user_id::text AS professional_user_id,
                c.patient_user_id::text AS patient_user_id,
                c.last_message_at,
                c.last_message_preview,
                c.created_at,
                c.updated_at,
                prof.full_name AS other_party_name,
                prof.email AS other_party_email,
                CASE WHEN c.last_message_at IS NULL THEN false
                     WHEN NOT EXISTS (
                       SELECT 1 FROM public.clinical_conversation_messages m
                       WHERE m.conversation_id = c.id AND m.sender_id = c.professional_user_id
                     ) THEN false
                     WHEN c.patient_last_read_at IS NULL THEN true
                     WHEN EXISTS (
                       SELECT 1 FROM public.clinical_conversation_messages m
                       WHERE m.conversation_id = c.id
                         AND m.sender_id = c.professional_user_id
                         AND m.created_at > c.patient_last_read_at
                     ) THEN true
                     ELSE false
                END AS unread
           FROM public.clinical_conversations c
           INNER JOIN auth.users prof ON prof.id = c.professional_user_id
           WHERE c.patient_user_id = $1::uuid
             AND (
               (c.context = 'doctor_patient'::public.clinical_conversation_context AND EXISTS (
                 SELECT 1 FROM public.doctor_patient_connections dpc
                 WHERE dpc.doctor_id = c.professional_user_id AND dpc.patient_id = c.patient_user_id
                   AND dpc.status = 'accepted'::connection_status
                   AND dpc.professional_tenant_id = c.tenant_id
                   AND dpc.attribution_status = 'attributed'::public.clinical_attribution_status
               ))
               OR
               (c.context = 'pharmacist_patient'::public.clinical_conversation_context AND (
                 EXISTS (
                   SELECT 1 FROM public.pharmacy_prescription_inbox i
                   INNER JOIN public.user_tenants ut
                     ON ut.tenant_id = i.pharmacy_tenant_id AND ut.user_id = c.professional_user_id
                   WHERE i.patient_id = c.patient_user_id
                     AND i.pharmacy_tenant_id = c.tenant_id
                     AND i.status IN (
                       'received', 'accepted', 'preparing', 'ready', 'dispensed'
                     )
                 )
                 OR EXISTS (
                   SELECT 1 FROM public.legacy_prescriptions_v1 pr
                   INNER JOIN public.user_tenants ut ON ut.tenant_id = pr.professional_tenant_id
                     AND ut.user_id = c.professional_user_id
                   WHERE pr.patient_id = c.patient_user_id
                     AND pr.professional_tenant_id = c.tenant_id
                     AND pr.attribution_status = 'attributed'::public.clinical_attribution_status
                 )
               ))
             )
           ${searchClause}
           ${unreadClause}
           ORDER BY c.last_message_at DESC NULLS LAST, c.created_at DESC
           LIMIT 200`,
        params,
      );
      ctx.response.body = { conversations: res.rows };
      return;
    }

    if (!isJwtDoctorLike(role) && !isJwtPharmacistLike(role)) {
      ctx.response.status = 403;
      ctx.response.body = {
        error:
          "Only patients, doctors, and pharmacy professionals can list conversations",
      };
      return;
    }

    const ac = requireActiveContext(ctx);
    if (!ac) return;

    const ctxEnum = isJwtDoctorLike(role)
      ? "doctor_patient"
      : "pharmacist_patient";

    const unreadClause = unreadOnly
      ? `AND (
          (c.last_message_at IS NOT NULL AND c.professional_last_read_at IS NULL AND EXISTS (
            SELECT 1 FROM public.clinical_conversation_messages m
            WHERE m.conversation_id = c.id AND m.sender_id = c.patient_user_id
          ))
          OR EXISTS (
            SELECT 1 FROM public.clinical_conversation_messages m
            WHERE m.conversation_id = c.id
              AND m.sender_id = c.patient_user_id
              AND m.created_at > COALESCE(c.professional_last_read_at, '-infinity'::timestamptz)
          )
        )`
      : "";
    const searchClause = ilike
      ? `AND (pat.full_name ILIKE $4 ESCAPE '\\' OR pat.email ILIKE $4 ESCAPE '\\')`
      : "";

    const params: unknown[] = [user.id, ac.tenantId, ctxEnum];
    if (ilike) params.push(ilike);

    const res = await postgresService.query(
      `SELECT c.id,
              c.tenant_id::text AS tenant_id,
              c.context::text AS context,
              c.professional_user_id::text AS professional_user_id,
              c.patient_user_id::text AS patient_user_id,
              c.last_message_at,
              c.last_message_preview,
              c.created_at,
              c.updated_at,
              pat.full_name AS other_party_name,
              pat.email AS other_party_email,
              CASE WHEN c.last_message_at IS NULL THEN false
                   WHEN NOT EXISTS (
                     SELECT 1 FROM public.clinical_conversation_messages m
                     WHERE m.conversation_id = c.id AND m.sender_id = c.patient_user_id
                   ) THEN false
                   WHEN c.professional_last_read_at IS NULL THEN true
                   WHEN EXISTS (
                     SELECT 1 FROM public.clinical_conversation_messages m
                     WHERE m.conversation_id = c.id
                       AND m.sender_id = c.patient_user_id
                       AND m.created_at > c.professional_last_read_at
                   ) THEN true
                   ELSE false
              END AS unread
         FROM public.clinical_conversations c
         INNER JOIN auth.users pat ON pat.id = c.patient_user_id
         WHERE c.professional_user_id = $1::uuid
           AND c.tenant_id = $2::uuid
           AND c.context = $3::public.clinical_conversation_context
         ${searchClause}
         ${unreadClause}
         ORDER BY c.last_message_at DESC NULLS LAST, c.created_at DESC
         LIMIT 200`,
      params,
    );
    ctx.response.body = { conversations: res.rows };
  } catch (e) {
    console.error("[clinical-conversations] list", e);
    ctx.response.status = 500;
    ctx.response.body = { error: "Failed to list conversations" };
  }
});

/** POST /api/clinical/conversations/ensure */
router.post("/api/clinical/conversations/ensure", async (ctx) => {
  const user = ctx.state.user as JwtUser | undefined;
  if (!user?.id) {
    ctx.response.status = 401;
    ctx.response.body = { error: "Unauthorized" };
    return;
  }

  let body: Record<string, unknown>;
  try {
    body = await ctx.request.body({ type: "json" }).value as Record<string, unknown>;
  } catch {
    ctx.response.status = 400;
    ctx.response.body = { error: "Invalid JSON" };
    return;
  }
  if (!rejectForbiddenCredentialKeysInRequestBody(ctx, body)) return;

  const role = roleLower(ctx);

  try {
    if (role === "patient") {
      const otherId = parseUuid(body.professionalId);
      const want = typeof body.context === "string" ? body.context.trim() : "";
      if (!otherId || (want !== "doctor_patient" && want !== "pharmacist_patient")) {
        ctx.response.status = 400;
        ctx.response.body = {
          error: "professionalId and context (doctor_patient | pharmacist_patient) are required",
        };
        return;
      }

      const otherRole = await userRole(otherId);
      if (want === "doctor_patient" && !isJwtDoctorLike(otherRole)) {
        ctx.response.status = 400;
        ctx.response.body = { error: "professionalId must be a doctor for doctor_patient" };
        return;
      }
      if (want === "pharmacist_patient" && !isJwtPharmacistLike(otherRole)) {
        ctx.response.status = 400;
        ctx.response.body = {
          error:
            "professionalId must be pharmacy staff for pharmacist_patient",
        };
        return;
      }

      let tenantId: string | null = null;
      if (want === "doctor_patient") {
        tenantId = await resolveDoctorPatientTenant(otherId, user.id);
      } else {
        tenantId = await resolvePharmacistPatientTenant(otherId, user.id);
      }

      if (!tenantId) {
        ctx.response.status = 403;
        ctx.response.body = {
          error: "No established relationship with this professional in your care record",
        };
        return;
      }

      const ctxEnum = want === "doctor_patient"
        ? "doctor_patient"
        : "pharmacist_patient";

      const ins = await postgresService.query(
        `INSERT INTO public.clinical_conversations (
           tenant_id, context, professional_user_id, patient_user_id
         ) VALUES ($1::uuid, $2::public.clinical_conversation_context, $3::uuid, $4::uuid)
         ON CONFLICT ON CONSTRAINT clinical_conversations_distinct_pair
         DO UPDATE SET updated_at = NOW()
         RETURNING id, tenant_id::text, context::text, professional_user_id::text,
                   patient_user_id::text, last_message_at, last_message_preview, created_at, updated_at`,
        [tenantId, ctxEnum, otherId, user.id],
      );
      ctx.response.body = { conversation: ins.rows[0] };
      return;
    }

    if (!isJwtDoctorLike(role) && !isJwtPharmacistLike(role)) {
      ctx.response.status = 403;
      ctx.response.body = {
        error:
          "Only patients, doctors, and pharmacy professionals can ensure conversations",
      };
      return;
    }

    const ac = requireActiveContext(ctx);
    if (!ac) return;

    const patientId = parseUuid(body.patientId);
    if (!patientId) {
      ctx.response.status = 400;
      ctx.response.body = { error: "patientId is required" };
      return;
    }

    let tenantId: string | null = null;
    let ctxEnum: "doctor_patient" | "pharmacist_patient";

    if (isJwtDoctorLike(role)) {
      ctxEnum = "doctor_patient";
      tenantId = await resolveDoctorPatientTenant(user.id, patientId);
    } else {
      ctxEnum = "pharmacist_patient";
      tenantId = await resolvePharmacistPatientTenant(user.id, patientId);
    }

    if (!tenantId || tenantId !== ac.tenantId) {
      ctx.response.status = 403;
      ctx.response.body = {
        error: "No accepted relationship with this patient in the active workspace",
      };
      return;
    }

    const ins = await postgresService.query(
      `INSERT INTO public.clinical_conversations (
         tenant_id, context, professional_user_id, patient_user_id
       ) VALUES ($1::uuid, $2::public.clinical_conversation_context, $3::uuid, $4::uuid)
       ON CONFLICT ON CONSTRAINT clinical_conversations_distinct_pair
       DO UPDATE SET updated_at = NOW()
       RETURNING id, tenant_id::text, context::text, professional_user_id::text,
                 patient_user_id::text, last_message_at, last_message_preview, created_at, updated_at`,
      [tenantId, ctxEnum, user.id, patientId],
    );
    ctx.response.body = { conversation: ins.rows[0] };
  } catch (e) {
    console.error("[clinical-conversations] ensure", e);
    ctx.response.status = 500;
    ctx.response.body = { error: "Failed to open conversation" };
  }
});

/** GET /api/clinical/conversations/:conversationId/messages */
router.get("/api/clinical/conversations/:conversationId/messages", async (ctx) => {
  const user = ctx.state.user as JwtUser | undefined;
  if (!user?.id) {
    ctx.response.status = 401;
    ctx.response.body = { error: "Unauthorized" };
    return;
  }

  const conversationId = parseUuid(ctx.params.conversationId);
  if (!conversationId) {
    ctx.response.status = 400;
    ctx.response.body = { error: "Invalid conversation id" };
    return;
  }

  const limitRaw = ctx.request.url.searchParams.get("limit");
  const limit = Math.min(Math.max(parseInt(limitRaw || "50", 10) || 50, 1), 100);
  const beforeId = parseUuid(ctx.request.url.searchParams.get("before"));

  const conv = await fetchConversationRow(conversationId);
  if (!conv) {
    ctx.response.status = 404;
    ctx.response.body = { error: "Conversation not found" };
    return;
  }

  const authz = await authorizeConversation(ctx, conv);
  if (!authz.ok) return;

  try {
    const beforeFilter = beforeId
      ? `AND m.created_at < (SELECT bm.created_at FROM public.clinical_conversation_messages bm
            WHERE bm.id = $3::uuid AND bm.conversation_id = $1::uuid)`
      : "";
    const params: unknown[] = beforeId
      ? [conversationId, limit, beforeId]
      : [conversationId, limit];

    const res = await postgresService.query(
      `WITH page AS (
         SELECT m.id, m.sender_id::text AS sender_id, m.body, m.created_at
           FROM public.clinical_conversation_messages m
           WHERE m.conversation_id = $1::uuid
           ${beforeFilter}
           ORDER BY m.created_at DESC, m.id DESC
           LIMIT $2
       )
       SELECT * FROM page ORDER BY created_at ASC, id ASC`,
      params,
    );
    ctx.response.body = { messages: res.rows };
  } catch (e) {
    console.error("[clinical-conversations] messages", e);
    ctx.response.status = 500;
    ctx.response.body = { error: "Failed to load messages" };
  }
});

/** POST /api/clinical/conversations/:conversationId/messages */
router.post("/api/clinical/conversations/:conversationId/messages", async (ctx) => {
  const user = ctx.state.user as JwtUser | undefined;
  if (!user?.id) {
    ctx.response.status = 401;
    ctx.response.body = { error: "Unauthorized" };
    return;
  }

  const conversationId = parseUuid(ctx.params.conversationId);
  if (!conversationId) {
    ctx.response.status = 400;
    ctx.response.body = { error: "Invalid conversation id" };
    return;
  }

  let body: Record<string, unknown>;
  try {
    body = await ctx.request.body({ type: "json" }).value as Record<string, unknown>;
  } catch {
    ctx.response.status = 400;
    ctx.response.body = { error: "Invalid JSON" };
    return;
  }
  if (!rejectForbiddenCredentialKeysInRequestBody(ctx, body)) return;

  const text = normalizeBody(body.body);
  if (!text) {
    ctx.response.status = 400;
    ctx.response.body = { error: "body must be a non-empty string, max 8000 characters" };
    return;
  }

  const conv = await fetchConversationRow(conversationId);
  if (!conv) {
    ctx.response.status = 404;
    ctx.response.body = { error: "Conversation not found" };
    return;
  }

  const authz = await authorizeConversation(ctx, conv);
  if (!authz.ok) return;

  const preview = text.length > 180 ? `${text.slice(0, 177)}…` : text;

  try {
    const ins = await postgresService.query(
      `INSERT INTO public.clinical_conversation_messages (conversation_id, sender_id, body)
       VALUES ($1::uuid, $2::uuid, $3)
       RETURNING id, sender_id::text AS sender_id, body, created_at`,
      [conversationId, user.id, text],
    );
    const row = ins.rows[0] as Record<string, unknown>;
    const createdAt = row.created_at;
    await postgresService.query(
      `UPDATE public.clinical_conversations
         SET last_message_at = $2::timestamptz,
             last_message_preview = $3,
             updated_at = NOW()
       WHERE id = $1::uuid`,
      [conversationId, createdAt, preview],
    );

    const profId = String(conv.professional_user_id);
    const patId = String(conv.patient_user_id);
    const tenantIdStr = String(conv.tenant_id);
    const convContext = String(conv.context);
    const conversationContext =
      convContext === "pharmacist_patient" ? "pharmacist_patient" as const
        : convContext === "doctor_patient" ? "doctor_patient" as const
        : undefined;
    const recipientId = user.id === profId ? patId : profId;
    const recipientIsProfessional = recipientId === profId;
    void notifyRecipientOfClinicalDirectMessage({
      conversationId,
      tenantId: tenantIdStr,
      senderId: user.id,
      recipientId,
      recipientIsProfessional,
      preview,
      conversationContext,
    }).catch((err) => {
      console.error("[clinical-dm-notify] failed", err);
    });

    ctx.response.status = 201;
    ctx.response.body = { message: row };
  } catch (e) {
    console.error("[clinical-conversations] post message", e);
    ctx.response.status = 500;
    ctx.response.body = { error: "Failed to send message" };
  }
});

/** PATCH /api/clinical/conversations/:conversationId/read */
router.patch("/api/clinical/conversations/:conversationId/read", async (ctx) => {
  const user = ctx.state.user as JwtUser | undefined;
  if (!user?.id) {
    ctx.response.status = 401;
    ctx.response.body = { error: "Unauthorized" };
    return;
  }

  const conversationId = parseUuid(ctx.params.conversationId);
  if (!conversationId) {
    ctx.response.status = 400;
    ctx.response.body = { error: "Invalid conversation id" };
    return;
  }

  const conv = await fetchConversationRow(conversationId);
  if (!conv) {
    ctx.response.status = 404;
    ctx.response.body = { error: "Conversation not found" };
    return;
  }

  const authz = await authorizeConversation(ctx, conv);
  if (!authz.ok) return;

  try {
    if (authz.viewerIsProfessional) {
      await postgresService.query(
        `UPDATE public.clinical_conversations
           SET professional_last_read_at = NOW(), updated_at = NOW()
         WHERE id = $1::uuid`,
        [conversationId],
      );
    } else {
      await postgresService.query(
        `UPDATE public.clinical_conversations
           SET patient_last_read_at = NOW(), updated_at = NOW()
         WHERE id = $1::uuid`,
        [conversationId],
      );
    }
    ctx.response.body = { ok: true };
  } catch (e) {
    console.error("[clinical-conversations] read", e);
    ctx.response.status = 500;
    ctx.response.body = { error: "Failed to update read state" };
  }
});

export { router as clinicalDirectMessageRoutes };
