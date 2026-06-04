import { passwordService } from "../../auth/services/passwordService.ts";
import { databaseService } from "../../../shared/services/databaseService.ts";
import { postgresService } from "../../../shared/services/postgresService.ts";
import { emailService } from "../../../shared/services/emailService.ts";
import { config } from "../../../shared/config/env.ts";
import {
  ensureMarketplaceCustomerRecords,
} from "./marketplaceCustomerProfileService.ts";

const MARKETPLACE_ROLE = "marketplace_customer";

function marketplaceVerifyUrl(token: string): string {
  const base = (Deno.env.get("PUBLIC_MARKETPLACE_URL") ||
    Deno.env.get("NEXT_PUBLIC_MEDILOOP_MARKETPLACE_URL") ||
    config.PUBLIC_FRONTEND_URL ||
    "http://localhost:3004").replace(/\/$/, "");
  return `${base}/verify-email?token=${encodeURIComponent(token)}`;
}

export class MarketplaceCustomerRegistrationService {
  async register(
    email: string,
    password: string,
    fullName: string,
  ): Promise<{
    success: boolean;
    message: string;
    userId: string;
    email: string;
    requiresVerification: boolean;
  }> {
    const existing = await postgresService.query(
      `SELECT id::text, email_verified
       FROM auth.users WHERE lower(trim(email)) = lower(trim($1))
       LIMIT 1`,
      [email],
    );

    if (existing.rows.length > 0) {
      const row = existing.rows[0] as {
        id: string;
        email_verified: boolean;
      };
      if (!row.email_verified) {
        await ensureMarketplaceCustomerRecords(row.id, {
          profileOrigin: "public_signup",
          displayName: fullName,
        });
        await this.resendVerification(row.id, email);
        return {
          success: true,
          message:
            "Account already exists. Verification email resent. Please check your inbox.",
          userId: row.id,
          email,
          requiresVerification: true,
        };
      }
      throw new Error("User already exists with this email");
    }

    const userId = crypto.randomUUID();
    const passwordHash = await passwordService.hashPassword(password);

    await databaseService.createUserInAuthTable(
      userId,
      email,
      fullName,
      passwordHash,
      MARKETPLACE_ROLE,
    );

    await ensureMarketplaceCustomerRecords(userId, {
      profileOrigin: "public_signup",
      displayName: fullName,
    });

    const tokenResult = await databaseService.createEmailVerificationToken(
      userId,
      await this.sessionPartitionTenantId(),
      email,
    );
    if (!tokenResult.success || !tokenResult.token) {
      await this.rollbackUser(userId);
      throw new Error("Failed to create verification token");
    }

    const sent = await emailService.sendEmailConfirmation(
      email,
      marketplaceVerifyUrl(tokenResult.token),
    );
    if (!sent) {
      console.warn(
        "Marketplace registration: user created but verification email failed",
      );
    }

    return {
      success: true,
      message:
        "Registration successful! Please check your email to verify your account.",
      userId,
      email,
      requiresVerification: true,
    };
  }

  private async resendVerification(userId: string, email: string): Promise<void> {
    const tokenResult = await databaseService.createEmailVerificationToken(
      userId,
      await this.sessionPartitionTenantId(),
      email,
    );
    if (!tokenResult.success || !tokenResult.token) {
      throw new Error("Failed to create verification token");
    }
    const sent = await emailService.sendEmailConfirmation(
      email,
      marketplaceVerifyUrl(tokenResult.token),
    );
    if (!sent) {
      throw new Error("Failed to send verification email");
    }
  }

  private async sessionPartitionTenantId(): Promise<string> {
    const { MARKETPLACE_SESSION_TENANT_ID } = await import(
      "../constants/marketplaceSessionTenant.ts"
    );
    const check = await postgresService.query(
      `SELECT id::text FROM public.tenants WHERE id = $1::uuid LIMIT 1`,
      [MARKETPLACE_SESSION_TENANT_ID],
    );
    if (!check.rows.length) {
      throw new Error(
        "Marketplace session tenant missing — apply migration_136_marketplace_customer_auth_seed.sql",
      );
    }
    return MARKETPLACE_SESSION_TENANT_ID;
  }

  private async rollbackUser(userId: string): Promise<void> {
    await postgresService.query(
      `DELETE FROM marketplace.consent_preferences WHERE user_id = $1::uuid`,
      [userId],
    );
    await postgresService.query(
      `DELETE FROM marketplace.customer_profiles WHERE user_id = $1::uuid`,
      [userId],
    );
    await postgresService.query(`DELETE FROM auth.users WHERE id = $1::uuid`, [
      userId,
    ]);
  }
}

export const marketplaceCustomerRegistrationService =
  new MarketplaceCustomerRegistrationService();
