import * as jose from "https://deno.land/x/jose@v4.15.5/index.ts";
import { config } from "../../../shared/config/env.ts";
import { sessionService } from "./sessionService.ts";
import { postgresService } from "../../../shared//services/postgresService.ts";
import { compareJwtClaimsToAuthUsersRow } from "./authClaimsComparison.ts";

export interface TokenPayload {
  sub: string;
  email: string;
  role: string;
  tenant_id?: string;
  session_id?: string;
  iss: string;
  aud: string;
  iat: number;
  exp: number;
  jti?: string;
}

export interface TokenValidationResult {
  valid: boolean;
  payload?: TokenPayload;
  session_id?: string;
  error?: string;
}

// Re-export the pure comparator + verdict so existing callers / tests that
// imported from this module keep working. The actual implementation lives in
// `authClaimsComparison.ts` (a zero-dependency leaf so tests don't drag the
// full auth service graph through type-check).
export {
  compareJwtClaimsToAuthUsersRow,
} from "./authClaimsComparison.ts";
export type { AuthUsersClaimComparison } from "./authClaimsComparison.ts";

function isJwtExpiredLike(error: unknown): boolean {
  if (typeof error !== "object" || error === null) return false;
  const e = error as { code?: string; name?: string };
  return (
    e.code === "ERR_JWT_EXPIRED" ||
    e.name === "JWTExpired" ||
    String(error).includes('"exp" claim')
  );
}

export class EnhancedJWTService {
  private secret: Uint8Array;

  constructor() {
    const secretString = config.JWT_SECRET;
    if (!secretString) {
      throw new Error("JWT_SECRET is required");
    }
    this.secret = new TextEncoder().encode(secretString);
  }

  private async hashToken(token: string): Promise<string> {
    const encoder = new TextEncoder();
    const data = encoder.encode(token);
    const hashBuffer = await crypto.subtle.digest("SHA-256", data);
    const hashArray = Array.from(new Uint8Array(hashBuffer));
    return hashArray.map((b) => b.toString(16).padStart(2, "0")).join("");
  }

  /** SHA-256 hex of the raw access token (same algorithm as session / blacklist rows). */
  async accessTokenSha256(token: string): Promise<string> {
    return await this.hashToken(token);
  }

  /**
   * ✅ FIX: Dynamic tenant_id lookup from user_tenants table
   */
  private async getTenantIdForUser(userId: string): Promise<string | null> {
    try {
      // Slice 8.5: type the row so `result.rows[0].tenant_id` is `string`
      // instead of the `unknown` we got from `postgresService.query`'s
      // `Record<string, unknown>` shape.
      const result = (await postgresService.query(
        "SELECT tenant_id FROM public.user_tenants WHERE user_id = $1 AND is_primary = true AND is_active = true LIMIT 1",
        [userId],
      )) as unknown as { rows: { tenant_id: string }[]; rowCount?: number };

      if (result.rows.length > 0) {
        console.log(
          "✅ Found primary tenant for user:",
          userId,
          "-> tenant_id:",
          result.rows[0].tenant_id,
        );
        return result.rows[0].tenant_id;
      }

      console.warn("⚠️ No primary tenant found for user:", userId);
      return null;
    } catch (error) {
      console.error("❌ Error looking up tenant for user:", userId, error);
      return null;
    }
  }

  /**
   * ✅ FIXED: Pass tenant_id to sessionService.createSession()
   */
  async createToken(
    userId: string,
    email: string,
    role: string,
    ipAddress?: string,
    userAgent?: string,
  ): Promise<{
    token: string;
    sessionId: string;
    expiresAt: Date;
    tenantId: string | null;
  }> {
    // ✅ Dynamically look up tenant_id
    const tenantId = await this.getTenantIdForUser(userId);

    if (!tenantId) {
      throw new Error("Cannot create session: user has no tenant assigned");
    }

    const sessionId = crypto.randomUUID();
    const jti = crypto.randomUUID();
    const expiresAt = new Date(Date.now() + 24 * 60 * 60 * 1000);

    const payload = {
      sub: userId,
      email: email,
      role: role,
      tenant_id: tenantId,
      session_id: sessionId,
      jti: jti,
      iss: "luxmed-auth",
      aud: "luxmed-app",
      iat: Math.floor(Date.now() / 1000),
      exp: Math.floor(expiresAt.getTime() / 1000),
    };

    console.log("🔐 Creating JWT token:", {
      userId,
      email,
      role,
      tenantId,
      sessionId,
    });

    const token = await new jose.SignJWT(payload)
      .setProtectedHeader({ alg: "HS256" })
      .setIssuedAt()
      .setExpirationTime("24h")
      .sign(this.secret);

    const tokenHash = await this.hashToken(token);

    // ✅ CRITICAL FIX: Pass tenantId to createSession!
    await sessionService.createSession(
      userId,
      tenantId,
      tokenHash,
      expiresAt,
      ipAddress,
      userAgent,
    );

    try {
      const { tokenRotationService } =
        await import("./tokenRotationService.ts");
      await tokenRotationService.scheduleTokenRotation({
        userId,
        tokenHash,
        sessionId,
        expiresAt: expiresAt.toISOString(),
        rotationScheduledAt: new Date().toISOString(),
        ipAddress,
        userAgent,
      });
    } catch (error) {
      console.error("Error scheduling token rotation:", error);
    }

    return { token, sessionId, expiresAt, tenantId };
  }

