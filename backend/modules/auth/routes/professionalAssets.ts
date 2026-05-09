/**
 * Doctor / pharmacist stamp & signature: upload to R2, store object keys on auth.users.
 * POST: JSON { assetType, contentType, dataBase64 } (no raw multipart in v1 for Deno+Oak simplicity).
 * DELETE: ?assetType=stamp|signature
 */
import { Context, Router } from "https://deno.land/x/oak@v12.6.1/mod.ts";
import { postgresService } from "../../../shared/services/postgresService.ts";
import {
  buildProfessionalObjectKey,
  r2DeleteObject,
  r2IsConfigured,
  r2PresignedGetUrl,
  r2PresignedPutUrl,
  r2PutObject,
} from "../../../shared/services/r2StorageService.ts";

const router = new Router();

const MAX_BYTES = 2 * 1024 * 1024; // 2 MiB
const ALLOWED_TYPES = new Set([
  "image/png",
  "image/jpeg",
  "image/jpg",
  "image/webp",
]);

type JwtUser = { id?: string; role?: string };

function uid(ctx: Context): string | null {
  const u = ctx.state.user as JwtUser | undefined;
  return u?.id ?? null;
}

function roleLower(ctx: Context): string {
  return ((ctx.state.user as JwtUser)?.role || "").toLowerCase();
}

/** Map JWT role to R2 / column layout (doctor vs pharmacist assets). */
function professionalAssetKind(
  r: string,
): "doctor" | "pharmacist" | null {
  const x = r.toLowerCase();
  if (x === "doctor" || x === "cabinet_owner" || x === "doctor_owner") {
    return "doctor";
  }
  if (x === "pharmacist" || x === "pharmacy_owner") {
    return "pharmacist";
  }
  return null;
}

function extFromContentType(ct: string): string {
  const t = ct.split(";")[0].trim().toLowerCase();
  if (t === "image/png") return "png";
  if (t === "image/jpeg" || t === "image/jpg") return "jpg";
  if (t === "image/webp") return "webp";
  return "png";
}

function columnFor(
  r: "doctor" | "pharmacist",
  kind: "stamp" | "signature",
): string {
  if (r === "doctor") {
    return kind === "stamp"
      ? "doctor_logo_r2_key"
      : "doctor_signature_r2_key";
  }
  return kind === "stamp" ? "pharmacist_stamp_r2_key" : "pharmacist_signature_r2_key";
}

/** Strip optional data:...;base64, prefix */
function decodeBase64Payload(raw: string): Uint8Array {
  let s = raw.trim();
  const dataIdx = s.indexOf("base64,");
  if (dataIdx !== -1) {
    s = s.slice(dataIdx + 7);
  }
  const binary = atob(s);
  const out = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i++) {
    out[i] = binary.charCodeAt(i);
  }
  return out;
}

/**
 * POST /api/auth/professional-assets/presign
 * Body: { assetType: "stamp"|"signature", contentType: string }
 * Returns { putUrl, key, maxBytes } — browser PUTs the file to putUrl, then calls /complete.
 * Signing is local; no R2 connect from the server.
 */
