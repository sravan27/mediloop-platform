/**
 * Medical imaging file uploads (R2) linked to a patient.
 */
import { Context, Router } from "https://deno.land/x/oak@v12.6.1/mod.ts";
import { postgresService } from "../../../shared/services/postgresService.ts";
import {
  buildMedicalImagingObjectKey,
  r2DeleteObject,
  r2IsConfigured,
  r2PresignedGetUrl,
  r2PresignedPutUrl,
  r2PutObject,
} from "../../../shared/services/r2StorageService.ts";
import type { ResolvedActiveContext } from "../../auth/types/activeContext.ts";

const router = new Router();

const MAX_BYTES = 8 * 1024 * 1024; // 8 MiB
const ALLOWED_TYPES = new Set([
  "image/png",
  "image/jpeg",
  "image/jpg",
  "image/webp",
  "image/dicom",
  "application/dicom",
]);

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
  return ((ctx.state.user as JwtUser)?.role || "").toLowerCase();
}

function decodeBase64Payload(raw: string): Uint8Array {
  let s = raw.trim();
  const dataIdx = s.indexOf("base64,");
  if (dataIdx !== -1) s = s.slice(dataIdx + 7);
  const binary = atob(s);
  const out = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i++) {
    out[i] = binary.charCodeAt(i);
  }
  return out;
}

function extFromContentType(ct: string): string {
  const t = ct.split(";")[0].trim().toLowerCase();
  if (t === "image/png") return "png";
  if (t === "image/jpeg" || t === "image/jpg") return "jpg";
  if (t === "image/webp") return "webp";
  if (t === "image/dicom" || t === "application/dicom") return "dcm";
  return "png";
}