  /**
   * Marketplace (and other) sessions that use a fixed partition tenant without
   * `user_tenants` membership — see migration_136 / marketplaceSessionTenant.ts.
   */
  async createTokenWithTenantId(
    userId: string,
    email: string,
    role: string,
    tenantId: string,
    ipAddress?: string,
    userAgent?: string,
  ): Promise<{
    token: string;
    sessionId: string;
    expiresAt: Date;
    tenantId: string;
  }> {
    const sessionId = crypto.randomUUID();
    const jti = crypto.randomUUID();
    const expiresAt = new Date(Date.now() + 24 * 60 * 60 * 1000);

    const payload = {
      sub: userId,
      email,
      role,
      tenant_id: tenantId,
      session_id: sessionId,
      jti,
      iss: "luxmed-auth",
      aud: "luxmed-app",
      iat: Math.floor(Date.now() / 1000),
      exp: Math.floor(expiresAt.getTime() / 1000),
    };

    const token = await new jose.SignJWT(payload)
      .setProtectedHeader({ alg: "HS256" })
      .setIssuedAt()
      .setExpirationTime("24h")
      .sign(this.secret);

    const tokenHash = await this.hashToken(token);
    await sessionService.createSession(
      userId,
      tenantId,
      tokenHash,
      expiresAt,
      ipAddress,
      userAgent,
    );

    return { token, sessionId, expiresAt, tenantId };
  }

  /**
   * Cross-check JWT claims against the current `auth.users` row.
   *
   * The blacklist / `auth.jwt_sessions` checks alone are not enough: a JWT can
   * outlive a user record (deletion / re-registration with a different role /
   * promotion-demotion). Without this re-fetch we trust whatever role + email
   * were stamped into the token at login time, which means an old browser tab
   * with a stale localStorage token keeps the original role for the full TTL.
   *
   * Failure modes:
   * - User row missing for `payload.sub` → reject ("STALE_TOKEN_USER_MISSING").
   * - DB role / email differs from JWT claim → reject ("STALE_TOKEN_CLAIM_MISMATCH").
   * - DB error → fail OPEN (return null), so a transient outage cannot
   *   stampede every authenticated user out at once. The blacklist + session
   *   checks above remain the primary defenses; this one is defense-in-depth.
   *
   * @returns null on success (claims match), otherwise the error string.
   */
  private async verifyClaimsMatchAuthUsers(
    payload: TokenPayload,
    ipAddress?: string,
  ): Promise<string | null> {
    let dbUser: { email: string | null; role: string | null } | null = null;
    try {
      const result = await postgresService.query(
        "SELECT id, email, role FROM auth.users WHERE id = $1 LIMIT 1",
        [payload.sub],
      );
      if (result.rows.length > 0) {
        const row = result.rows[0] as {
          id: string;
          email: string | null;
          role: string | null;
        };
        dbUser = {
          email: row.email == null ? null : String(row.email),
          role: row.role == null ? null : String(row.role),
        };
      }
    } catch (error) {
      // Fail open: never lock everyone out because Postgres hiccupped.
      // The blacklist + active-session checks above are still authoritative.
      console.warn(
        "[verifyToken] auth.users cross-check skipped (DB error):",
        error instanceof Error ? error.message : String(error),
      );
      return null;
    }

    const verdict = compareJwtClaimsToAuthUsersRow(payload, dbUser);
    if (verdict === "match") return null;

    if (payload.tenant_id) {
      const action =
        verdict === "missing"
          ? "STALE_TOKEN_USER_MISSING"
          : "STALE_TOKEN_CLAIM_MISMATCH";
      await sessionService.logSecurityEvent(
        payload.sub,
        payload.tenant_id,
        action,
        ipAddress,
        undefined,
        {
          jwt_email: payload.email,
          jwt_role: payload.role,
          db_email: dbUser?.email ?? null,
          db_role: dbUser?.role ?? null,
        },
      );
    }
    return verdict === "missing"
      ? "User no longer exists"
      : "Token claims do not match current user";
  }

