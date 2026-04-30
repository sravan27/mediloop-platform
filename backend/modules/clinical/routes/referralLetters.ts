/**
 * Doctor referral letters for patients (colleague referral content; HTML body stored in DB).
 */
import { Context, Router } from "https://deno.land/x/oak@v12.6.1/mod.ts";
import type { ResolvedActiveContext } from "../../auth/types/activeContext.ts";
import { postgresService } from "../../../shared/services/postgresService.ts";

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

function escapeHtml(s: string): string {
  return s
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

function buildLetterHtml(
  input: {
    authorName: string;
    authorSpecialty: string;
    recipientName: string;
    recipientSpecialty: string;
    patientName: string;
    patientId: string;
    letterType: string;
    reason: string;
    notes: string;
    dateLine: string;
  },
): string {
  const {
    authorName,
    authorSpecialty,
    recipientName,
    recipientSpecialty,
    patientName,
    patientId,
    letterType,
    reason,
    notes,
    dateLine,
  } = input;
  const notesBlock = notes
    ? `<p class="mt-3 font-semibold">Clinical details</p>
  <p style="white-space:pre-wrap;border-left:3px solid #14b8a6;padding-left:0.75rem;margin-top:0.5rem">
    ${escapeHtml(notes)}</p>`
    : "";
  return `<article class="referral-letter" style="font-family:system-ui,Segoe UI,sans-serif;max-width:40rem">
  <header style="border-bottom:1px solid #e5e7eb;padding-bottom:1rem;margin-bottom:1rem">
    <h1 style="font-size:1.125rem;font-weight:600;margin:0">${escapeHtml(authorName)}</h1>
    <p style="color:#64748b;font-size:0.875rem;margin:0.25rem 0 0">${escapeHtml(authorSpecialty || "Clinician")}</p>
  </header>
  <p style="color:#64748b;font-size:0.875rem;margin:0 0 1rem">${escapeHtml(dateLine)}</p>
  <p style="margin:0.5rem 0"><strong>To:</strong> ${escapeHtml(recipientName || "Colleague")}${
    recipientSpecialty
      ? `, <em>${escapeHtml(recipientSpecialty)}</em>`
      : ""
  }</p>
  <p style="margin:0.75rem 0 0.5rem"><strong>Re:</strong> ${escapeHtml(patientName)} — <span style="font-size:0.9em">${
    escapeHtml(patientId)
  }</span></p>
  <p style="margin:0.5rem 0"><strong>Referral type:</strong> ${escapeHtml(letterType)}</p>
  <p style="margin-top:1rem">I am referring the above patient for <strong>${escapeHtml(
    reason || "further care",
  )}</strong>.</p>
  ${notesBlock}
  <p style="margin-top:1.5rem">Thank you for your attention.</p>
  <p style="margin-top:1.5rem;padding-top:1rem;border-top:1px solid #e5e7eb">
    <strong>${escapeHtml(authorName)}</strong>
  </p>
</article>`;
}

async function hasAcceptedConnection(
  doctorId: string,
  patientId: string,
  tenantId: string,
): Promise<boolean> {
  const r = await postgresService.query(
    `SELECT 1 FROM public.doctor_patient_connections c
     WHERE c.doctor_id = $1::uuid AND c.patient_id = $2::uuid
       AND c.status = 'accepted'
       AND c.professional_tenant_id = $3::uuid
       AND c.attribution_status = 'attributed'::public.clinical_attribution_status
     LIMIT 1`,
    [doctorId, patientId, tenantId],
  );
  return r.rows.length > 0;
}

/** GET /api/clinical/referral-letters */
router.get("/api/clinical/referral-letters", async (ctx) => {
  const user = ctx.state.user as JwtUser | undefined;
  if (!user?.id) {
    ctx.response.status = 401;
    ctx.response.body = { error: "Unauthorized" };
    return;
  }
  const role = roleLower(ctx);
  const ac = getActiveContext(ctx);
  if (role === "doctor") {
    if (!ac?.tenantId) {
      ctx.response.status = 403;
      ctx.response.body = { error: "No active workspace context" };
      return;
    }
    try {
      const res = await postgresService.query(
        `SELECT r.*, pat.full_name AS patient_full_name, pat.email AS patient_email
         FROM public.referral_letters r
         INNER JOIN auth.users pat ON pat.id = r.patient_id
         WHERE r.doctor_id = $1::uuid AND r.professional_tenant_id = $2::uuid
         ORDER BY r.created_at DESC`,
        [user.id, ac.tenantId],
      );
      ctx.response.body = { letters: res.rows };
    } catch (e) {
      console.error("[referral-letters] list", e);
      ctx.response.status = 500;
      ctx.response.body = { error: "Failed to list referral letters" };
    }
    return;
  }
  if (role === "patient") {
    try {
      const res = await postgresService.query(
        `SELECT r.*, doc.full_name AS doctor_full_name
         FROM public.referral_letters r
         INNER JOIN auth.users doc ON doc.id = r.doctor_id
         WHERE r.patient_id = $1::uuid AND r.status = 'sent'
         ORDER BY r.created_at DESC`,
        [user.id],
      );
      ctx.response.body = { letters: res.rows };
    } catch (e) {
      console.error("[referral-letters] patient list", e);
      ctx.response.status = 500;
      ctx.response.body = { error: "Failed to list referral letters" };
    }
    return;
  }
  ctx.response.status = 403;
  ctx.response.body = { error: "Not allowed" };
});

/** POST /api/clinical/referral-letters */
router.post("/api/clinical/referral-letters", async (ctx) => {
  const user = ctx.state.user as JwtUser | undefined;
  if (!user?.id) {
    ctx.response.status = 401;
    ctx.response.body = { error: "Unauthorized" };
    return;
  }
  if (roleLower(ctx) !== "doctor") {
    ctx.response.status = 403;
    ctx.response.body = { error: "Only doctors can create referral letters" };
    return;
  }
  const ac = getActiveContext(ctx);
  if (!ac?.tenantId) {
    ctx.response.status = 403;
    ctx.response.body = { error: "No active workspace context" };
    return;
  }
  let body: Record<string, unknown>;
  try {
    body = (await ctx.request.body({ type: "json" }).value) as Record<
      string,
      unknown
    >;
  } catch {
    ctx.response.status = 400;
    ctx.response.body = { error: "Invalid JSON" };
    return;
  }
  const patientId = parseUuid(body.patient_id);
  const letterType = String(body.letter_type || "").trim();
  const reason = String(body.reason || "").trim();
  const notes = String(body.notes || "").trim();
  const recipientDoctorName = String(body.recipient_doctor_name || "")
    .trim();
  const recipientSpecialty = String(body.recipient_specialty || "")
    .trim();
  const authorSpecialty = String(body.author_specialty || "")
    .trim() || "General practitioner";
  if (!patientId || !letterType) {
    ctx.response.status = 400;
    ctx.response.body = { error: "patient_id and letter_type are required" };
    return;
  }
  if (!recipientDoctorName) {
    ctx.response.status = 400;
    ctx.response.body = {
      error: "recipient_doctor_name is required (colleague you are writing to)",
    };
    return;
  }
  if (!(await hasAcceptedConnection(user.id, patientId, ac.tenantId))) {
    ctx.response.status = 403;
    ctx.response.body = {
      error: "No accepted workspace connection for this patient",
    };
    return;
  }
  const docRow = await postgresService.query(
    `SELECT full_name FROM auth.users WHERE id = $1::uuid LIMIT 1`,
    [user.id],
  );
  const docName = String(
    (docRow.rows[0] as { full_name?: string } | undefined)?.full_name || "Doctor",
  );
  const patRow = await postgresService.query(
    `SELECT full_name FROM auth.users WHERE id = $1::uuid LIMIT 1`,
    [patientId],
  );
  const patName = String(
    (patRow.rows[0] as { full_name?: string } | undefined)?.full_name || "Patient",
  );
  const dateLine = new Date().toLocaleDateString("en-GB", {
    day: "numeric",
    month: "long",
    year: "numeric",
  });
  const bodyHtml = buildLetterHtml({
    authorName: docName,
    authorSpecialty,
    recipientName: recipientDoctorName,
    recipientSpecialty,
    patientName: patName,
    patientId: patientId,
    letterType,
    reason,
    notes,
    dateLine,
  });
  try {
    const ins = await postgresService.query(
      `INSERT INTO public.referral_letters
        (doctor_id, patient_id, professional_tenant_id, letter_type, reason, notes,
         recipient_doctor_name, recipient_specialty, author_specialty, body_html, status)
       VALUES ($1::uuid, $2::uuid, $3::uuid, $4, $5, $6, $7, $8, $9, $10, 'draft')
       RETURNING *`,
      [
        user.id,
        patientId,
        ac.tenantId,
        letterType,
        reason || null,
        notes || null,
        recipientDoctorName,
        recipientSpecialty || null,
        authorSpecialty,
        bodyHtml,
      ],
    );
    const row = ins.rows[0];
    const full = await postgresService.query(
      `SELECT r.*, pat.full_name AS patient_full_name, pat.email AS patient_email
       FROM public.referral_letters r
       INNER JOIN auth.users pat ON pat.id = r.patient_id
       WHERE r.id = $1::uuid`,
      [String((row as { id: unknown }).id)],
    );
    ctx.response.status = 201;
    ctx.response.body = { letter: full.rows[0] };
  } catch (e) {
    console.error("[referral-letters] insert", e);
    ctx.response.status = 500;
    ctx.response.body = { error: "Failed to create referral letter" };
  }
});

/** PATCH /api/clinical/referral-letters/:id */
router.patch("/api/clinical/referral-letters/:id", async (ctx) => {
  const user = ctx.state.user as JwtUser | undefined;
  if (!user?.id) {
    ctx.response.status = 401;
    ctx.response.body = { error: "Unauthorized" };
    return;
  }
  if (roleLower(ctx) !== "doctor") {
    ctx.response.status = 403;
    ctx.response.body = { error: "Only doctors can update" };
    return;
  }
  const ac = getActiveContext(ctx);
  if (!ac?.tenantId) {
    ctx.response.status = 403;
    ctx.response.body = { error: "No active workspace context" };
    return;
  }
  const id = parseUuid(ctx.params.id);
  if (!id) {
    ctx.response.status = 400;
    ctx.response.body = { error: "Invalid id" };
    return;
  }
  let body: Record<string, unknown>;
  try {
    body = (await ctx.request.body({ type: "json" }).value) as Record<
      string,
      unknown
    >;
  } catch {
    ctx.response.status = 400;
    ctx.response.body = { error: "Invalid JSON" };
    return;
  }
  const existing = await postgresService.query(
    `SELECT * FROM public.referral_letters
     WHERE id = $1::uuid AND doctor_id = $2::uuid AND professional_tenant_id = $3::uuid`,
    [id, user.id, ac.tenantId],
  );
  if (!existing.rows.length) {
    ctx.response.status = 404;
    ctx.response.body = { error: "Not found" };
    return;
  }
  const row0 = existing.rows[0] as { status: string; patient_id: string };
  if (row0.status === "sent") {
    ctx.response.status = 400;
    ctx.response.body = { error: "Cannot edit a sent letter" };
    return;
  }
  const ex = existing.rows[0] as {
    reason?: string | null;
    notes?: string | null;
    letter_type: string;
    patient_id: string;
    recipient_doctor_name?: string | null;
    recipient_specialty?: string | null;
    author_specialty?: string | null;
  };
  const reason = body.reason != null
    ? String(body.reason)
    : ex.reason ?? "";
  const notes = body.notes != null
    ? String(body.notes)
    : ex.notes ?? "";
  const letterType = body.letter_type != null
    ? String(body.letter_type)
    : ex.letter_type;
  const recipientDoctorName = body.recipient_doctor_name != null
    ? String(body.recipient_doctor_name).trim()
    : (ex.recipient_doctor_name ?? "");
  const recipientSpecialty = body.recipient_specialty != null
    ? String(body.recipient_specialty).trim()
    : (ex.recipient_specialty ?? "");
  const authorSpecialty = body.author_specialty != null
    ? String(body.author_specialty).trim()
    : (ex.author_specialty ?? "General practitioner");
  if (!recipientDoctorName) {
    ctx.response.status = 400;
    ctx.response.body = { error: "recipient_doctor_name is required" };
    return;
  }
  const patNameRow = await postgresService.query(
    `SELECT full_name FROM auth.users WHERE id = $1::uuid`,
    [row0.patient_id],
  );
  const patName = String(
    (patNameRow.rows[0] as { full_name?: string })?.full_name || "Patient",
  );
  const docRow = await postgresService.query(
    `SELECT full_name FROM auth.users WHERE id = $1::uuid`,
    [user.id],
  );
  const docName = String(
    (docRow.rows[0] as { full_name?: string } | undefined)?.full_name || "Doctor",
  );
  const dateLine = new Date().toLocaleDateString("en-GB", {
    day: "numeric",
    month: "long",
    year: "numeric",
  });
  const bodyHtml = buildLetterHtml({
    authorName: docName,
    authorSpecialty,
    recipientName: recipientDoctorName,
    recipientSpecialty,
    patientName: patName,
    patientId: row0.patient_id,
    letterType,
    reason: String(reason),
    notes: String(notes),
    dateLine,
  });
  try {
    const upd = await postgresService.query(
      `UPDATE public.referral_letters
       SET reason = $2, notes = $3, letter_type = $4, body_html = $5,
           recipient_doctor_name = $6, recipient_specialty = $7, author_specialty = $8,
           updated_at = now()
       WHERE id = $1::uuid
       RETURNING *`,
      [
        id,
        reason || null,
        notes || null,
        letterType,
        bodyHtml,
        recipientDoctorName,
        recipientSpecialty || null,
        authorSpecialty,
      ],
    );
    const full = await postgresService.query(
      `SELECT r.*, pat.full_name AS patient_full_name, pat.email AS patient_email
       FROM public.referral_letters r
       INNER JOIN auth.users pat ON pat.id = r.patient_id
       WHERE r.id = $1::uuid`,
      [id],
    );
    ctx.response.body = { letter: full.rows[0] ?? upd.rows[0] };
  } catch (e) {
    console.error("[referral-letters] patch", e);
    ctx.response.status = 500;
    ctx.response.body = { error: "Failed to update" };
  }
});

/** POST /api/clinical/referral-letters/:id/send */
router.post("/api/clinical/referral-letters/:id/send", async (ctx) => {
  const user = ctx.state.user as JwtUser | undefined;
  if (!user?.id) {
    ctx.response.status = 401;
    ctx.response.body = { error: "Unauthorized" };
    return;
  }
  if (roleLower(ctx) !== "doctor") {
    ctx.response.status = 403;
    return;
  }
  const ac = getActiveContext(ctx);
  if (!ac?.tenantId) {
    ctx.response.status = 403;
    ctx.response.body = { error: "No active workspace context" };
    return;
  }
  const id = parseUuid(ctx.params.id);
  if (!id) {
    ctx.response.status = 400;
    return;
  }
  try {
    const res = await postgresService.query(
      `UPDATE public.referral_letters
       SET status = 'sent', updated_at = now()
       WHERE id = $1::uuid AND doctor_id = $2::uuid
         AND professional_tenant_id = $3::uuid AND status = 'draft'
       RETURNING *`,
      [id, user.id, ac.tenantId],
    );
    if (!res.rows.length) {
      ctx.response.status = 404;
      ctx.response.body = { error: "Not found or already sent" };
      return;
    }
    const full = await postgresService.query(
      `SELECT r.*, pat.full_name AS patient_full_name, pat.email AS patient_email
       FROM public.referral_letters r
       INNER JOIN auth.users pat ON pat.id = r.patient_id
       WHERE r.id = $1::uuid`,
      [id],
    );
    ctx.response.body = { letter: full.rows[0] };
  } catch (e) {
    console.error("[referral-letters] send", e);
    ctx.response.status = 500;
    ctx.response.body = { error: "Failed to mark as sent" };
  }
});

export { router as referralLetterRoutes };