router.post("/api/auth/professional-assets/presign", async (ctx) => {
  const id = uid(ctx);
  if (!id) {
    ctx.response.status = 401;
    ctx.response.body = { error: "Unauthorized" };
    return;
  }
  const r = roleLower(ctx);
  const profRole = professionalAssetKind(r);
  if (!profRole) {
    ctx.response.status = 403;
    ctx.response.body = { error: "Only doctors and pharmacists" };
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
  const assetType = String(body.assetType || "").toLowerCase();
  const contentType = String(body.contentType || "")
    .split(";")[0]
    .trim()
    .toLowerCase();
  if (assetType !== "stamp" && assetType !== "signature") {
    ctx.response.status = 400;
    ctx.response.body = { error: "assetType must be stamp or signature" };
    return;
  }
  if (!ALLOWED_TYPES.has(contentType)) {
    ctx.response.status = 400;
    ctx.response.body = {
      error: "contentType must be image/png, image/jpeg, or image/webp",
    };
    return;
  }
  const kind = assetType as "stamp" | "signature";
  const ext = extFromContentType(contentType);
  const objectKey = buildProfessionalObjectKey(id, profRole, kind, ext);
  try {
    const putUrl = await r2PresignedPutUrl(objectKey, contentType, 600);
    ctx.response.status = 200;
    ctx.response.body = {
      ok: true,
      putUrl,
      key: objectKey,
      maxBytes: MAX_BYTES,
      contentType,
    };
  } catch (e) {
    console.error("[professional-assets] presign error:", e);
    ctx.response.status = 500;
    ctx.response.body = {
      error: e instanceof Error ? e.message : "Presign failed",
    };
  }
});

/**
 * POST /api/auth/professional-assets/complete
 * Body: { assetType, key, contentType, byteSize: number } after browser PUT to presigned URL.
 */
router.post("/api/auth/professional-assets/complete", async (ctx) => {
  const id = uid(ctx);
  if (!id) {
    ctx.response.status = 401;
    ctx.response.body = { error: "Unauthorized" };
    return;
  }
  const r = roleLower(ctx);
  const profRole = professionalAssetKind(r);
  if (!profRole) {
    ctx.response.status = 403;
    ctx.response.body = { error: "Only doctors and pharmacists" };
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
  const assetType = String(body.assetType || "").toLowerCase();
  const key = String(body.key || "");
  const contentType = String(body.contentType || "")
    .split(";")[0]
    .trim()
    .toLowerCase();
  const byteSize = Number(body.byteSize);
  if (assetType !== "stamp" && assetType !== "signature") {
    ctx.response.status = 400;
    ctx.response.body = { error: "assetType must be stamp or signature" };
    return;
  }
  if (!key || !key.startsWith("professional/") || !ALLOWED_TYPES.has(contentType)) {
    ctx.response.status = 400;
    ctx.response.body = { error: "Invalid key or contentType" };
    return;
  }
  if (
    !Number.isFinite(byteSize) || byteSize < 1 || byteSize > MAX_BYTES
  ) {
    ctx.response.status = 400;
    ctx.response.body = { error: `byteSize must be 1–${MAX_BYTES}` };
    return;
  }
  const kind = assetType as "stamp" | "signature";
  const ext = extFromContentType(contentType);
  const expectedKey = buildProfessionalObjectKey(id, profRole, kind, ext);
  if (key !== expectedKey) {
    ctx.response.status = 403;
    ctx.response.body = { error: "Key does not match this session" };
    return;
  }
  const col = columnFor(profRole, kind);
  try {
    const prev = await postgresService.query(
      `SELECT ${col}::text AS k FROM auth.users WHERE id = $1::uuid LIMIT 1`,
      [id],
    );
    const oldKey = (prev.rows[0] as { k?: string } | undefined)?.k;
    if (oldKey && oldKey !== key) {
      try {
        await r2DeleteObject(oldKey);
      } catch (e) {
        console.warn("[professional-assets] could not delete old R2 object:", e);
      }
    }
    await postgresService.query(
      `UPDATE auth.users SET ${col} = $2, updated_at = NOW() WHERE id = $1::uuid`,
      [id, key],
    );
    const previewUrl = await r2PresignedGetUrl(key);
    ctx.response.status = 200;
    ctx.response.body = { ok: true, key, url: previewUrl };
  } catch (e) {
    console.error("[professional-assets] complete error:", e);
    ctx.response.status = 500;
    ctx.response.body = {
      error: e instanceof Error ? e.message : "Complete failed",
    };
  }
});

/**
 * POST /api/auth/professional-assets
 * Body: { assetType: "stamp"|"signature", contentType: string, dataBase64: string }
 * Legacy server-side upload (TLS from API to R2). Prefer /presign + /complete from the browser.
 */
router.post("/api/auth/professional-assets", async (ctx) => {
  const id = uid(ctx);
  if (!id) {
    ctx.response.status = 401;
    ctx.response.body = { error: "Unauthorized" };
    return;
  }

  const r = roleLower(ctx);
  const profRoleUpload = professionalAssetKind(r);
  if (!profRoleUpload) {
    ctx.response.status = 403;
    ctx.response.body = { error: "Only doctors and pharmacists can upload" };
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

  const assetType = String(body.assetType || "").toLowerCase();
  const contentType = String(body.contentType || "")
    .split(";")[0]
    .trim()
    .toLowerCase();
  const dataBase64 = String(body.dataBase64 || "");

  if (assetType !== "stamp" && assetType !== "signature") {
    ctx.response.status = 400;
    ctx.response.body = { error: "assetType must be stamp or signature" };
    return;
  }
  if (!ALLOWED_TYPES.has(contentType)) {
    ctx.response.status = 400;
    ctx.response.body = {
      error: "contentType must be image/png, image/jpeg, or image/webp",
    };
    return;
  }
  if (!dataBase64) {
    ctx.response.status = 400;
    ctx.response.body = { error: "dataBase64 is required" };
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
    ctx.response.body = { error: `File must be 1 byte–${MAX_BYTES} bytes` };
    return;
  }

  const kind = assetType as "stamp" | "signature";
  const ext = extFromContentType(contentType);
  const objectKey = buildProfessionalObjectKey(id, profRoleUpload, kind, ext);
  const col = columnFor(profRoleUpload, kind);

  try {
    // Replace existing object: delete old key if different (optional: query first)
    const prev = await postgresService.query(
      `SELECT ${col}::text AS k FROM auth.users WHERE id = $1::uuid LIMIT 1`,
      [id],
    );
    const oldKey = (prev.rows[0] as { k?: string } | undefined)?.k;
    if (oldKey && oldKey !== objectKey) {
      try {
        await r2DeleteObject(oldKey);
      } catch (e) {
        console.warn("[professional-assets] could not delete old R2 object:", e);
      }
    }

    await r2PutObject(objectKey, bytes, contentType);
    await postgresService.query(
      `UPDATE auth.users SET ${col} = $2, updated_at = NOW() WHERE id = $1::uuid`,
      [id, objectKey],
    );

    const previewUrl = await r2PresignedGetUrl(objectKey);
    ctx.response.status = 200;
    ctx.response.body = {
      ok: true,
      key: objectKey,
      url: previewUrl,
    };
  } catch (e) {
    console.error("[professional-assets] POST error:", e);
    ctx.response.status = 500;
    ctx.response.body = {
      error: e instanceof Error ? e.message : "Upload failed",
    };
  }
});

/**
 * DELETE /api/auth/professional-assets?assetType=stamp|signature
 */
router.delete("/api/auth/professional-assets", async (ctx) => {
  const user = uid(ctx);
  if (!user) {
    ctx.response.status = 401;
    ctx.response.body = { error: "Unauthorized" };
    return;
  }

  const r = roleLower(ctx);
  const profRoleDel = professionalAssetKind(r);
  if (!profRoleDel) {
    ctx.response.status = 403;
    ctx.response.body = { error: "Forbidden" };
    return;
  }

  if (!r2IsConfigured()) {
    ctx.response.status = 503;
    ctx.response.body = { error: "R2 storage is not configured" };
    return;
  }

  const assetType = (ctx.request.url.searchParams.get("assetType") || "")
    .toLowerCase();
  if (assetType !== "stamp" && assetType !== "signature") {
    ctx.response.status = 400;
    ctx.response.body = { error: "assetType=stamp|signature required" };
    return;
  }

  const kind = assetType as "stamp" | "signature";
  const col = columnFor(profRoleDel, kind);

  try {
    const prev = await postgresService.query(
      `SELECT ${col}::text AS k FROM auth.users WHERE id = $1::uuid LIMIT 1`,
      [user],
    );
    const oldKey = (prev.rows[0] as { k?: string } | undefined)?.k;
    if (oldKey) {
      await r2DeleteObject(oldKey);
    }
    await postgresService.query(
      `UPDATE auth.users SET ${col} = NULL, updated_at = NOW() WHERE id = $1::uuid`,
      [user],
    );
    ctx.response.body = { ok: true };
  } catch (e) {
    console.error("[professional-assets] DELETE error:", e);
    ctx.response.status = 500;
    ctx.response.body = {
      error: e instanceof Error ? e.message : "Delete failed",
    };
  }
});

export { router as professionalAssetsRoutes };
