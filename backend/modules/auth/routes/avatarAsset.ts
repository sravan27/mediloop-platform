/**
 * User profile photo: upload to R2, store key on auth.users.avatar_r2_key.
 * Prefer POST /presign → browser PUT → POST /complete (no server→storage TLS for bytes).
 * Legacy: POST JSON { contentType, dataBase64 }.
 * DELETE — remove object and clear column.
 */
import { Context, Router } from "https://deno.land/x/oak@v12.6.1/mod.ts";
import { postgresService } from "../../../shared/services/postgresService.ts";
import {
  buildAvatarObjectKey,
  r2DeleteObject,
  r2IsConfigured,
  r2PresignedGetUrl,
  r2PresignedPutUrl,
  r2PutObject,
} from "../../../shared/services/r2StorageService.ts";

const router = new Router();

const MAX_BYTES = 5 * 1024 * 1024; // 5 MiB
const ALLOWED_TYPES = new Set([
  "image/png",
  "image/jpeg",
  "image/jpg",
  "image/webp",
]);

type JwtUser = { id?: string };

function uid(ctx: Context): string | null {
  return ((ctx.state.user as JwtUser | undefined)?.id) ?? null;
}

function extFromContentType(ct: string): string {
  const t = ct.split(";")[0].trim().toLowerCase();
  if (t === "image/png") return "png";
  if (t === "image/jpeg" || t === "image/jpg") return "jpg";
  if (t === "image/webp") return "webp";
  return "png";
}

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
 * POST /api/auth/avatar/presign
 * Body: { contentType } — browser PUTs file to putUrl, then POST /complete.
 */
router.post("/api/auth/avatar/presign", async (ctx) => {
  const id = uid(ctx);
  if (!id) {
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
  const contentType = String(body.contentType || body.content_type || "")
    .split(";")[0]
    .trim()
    .toLowerCase();
  if (!ALLOWED_TYPES.has(contentType)) {
    ctx.response.status = 400;
    ctx.response.body = {
      error: "contentType must be image/png, image/jpeg, or image/webp",
    };
    return;
  }
  const ext = extFromContentType(contentType);
  const objectKey = buildAvatarObjectKey(id, ext);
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
    console.error("[avatar] presign error:", e);
    ctx.response.status = 500;
    ctx.response.body = {
      error: e instanceof Error ? e.message : "Presign failed",
    };
  }
});

/**
 * POST /api/auth/avatar/complete
 * Body: { key, contentType, byteSize } after browser PUT.
 */
router.post("/api/auth/avatar/complete", async (ctx) => {
  const id = uid(ctx);
  if (!id) {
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
  const keyFromBody = String(body.key || "").trim();
  const contentType = String(body.contentType || body.content_type || "")
    .split(";")[0]
    .trim()
    .toLowerCase();
  const byteSize = Number(body.byte_size ?? body.byteSize);

  if (!keyFromBody || !keyFromBody.startsWith("avatars/")) {
    ctx.response.status = 400;
    ctx.response.body = { error: "Invalid key" };
    return;
  }
  if (!ALLOWED_TYPES.has(contentType)) {
    ctx.response.status = 400;
    ctx.response.body = {
      error: "contentType must be image/png, image/jpeg, or image/webp",
    };
    return;
  }
  if (
    !Number.isFinite(byteSize) || byteSize < 1 || byteSize > MAX_BYTES
  ) {
    ctx.response.status = 400;
    ctx.response.body = { error: `byteSize must be 1–${MAX_BYTES}` };
    return;
  }

  const ext = extFromContentType(contentType);
  const expectedKey = buildAvatarObjectKey(id, ext);
  if (keyFromBody !== expectedKey) {
    ctx.response.status = 403;
    ctx.response.body = { error: "Key does not match this session" };
    return;
  }

  try {
    const prev = await postgresService.query(
      `SELECT avatar_r2_key::text AS k FROM auth.users WHERE id = $1::uuid LIMIT 1`,
      [id],
    );
    const oldKey = (prev.rows[0] as { k?: string } | undefined)?.k;
    if (oldKey && oldKey !== expectedKey) {
      try {
        await r2DeleteObject(oldKey);
      } catch (e) {
        console.warn("[avatar] could not delete old R2 object:", e);
      }
    }

    await postgresService.query(
      `UPDATE auth.users SET avatar_r2_key = $2, updated_at = NOW() WHERE id = $1::uuid`,
      [id, expectedKey],
    );

    const previewUrl = await r2PresignedGetUrl(expectedKey);
    ctx.response.status = 200;
    ctx.response.body = {
      ok: true,
      key: expectedKey,
      url: previewUrl,
    };
  } catch (e) {
    console.error("[avatar] complete error:", e);
    ctx.response.status = 500;
    ctx.response.body = {
      error: e instanceof Error ? e.message : "Complete failed",
    };
  }
});

/** Legacy — POST JSON { contentType, dataBase64 }; prefer /presign + browser PUT + /complete. */
router.post("/api/auth/avatar", async (ctx) => {
  const id = uid(ctx);
  if (!id) {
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

  const contentType = String(body.contentType || "")
    .split(";")[0]
    .trim()
    .toLowerCase();
  const dataBase64 = String(body.dataBase64 || "");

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

  const ext = extFromContentType(contentType);
  const objectKey = buildAvatarObjectKey(id, ext);

  try {
    const prev = await postgresService.query(
      `SELECT avatar_r2_key::text AS k FROM auth.users WHERE id = $1::uuid LIMIT 1`,
      [id],
    );
    const oldKey = (prev.rows[0] as { k?: string } | undefined)?.k;
    if (oldKey && oldKey !== objectKey) {
      try {
        await r2DeleteObject(oldKey);
      } catch (e) {
        console.warn("[avatar] could not delete old R2 object:", e);
      }
    }

    await r2PutObject(objectKey, bytes, contentType);
    await postgresService.query(
      `UPDATE auth.users SET avatar_r2_key = $2, updated_at = NOW() WHERE id = $1::uuid`,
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
    console.error("[avatar] POST error:", e);
    ctx.response.status = 500;
    ctx.response.body = {
      error: e instanceof Error ? e.message : "Upload failed",
    };
  }
});

router.delete("/api/auth/avatar", async (ctx) => {
  const id = uid(ctx);
  if (!id) {
    ctx.response.status = 401;
    ctx.response.body = { error: "Unauthorized" };
    return;
  }

  if (!r2IsConfigured()) {
    ctx.response.status = 503;
    ctx.response.body = { error: "R2 storage is not configured" };
    return;
  }

  try {
    const prev = await postgresService.query(
      `SELECT avatar_r2_key::text AS k FROM auth.users WHERE id = $1::uuid LIMIT 1`,
      [id],
    );
    const oldKey = (prev.rows[0] as { k?: string } | undefined)?.k;
    if (oldKey) {
      try {
        await r2DeleteObject(oldKey);
      } catch (e) {
        console.warn("[avatar] could not delete R2 object:", e);
      }
    }
    await postgresService.query(
      `UPDATE auth.users SET avatar_r2_key = NULL, updated_at = NOW() WHERE id = $1::uuid`,
      [id],
    );
    ctx.response.body = { ok: true };
  } catch (e) {
    console.error("[avatar] DELETE error:", e);
    ctx.response.status = 500;
    ctx.response.body = {
      error: e instanceof Error ? e.message : "Delete failed",
    };
  }
});

export { router as avatarAssetRoutes };