async function canDoctorAccessPatient(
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

function mapItem(row: Record<string, unknown>, url: string | null) {
  return {
    id: String(row.id),
    patient_id: String(row.patient_id),
    created_by_user_id: String(row.created_by_user_id),
    content_type: row.content_type,
    title: row.title,
    study_type: row.study_type,
    source_date: row.source_date,
    byte_length: row.byte_length,
    created_at: row.created_at,
    url,
  };
}

/** GET /api/clinical/medical-imaging?patient_id= (required for doctor; patient omits) */
router.get("/api/clinical/medical-imaging", async (ctx) => {
  const user = ctx.state.user as JwtUser | undefined;
  if (!user?.id) {
    ctx.response.status = 401;
    ctx.response.body = { error: "Unauthorized" };
    return;
  }
  const url = new URL(ctx.request.url.href);
  const qPatient = parseUuid(url.searchParams.get("patient_id"));
  const role = roleLower(ctx);
  const ac = getActiveContext(ctx);

  if (role === "patient") {
    try {
      const res = await postgresService.query(
        `SELECT * FROM public.medical_imaging_items
         WHERE patient_id = $1::uuid
         ORDER BY created_at DESC`,
        [user.id],
      );
      const items = [];
      for (const row of res.rows) {
        const key = (row as { r2_key: string }).r2_key;
        let signed: string | null = null;
        if (r2IsConfigured()) {
          try {
            signed = await r2PresignedGetUrl(key);
          } catch { /* */ }
        }
        items.push(mapItem(row as Record<string, unknown>, signed));
      }
      ctx.response.body = { items };
    } catch (e) {
      console.error("[medical-imaging] list patient", e);
      ctx.response.status = 500;
      ctx.response.body = { error: "Failed to list" };
    }
    return;
  }

  if (role === "doctor") {
    if (!ac?.tenantId) {
      ctx.response.status = 403;
      ctx.response.body = { error: "No active workspace context" };
      return;
    }
    if (!qPatient) {
      ctx.response.status = 400;
      ctx.response.body = { error: "patient_id query is required" };
      return;
    }
    if (!(await canDoctorAccessPatient(user.id, qPatient, ac.tenantId))) {
      ctx.response.status = 403;
      ctx.response.body = { error: "No access to this patient" };
      return;
    }
    try {
      const res = await postgresService.query(
        `SELECT * FROM public.medical_imaging_items
         WHERE patient_id = $1::uuid
         ORDER BY created_at DESC`,
        [qPatient],
      );
      const items = [];
      for (const row of res.rows) {
        const key = (row as { r2_key: string }).r2_key;
        let signed: string | null = null;
        if (r2IsConfigured()) {
          try {
            signed = await r2PresignedGetUrl(key);
          } catch { /* */ }
        }
        items.push(mapItem(row as Record<string, unknown>, signed));
      }
      ctx.response.body = { items };
    } catch (e) {
      console.error("[medical-imaging] list doctor", e);
      ctx.response.status = 500;
      ctx.response.body = { error: "Failed to list" };
    }
    return;
  }

  ctx.response.status = 403;
  ctx.response.body = { error: "Not allowed" };
});

/**
 * POST /api/clinical/medical-imaging/presign
 * Browser PUTs bytes to putUrl, then POST /complete (avoids server→R2 TLS).
 */
router.post("/api/clinical/medical-imaging/presign", async (ctx) => {
  const user = ctx.state.user as JwtUser | undefined;
  if (!user?.id) {
    ctx.response.status = 401;
    ctx.response.body = { error: "Unauthorized" };
    return;
  }
  if (!r2IsConfigured()) {
    ctx.response.status = 503;
    ctx.response.body = { error: "R2 storage is not configured" };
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
  const role = roleLower(ctx);
  const ac = getActiveContext(ctx);
  const contentType = String(body.contentType || body.content_type || "")
    .split(";")[0]
    .trim()
    .toLowerCase();
  const patientIdRaw = parseUuid(body.patient_id);

  if (!patientIdRaw) {
    ctx.response.status = 400;
    ctx.response.body = { error: "patient_id required" };
    return;
  }
  if (!ALLOWED_TYPES.has(contentType) && !contentType.startsWith("image/")) {
    ctx.response.status = 400;
    ctx.response.body = { error: "Unsupported contentType" };
    return;
  }

  let targetPatient = patientIdRaw;
  if (role === "patient") {
    if (patientIdRaw !== user.id) {
      ctx.response.status = 403;
      ctx.response.body = { error: "You can only upload to your own record" };
      return;
    }
  } else if (role === "doctor") {
    if (!ac?.tenantId) {
      ctx.response.status = 403;
      ctx.response.body = { error: "No active workspace context" };
      return;
    }
    if (!(await canDoctorAccessPatient(user.id, targetPatient, ac.tenantId))) {
      ctx.response.status = 403;
      ctx.response.body = { error: "No access to this patient" };
      return;
    }
  } else {
    ctx.response.status = 403;
    ctx.response.body = { error: "Not allowed" };
    return;
  }

  const itemId = crypto.randomUUID();
  const ext = extFromContentType(contentType);
  const key = buildMedicalImagingObjectKey(targetPatient, itemId, ext);
  try {
    const putUrl = await r2PresignedPutUrl(key, contentType, 600);
    ctx.response.status = 200;
    ctx.response.body = {
      ok: true,
      putUrl,
      key,
      itemId,
      maxBytes: MAX_BYTES,
      contentType,
    };
  } catch (e) {
    console.error("[medical-imaging] presign error:", e);
    ctx.response.status = 500;
    ctx.response.body = {
      error: e instanceof Error ? e.message : "Presign failed",
    };
  }
});

/**
 * POST /api/clinical/medical-imaging/complete
 * After browser PUT to presigned URL — inserts DB row (server still avoids PutObject TLS).
 */
router.post("/api/clinical/medical-imaging/complete", async (ctx) => {
  const user = ctx.state.user as JwtUser | undefined;
  if (!user?.id) {
    ctx.response.status = 401;
    ctx.response.body = { error: "Unauthorized" };
    return;
  }
  if (!r2IsConfigured()) {
    ctx.response.status = 503;
    ctx.response.body = { error: "R2 storage is not configured" };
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
  const role = roleLower(ctx);
  const ac = getActiveContext(ctx);
  const contentType = String(body.contentType || body.content_type || "")
    .split(";")[0]
    .trim()
    .toLowerCase();
  const patientIdRaw = parseUuid(body.patient_id);
  const itemIdRaw = parseUuid(body.item_id ?? body.itemId);
  const keyFromBody = String(body.key || "").trim();
  const byteSize = Number(body.byte_size ?? body.byteSize);

  const title = String(body.title || "").trim() || null;
  const studyType = String(body.study_type || body.studyType || "").trim() ||
    null;
  const sourceDate = body.source_date
    ? String(body.source_date)
    : null;

  if (!patientIdRaw || !itemIdRaw || !keyFromBody) {
    ctx.response.status = 400;
    ctx.response.body = {
      error: "patient_id, item_id, and key are required",
    };
    return;
  }
  if (!ALLOWED_TYPES.has(contentType) && !contentType.startsWith("image/")) {
    ctx.response.status = 400;
    ctx.response.body = { error: "Unsupported contentType" };
    return;
  }
  if (
    !Number.isFinite(byteSize) || byteSize < 1 || byteSize > MAX_BYTES
  ) {
    ctx.response.status = 400;
    ctx.response.body = { error: `byte_size must be 1–${MAX_BYTES}` };
    return;
  }

  const ext = extFromContentType(contentType);
  const expectedKey = buildMedicalImagingObjectKey(
    patientIdRaw,
    itemIdRaw,
    ext,
  );
  if (keyFromBody !== expectedKey) {
    ctx.response.status = 403;
    ctx.response.body = { error: "Key does not match patient/item/type" };
    return;
  }

  let targetPatient = patientIdRaw;
  if (role === "patient") {
    if (patientIdRaw !== user.id) {
      ctx.response.status = 403;
      ctx.response.body = { error: "You can only upload to your own record" };
      return;
    }
  } else if (role === "doctor") {
    if (!ac?.tenantId) {
      ctx.response.status = 403;
      ctx.response.body = { error: "No active workspace context" };
      return;
    }
    if (!(await canDoctorAccessPatient(user.id, targetPatient, ac.tenantId))) {
      ctx.response.status = 403;
      ctx.response.body = { error: "No access to this patient" };
      return;
    }
  } else {
    ctx.response.status = 403;
    ctx.response.body = { error: "Not allowed" };
    return;
  }

  try {
    const ins = await postgresService.query(
      `INSERT INTO public.medical_imaging_items
        (id, patient_id, created_by_user_id, r2_key, content_type, title, study_type, source_date, byte_length)
       VALUES ($1::uuid, $2::uuid, $3::uuid, $4, $5, $6, $7, $8::date, $9)
       RETURNING *`,
      [
        itemIdRaw,
        targetPatient,
        user.id,
        expectedKey,
        contentType,
        title,
        studyType,
        sourceDate,
        Math.floor(byteSize),
      ],
    );
    const row = ins.rows[0] as Record<string, unknown>;
    let signed: string | null = null;
    try {
      signed = await r2PresignedGetUrl(expectedKey);
    } catch { /* */ }
    ctx.response.status = 201;
    ctx.response.body = { item: mapItem(row, signed) };
  } catch (e: unknown) {
    const msg = e instanceof Error ? e.message : String(e);
    if (/duplicate key|unique violation/i.test(msg)) {
      ctx.response.status = 409;
      ctx.response.body = { error: "This upload was already recorded" };
      return;
    }
    console.error("[medical-imaging] complete insert", e);
    ctx.response.status = 500;
    ctx.response.body = { error: "Failed to save metadata" };
  }
});

/** POST /api/clinical/medical-imaging — legacy server-side upload (base64); prefer presign + browser PUT */
router.post("/api/clinical/medical-imaging", async (ctx) => {
  const user = ctx.state.user as JwtUser | undefined;
  if (!user?.id) {
    ctx.response.status = 401;
    ctx.response.body = { error: "Unauthorized" };
    return;
  }
  if (!r2IsConfigured()) {
    ctx.response.status = 503;
    ctx.response.body = { error: "R2 storage is not configured" };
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
  const role = roleLower(ctx);
  const ac = getActiveContext(ctx);
  const contentType = String(body.contentType || body.content_type || "")
    .split(";")[0]
    .trim()
    .toLowerCase();
  const dataBase64 = String(body.dataBase64 || "");
  const title = String(body.title || "").trim() || null;
  const studyType = String(body.study_type || body.studyType || "").trim() || null;
  const sourceDate = body.source_date
    ? String(body.source_date)
    : null;
  const patientIdRaw = parseUuid(body.patient_id);

  if (!patientIdRaw || !dataBase64) {
    ctx.response.status = 400;
    ctx.response.body = { error: "patient_id and dataBase64 are required" };
    return;
  }
  if (!ALLOWED_TYPES.has(contentType) && !contentType.startsWith("image/")) {
    ctx.response.status = 400;
    ctx.response.body = { error: "Unsupported contentType" };
    return;
  }

  let targetPatient = patientIdRaw;
  if (role === "patient") {
    if (patientIdRaw !== user.id) {
      ctx.response.status = 403;
      ctx.response.body = { error: "You can only upload to your own record" };
      return;
    }
  } else if (role === "doctor") {
    if (!ac?.tenantId) {
      ctx.response.status = 403;
      ctx.response.body = { error: "No active workspace context" };
      return;
    }
    if (!(await canDoctorAccessPatient(user.id, targetPatient, ac.tenantId))) {
      ctx.response.status = 403;
      ctx.response.body = { error: "No access to this patient" };
      return;
    }
  } else {
    ctx.response.status = 403;
    ctx.response.body = { error: "Not allowed" };
    return;
  }

  let bytes: Uint8Array;
  try {
    bytes = decodeBase64Payload(dataBase64);
  } catch {
    ctx.response.status = 400;
    ctx.response.body = { error: "Invalid base64" };
    return;
  }
  if (bytes.length === 0 || bytes.length > MAX_BYTES) {
    ctx.response.status = 400;
    ctx.response.body = { error: "File too large or empty (max 8 MB)" };
    return;
  }

  const newId = crypto.randomUUID();
  const ext = extFromContentType(contentType);
  const key = buildMedicalImagingObjectKey(targetPatient, newId, ext);
  try {
    await r2PutObject(key, bytes, contentType);
  } catch {
    // Details: [r2] PutObject / logR2TransportError in shared/services/r2StorageService.ts
    console.error(
      "[medical-imaging] R2 upload failed (TLS/network — see [r2] ... lines above)",
    );
    ctx.response.status = 500;
    ctx.response.body = { error: "Upload failed" };
    return;
  }

  try {
    const ins = await postgresService.query(
      `INSERT INTO public.medical_imaging_items
        (id, patient_id, created_by_user_id, r2_key, content_type, title, study_type, source_date, byte_length)
       VALUES ($1::uuid, $2::uuid, $3::uuid, $4, $5, $6, $7, $8::date, $9)
       RETURNING *`,
      [
        newId,
        targetPatient,
        user.id,
        key,
        contentType,
        title,
        studyType,
        sourceDate,
        bytes.length,
      ],
    );
    const row = ins.rows[0] as Record<string, unknown>;
    let signed: string | null = null;
    try {
      signed = await r2PresignedGetUrl(key);
    } catch { /* */ }
    ctx.response.status = 201;
    ctx.response.body = { item: mapItem(row, signed) };
  } catch (e) {
    console.error("[medical-imaging] insert", e);
    try {
      await r2DeleteObject(key);
    } catch { /* */ }
    ctx.response.status = 500;
    ctx.response.body = { error: "Failed to save metadata" };
  }
});

/** DELETE /api/clinical/medical-imaging/:id */
router.delete("/api/clinical/medical-imaging/:id", async (ctx) => {
  const user = ctx.state.user as JwtUser | undefined;
  if (!user?.id) {
    ctx.response.status = 401;
    ctx.response.body = { error: "Unauthorized" };
    return;
  }
  const id = parseUuid(ctx.params.id);
  if (!id) {
    ctx.response.status = 400;
    return;
  }
  const ex = await postgresService.query(
    `SELECT * FROM public.medical_imaging_items WHERE id = $1::uuid`,
    [id],
  );
  if (!ex.rows.length) {
    ctx.response.status = 404;
    ctx.response.body = { error: "Not found" };
    return;
  }
  const row = ex.rows[0] as {
    patient_id: string;
    created_by_user_id: string;
    r2_key: string;
  };
  const role = roleLower(ctx);
  const ac = getActiveContext(ctx);

  if (role === "patient") {
    if (row.patient_id !== user.id) {
      ctx.response.status = 403;
      return;
    }
  } else if (role === "doctor") {
    if (!ac?.tenantId) {
      ctx.response.status = 403;
      return;
    }
    if (
      !(await canDoctorAccessPatient(user.id, row.patient_id, ac.tenantId)) ||
      row.created_by_user_id !== user.id
    ) {
      ctx.response.status = 403;
      ctx.response.body = { error: "You can only delete files you uploaded" };
      return;
    }
  } else {
    ctx.response.status = 403;
    return;
  }

  try {
    if (r2IsConfigured()) await r2DeleteObject(row.r2_key);
    await postgresService.query(
      `DELETE FROM public.medical_imaging_items WHERE id = $1::uuid`,
      [id],
    );
    ctx.response.status = 204;
  } catch (e) {
    console.error("[medical-imaging] delete", e);
    ctx.response.status = 500;
    ctx.response.body = { error: "Delete failed" };
  }
});

export { router as medicalImagingRoutes };
