import { databaseService } from "../../../shared/services/databaseService.ts";
import { postgresService } from "../../../shared/services/postgresService.ts";
import { enhancedJwtService } from "../../auth/services/enhancedJwtService.ts";
import { MARKETPLACE_SESSION_TENANT_ID } from "../constants/marketplaceSessionTenant.ts";
import {
  ensureMarketplaceCustomerRecords,
  getConsentPreferences,
  getCustomerProfile,
  MarketplaceProfileNotActiveError,
  toMarketplaceSessionBody,
} from "./marketplaceCustomerProfileService.ts";

export type MarketplaceAuthTokens = {
  access_token: string;
  token_type: "Bearer";
  expires_in: number;
  session_id: string;
  expires_at: string;
};

export class MarketplaceCustomerAuthService {
  async login(
    email: string,
    password: string,
    ipAddress?: string,
    userAgent?: string,
  ): Promise<{
    tokens: MarketplaceAuthTokens;
    session: ReturnType<typeof toMarketplaceSessionBody>;
  }> {
    const user = await databaseService.verifyUserPassword(email, password);

    if (!user.email_verified) {
      const err = new Error("EMAIL_NOT_VERIFIED");
      (err as Error & { code: string }).code = "EMAIL_NOT_VERIFIED";
      throw err;
    }

    const hadProfile = Boolean(await getCustomerProfile(user.id));
    const { profile, consents } = await ensureMarketplaceCustomerRecords(
      user.id,
      {
        profileOrigin: hadProfile ? "unknown" : "sso_link",
        displayName: user.full_name ?? null,
        touchLogin: true,
      },
    );

    const tokenData = await enhancedJwtService.createTokenWithTenantId(
      user.id,
      user.email,
      user.role,
      MARKETPLACE_SESSION_TENANT_ID,
      ipAddress,
      userAgent,
    );

    const tokens: MarketplaceAuthTokens = {
      access_token: tokenData.token,
      token_type: "Bearer",
      expires_in: 86400,
      session_id: tokenData.sessionId,
      expires_at: tokenData.expiresAt.toISOString(),
    };

    const session = toMarketplaceSessionBody(
      profile,
      consents,
      { id: user.id, email: user.email, full_name: user.full_name },
      true,
    );

    return { tokens, session };
  }

  async getSessionForUserId(userId: string): Promise<
    ReturnType<typeof toMarketplaceSessionBody>
  > {
    const userRows = await postgresService.query(
      `SELECT id::text, email, full_name FROM auth.users WHERE id = $1::uuid LIMIT 1`,
      [userId],
    );
    if (!userRows.rows.length) {
      throw new Error("User not found");
    }
    const user = userRows.rows[0] as {
      id: string;
      email: string;
      full_name: string | null;
    };
    const profile = await getCustomerProfile(userId);
    if (!profile) {
      return {
        authenticated: true,
        user: {
          id: user.id,
          email: user.email,
          displayName: user.full_name ?? null,
        },
        marketplaceProfile: null,
        consents: null,
      };
    }
    assertProfileAllowsMarketplaceAuth(profile);
    const consents = await getConsentPreferences(userId);
    if (!consents) {
      throw new Error("Marketplace consent row missing");
    }
    return toMarketplaceSessionBody(
      profile,
      consents,
      { id: user.id, email: user.email, full_name: user.full_name },
      true,
    );
  }

  /** Issue marketplace JWT + safe session body (SSO token exchange, login). */
  async issueSessionForUserId(
    userId: string,
    options: {
      profileOrigin?: "sso_link" | "unknown";
      ipAddress?: string;
      userAgent?: string;
    } = {},
  ): Promise<{
    tokens: MarketplaceAuthTokens;
    session: ReturnType<typeof toMarketplaceSessionBody>;
  }> {
    const userRows = await postgresService.query(
      `SELECT id::text, email, full_name, role, email_verified
       FROM auth.users WHERE id = $1::uuid LIMIT 1`,
      [userId],
    );
    if (!userRows.rows.length) {
      throw new Error("User not found");
    }
    const user = userRows.rows[0] as {
      id: string;
      email: string;
      full_name: string | null;
      role: string;
      email_verified: boolean;
    };
    if (!user.email_verified) {
      const err = new Error("EMAIL_NOT_VERIFIED");
      (err as Error & { code: string }).code = "EMAIL_NOT_VERIFIED";
      throw err;
    }

    const hadProfile = Boolean(await getCustomerProfile(user.id));
    const { profile, consents } = await ensureMarketplaceCustomerRecords(
      user.id,
      {
        profileOrigin: hadProfile
          ? "unknown"
          : (options.profileOrigin ?? "sso_link"),
        displayName: user.full_name ?? null,
        touchLogin: true,
      },
    );

    if (!hadProfile && (options.profileOrigin ?? "sso_link") === "sso_link") {
      await postgresService.query(
        `UPDATE marketplace.customer_profiles
         SET profile_origin = 'sso_link', updated_at = now()
         WHERE user_id = $1::uuid AND profile_origin = 'unknown'`,
        [user.id],
      );
    }

    const tokenData = await enhancedJwtService.createTokenWithTenantId(
      user.id,
      user.email,
      user.role,
      MARKETPLACE_SESSION_TENANT_ID,
      options.ipAddress,
      options.userAgent,
    );

    const tokens: MarketplaceAuthTokens = {
      access_token: tokenData.token,
      token_type: "Bearer",
      expires_in: 86400,
      session_id: tokenData.sessionId,
      expires_at: tokenData.expiresAt.toISOString(),
    };

    const session = toMarketplaceSessionBody(
      profile,
      consents,
      { id: user.id, email: user.email, full_name: user.full_name },
      true,
    );

    return { tokens, session };
  }

  async logout(bearerToken: string): Promise<void> {
    const verification = await enhancedJwtService.verifyToken(bearerToken);
    if (verification.valid && verification.payload?.sub) {
      await enhancedJwtService.revokeToken(
        bearerToken,
        verification.payload.sub,
        "MARKETPLACE_LOGOUT",
      );
    }
  }
}

function assertProfileAllowsMarketplaceAuth(
  profile: { status: string },
): void {
  if (profile.status === "suspended" || profile.status === "closed") {
    throw new MarketplaceProfileNotActiveError(
      profile.status as "suspended" | "closed",
    );
  }
}

export const marketplaceCustomerAuthService = new MarketplaceCustomerAuthService();
