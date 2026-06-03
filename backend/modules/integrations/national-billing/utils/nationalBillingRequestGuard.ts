import type { Context } from "oak";
import { rejectForbiddenCredentialKeysInRequestBody } from "../../../../shared/utils/authUsersRequestBodyGuard.ts";

const NATIONAL_FORBIDDEN = new Set([
  "password",
  "cns_password",
  "cnspassword",
  "portal_password",
  "esante_password",
  "luxtrust_password",
  "docaposte_password",
  "national_portal_password",
]);

function normalizeKey(key: string): string {
  return key
    .replace(/([a-z0-9])([A-Z])/g, "$1_$2")
    .replace(/-/g, "_")
    .toLowerCase();
}

export function rejectNationalPortalSecretsInBody(
  ctx: Context,
  body: Record<string, unknown>,
): boolean {
  for (const key of Object.keys(body)) {
    if (NATIONAL_FORBIDDEN.has(normalizeKey(key))) {
      ctx.response.status = 400;
      ctx.response.body = {
        error: "Invalid request",
        message:
          "National portal passwords cannot be stored in Mediloop. Link using provider and establishment IDs only.",
      };
      return false;
    }
  }
  return rejectForbiddenCredentialKeysInRequestBody(ctx, body);
}