  async verifyToken(
    token: string,
    ipAddress?: string,
  ): Promise<TokenValidationResult> {
    try {
      const { payload } = await jose.jwtVerify(token, this.secret, {
        issuer: "luxmed-auth",
        audience: "luxmed-app",
      });

      const tokenHash = await this.hashToken(token);
      // Slice 8.5: djwt/jose's `JWTPayload` only declares the standard
      // registered claims (sub/iss/aud/exp/...). Our app-level claims
      // (`email`, `role`, `tenant_id`, ...) live on `TokenPayload`. The two
      // types don't structurally overlap on those fields, so we cast through
      // `unknown` to make the intent explicit.
      const claims = payload as unknown as TokenPayload;
      const tenantId = claims.tenant_id;

      const isBlacklisted = await sessionService.isTokenBlacklisted(
        tokenHash,
        tenantId,
      );
      if (isBlacklisted) {
        return { valid: false, error: "Token is blacklisted" };
      }

      const session = await sessionService.getActiveSession(
        tokenHash,
        tenantId,
      );
      if (!session) {
        return { valid: false, error: "Session not found or expired" };
      }

      // Defense in depth: confirm the JWT's role/email still match auth.users.
      // Without this, a JWT issued before a role change keeps the old role for
      // its full TTL even though the DB row has been updated underneath.
      const claimError = await this.verifyClaimsMatchAuthUsers(
        claims,
        ipAddress,
      );
      if (claimError) {
        return { valid: false, error: claimError };
      }

      if (session.session_id) {
        await sessionService.updateSessionLastUsed(
          session.session_id,
          tenantId,
        );
      }

      return {
        valid: true,
        payload: claims,
        session_id: session.session_id,
      };
    } catch (error) {
      if (isJwtExpiredLike(error)) {
        return { valid: false, error: "Token expired" };
      }
      console.error("JWT verification error:", error);
      const msg = error instanceof Error ? error.message : String(error);
      return { valid: false, error: msg };
    }
  }

  async refreshToken(
    oldToken: string,
    ipAddress?: string,
    userAgent?: string,
  ): Promise<{
    token: string;
    sessionId: string;
    expiresAt: Date;
    tenantId: string | null;
  } | null> {
    const validation = await this.verifyToken(oldToken, ipAddress);

    if (!validation.valid || !validation.payload) {
      return null;
    }

    const { sub, email, role, tenant_id } = validation.payload;

    if (!tenant_id) {
      console.error("Cannot refresh token: no tenant_id in payload");
      return null;
    }

    const oldTokenHash = await this.hashToken(oldToken);
    const oldExpMs = validation.payload.exp * 1000;
    await sessionService.blacklistToken(
      oldTokenHash,
      sub,
      tenant_id,
      "TOKEN_REFRESHED",
      new Date(oldExpMs),
    );

    if (validation.session_id) {
      await sessionService.deactivateSession(
        validation.session_id,
        sub,
        tenant_id,
        "TOKEN_REFRESHED",
      );
    }

    const newTokenData = await this.createToken(
      sub,
      email,
      role,
      ipAddress,
      userAgent,
    );

    await sessionService.logSecurityEvent(
      sub,
      tenant_id,
      "TOKEN_REFRESHED",
      ipAddress,
      userAgent,
      {
        old_session_id: validation.session_id,
        new_session_id: newTokenData.sessionId,
      },
    );

    return newTokenData;
  }

  async revokeToken(
    token: string,
    userId?: string,
    reason: string = "USER_REVOKED",
  ): Promise<boolean> {
    try {
      const tokenHash = await this.hashToken(token);
      const validation = await this.verifyToken(token);

      let resolvedUserId = userId;
      if (!resolvedUserId) {
        if (!validation.valid || !validation.payload) return false;
        resolvedUserId = validation.payload.sub;
      }

      let tenantId: string | undefined =
        validation.valid && validation.payload?.tenant_id
          ? validation.payload.tenant_id
          : undefined;

      if (!tenantId) {
        const tenant = await this.getTenantIdForUser(resolvedUserId);
        if (!tenant) {
          console.error("Cannot revoke token: no tenant found for user");
          return false;
        }
        tenantId = tenant;
      }

      const session = await sessionService.getActiveSession(tokenHash, tenantId);
      const expiresAt =
        validation.valid && validation.payload
          ? new Date(validation.payload.exp * 1000)
          : session
            ? new Date(session.expires_at)
            : new Date(Date.now() + 24 * 60 * 60 * 1000);

      await sessionService.blacklistToken(
        tokenHash,
        resolvedUserId,
        tenantId,
        reason,
        expiresAt,
      );
      if (session) {
        await sessionService.deactivateSession(
          session.session_id,
          resolvedUserId,
          tenantId,
          reason,
        );
      }

      return true;
    } catch (error) {
      console.error("Error revoking token:", error);
      return false;
    }
  }

  async revokeAllUserTokens(
    userId: string,
    reason: string = "SECURITY_REVOCATION",
  ): Promise<boolean> {
    try {
      const tenantId = await this.getTenantIdForUser(userId);
      if (!tenantId) {
        console.error("Cannot revoke tokens: no tenant found for user");
        return false;
      }

      const sessions = await sessionService.getUserSessions(userId, tenantId);

      for (const session of sessions) {
        await sessionService.blacklistToken(
          session.token_hash,
          userId,
          tenantId,
          reason,
          new Date(session.expires_at),
        );
      }

      await sessionService.deactivateAllUserSessions(userId, tenantId, reason);
      return true;
    } catch (error) {
      console.error("Error revoking all user tokens:", error);
      return false;
    }
  }

  async cleanupExpiredTokens(): Promise<void> {
    try {
      await sessionService.cleanupExpiredSessions();
      console.log("Token cleanup completed");
    } catch (error) {
      console.error("Error during token cleanup:", error);
    }
  }
}

export const enhancedJwtService = new EnhancedJWTService();
