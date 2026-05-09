/**
 * Rejects credential-related JSON keys on endpoints that must not mutate auth secrets.
 * Plaintext `password` is allowed only on intentional registration / provisioning routes.
 */
import type { Context } from "https://deno.land/x/oak@v12.6.1/mod.ts";

const FORBIDDEN_NORMALIZED = new Set([
  "password_hash",
  "salt",
  "encrypted_password",
  "hashed_password",
]);

function normalizeKey(key: string): string {
  return key
    .replace(/([a-z0-9])([A-Z])/g, "$1_$2")
    .replace(/-/g, "_")
    .toLowerCase();
}

export function findForbiddenCredentialKeysInBody(
  body: Record<string, unknown>,
  options?: { allowPlaintextPassword?: boolean },
): string[] {
  const allowPwd = options?.allowPlaintextPassword === true;
  const found: string[] = [];
  for (const key of Object.keys(body)) {
    if (key === "__proto__" || key === "constructor") continue;
    const n = normalizeKey(key);
    if (!allowPwd && n === "password") {
      found.push(key);
      continue;
    }
    if (FORBIDDEN_NORMALIZED.has(n)) {
      found.push(key);
    }
  }
  return found;
}

/** Returns true if the body is acceptable; otherwise sets 400 on ctx and returns false. */
export function rejectForbiddenCredentialKeysInRequestBody(
  ctx: Context,
  body: Record<string, unknown>,
  options?: { allowPlaintextPassword?: boolean },
): boolean {
  const keys = findForbiddenCredentialKeysInBody(body, options);
  if (keys.length === 0) return true;
  ctx.response.status = 400;
  ctx.response.body = {
    error: "Invalid request",
    message:
      "Credential fields cannot be set via this endpoint. Use registration, team provisioning, or the password-change flow.",
    rejected_keys: keys,
  };
  return false;
}
