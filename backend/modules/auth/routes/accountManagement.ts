/**
 * Account-management routes (Slice 8 of the Supabase → Neon migration).
 *
 * These two endpoints replace the front-end's direct calls to
 *   - `supabase.auth.updateUser({ password })` + `supabase.rpc('update_auth_method')`
 *   - `supabase.from('profiles').delete()` + `supabase.auth.admin.deleteUser()`
 *
 * Both targeted a Supabase project that no longer exists in this deployment;
 * `supabase.auth.admin.deleteUser` could never work from the browser anyway
 * (it needs the service-role key). The new routes are JWT-protected, run
 * against `auth.users`, and revoke the user's sessions on success.
 *
 * Routes:
 *   POST   /api/auth/change-password   { currentPassword, newPassword }
 *   DELETE /api/auth/me                                                (no body)
 */
import { Router } from "oak";
import { enhancedJwtService } from "../services/enhancedJwtService.ts";
import { passwordService } from "../services/passwordService.ts";
import { databaseService } from "../../../shared/services/databaseService.ts";
import { postgresService } from "../../../shared/services/postgresService.ts";
import { passwordResetRateLimiter } from "../../../shared/middleware/rateLimitMiddleware.ts";

const accountManagementRoutes = new Router();

interface AuthUserRow {
  id: string;
  email: string;
  password_hash: string;
  status: string;
}

/**
 * Bearer-token authorization shared by both routes. Kept as a structural
 * signature (no Oak `Context` type) to side-step a typing quirk in
 * `Router.post` overloads when extracting the handler param via
 * `Parameters<...>`.
 */
type BearerContext = {
  request: { headers: { get(name: string): string | null } };
  response: { status?: number; body?: unknown };
};

async function authorizeFromBearer(
  ctx: BearerContext,
): Promise<{ userId: string } | null> {
  const authHeader = ctx.request.headers.get("Authorization");
  if (!authHeader || !authHeader.startsWith("Bearer ")) {
    ctx.response.status = 401;
    ctx.response.body = { error: "Authorization header required" };
    return null;
  }
  const token = authHeader.substring(7);
  const verification = await enhancedJwtService.verifyToken(token);
  if (!verification.valid || !verification.payload?.sub) {
    ctx.response.status = 401;
    ctx.response.body = { error: verification.error || "Invalid token" };
    return null;
  }
  return { userId: verification.payload.sub };
}

/**
 * POST /api/auth/change-password
 *
 * Body: { currentPassword: string, newPassword: string }
 *
 * - Requires a valid Bearer JWT (drift-checked by `enhancedJwtService.verifyToken`).
 * - Verifies `currentPassword` against `auth.users.password_hash` (bcrypt).
 * - Validates `newPassword` against the shared password-strength policy.
 * - Hashes + persists the new password.
 * - Revokes ALL of the user's sessions; the caller must re-authenticate.
 */
accountManagementRoutes.post(
  "/api/auth/change-password",
  passwordResetRateLimiter,
  async (ctx) => {
    try {
      const auth = await authorizeFromBearer(ctx);
      if (!auth) return;

      const body = await ctx.request.body({ type: "json" }).value;
      const { currentPassword, newPassword } = body ?? {};

      if (
        typeof currentPassword !== "string" ||
        typeof newPassword !== "string" ||
        !currentPassword.length ||
        !newPassword.length
      ) {
        ctx.response.status = 400;
        ctx.response.body = {
          error: "currentPassword and newPassword are required",
        };
        return;
      }

      if (currentPassword === newPassword) {
        ctx.response.status = 400;
        ctx.response.body = {
          error: "New password must differ from the current password",
        };
        return;
      }

      const strength = passwordService.validatePasswordStrength(newPassword);
      if (!strength.isValid) {
        ctx.response.status = 400;
        ctx.response.body = {
          error: "Weak password",
          details: strength.errors,
        };
        return;
      }

      const userRow = (await postgresService.findUserById(auth.userId)) as
        | AuthUserRow
        | null;
      if (!userRow) {
        ctx.response.status = 404;
        ctx.response.body = { error: "User not found" };
        return;
      }
      if (userRow.status === "deleted") {
        ctx.response.status = 403;
        ctx.response.body = { error: "Account is deleted" };
        return;
      }

      const currentMatches = await passwordService.verifyPassword(
        currentPassword,
        userRow.password_hash,
      );
      if (!currentMatches) {
        ctx.response.status = 401;
        ctx.response.body = { error: "Current password is incorrect" };
        return;
      }

      // Reuse the canonical updater (bcrypt-hashes via passwordService).
      await databaseService.updateUserPassword(userRow.email, newPassword);

      // Force re-authentication everywhere after a successful password change.
      await enhancedJwtService.revokeAllUserTokens(auth.userId, "PASSWORD_CHANGE");

      ctx.response.body = {
        success: true,
        message: "Password updated. Please sign in again.",
      };
    } catch (error) {
      console.error("change-password error:", error);
      ctx.response.status = 500;
      ctx.response.body = { error: "Internal server error" };
    }
  },
);

/**
 * DELETE /api/auth/me
 *
 * - Requires a valid Bearer JWT.
 * - Soft-deletes the caller's row (`auth.users.status = 'deleted'`) via the
 *   existing `postgresService.deleteUser`.
 * - Revokes all of the user's sessions so the deleted JWT can't keep working.
 *
 * The legacy front end did this with `supabase.from('profiles').delete()` +
 * `supabase.auth.admin.deleteUser()`. The latter required a service-role key
 * and could never have worked from the browser; this route is the proper
 * server-side replacement.
 */
accountManagementRoutes.delete("/api/auth/me", async (ctx) => {
  try {
    const auth = await authorizeFromBearer(ctx);
    if (!auth) return;

    const deleted = await postgresService.deleteUser(auth.userId);
    if (!deleted) {
      ctx.response.status = 404;
      ctx.response.body = { error: "User not found" };
      return;
    }

    await enhancedJwtService.revokeAllUserTokens(auth.userId, "ACCOUNT_DELETION");

    ctx.response.body = {
      success: true,
      message: "Account deleted",
    };
  } catch (error) {
    console.error("delete-account error:", error);
    ctx.response.status = 500;
    ctx.response.body = { error: "Internal server error" };
  }
});

export { accountManagementRoutes };
