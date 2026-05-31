/**
 * ✅ EMAIL VERIFICATION SUPPORT AND REGISTRATION LOGIC:
 * - Tenant creation
 * - User creation
 * - user_tenants relationship
 * - Auto-accept pending invitations
 * - Email verification token generation
 * - Email sending
 * - Returns success message instead of tokens (user must verify email before login)
 */

import { passwordService } from "./passwordService.ts";
import { config } from "../../../shared/config/env.ts";
import { postgresService } from "../../../shared/services/postgresService.ts";
import { databaseService } from "../../../shared/services/databaseService.ts";
import { invitationService } from "./invitationService.ts";
import { emailService } from "../../../shared/services/emailService.ts"; // ✅ NEW: You'll need to ensure this exists
import { ensurePersonalHealthWorkspaceForUser } from "./personalHealthWorkspaceService.ts";

/**
 * Slice 9a (workplace cluster):
 *   - Doctor signup now distinguishes a solo private cabinet from a
 *     multi-doctor clinic. The frontend passes `workplaceKind` and the value
 *     drives `public.tenants.tenant_type`:
 *       - 'cabinet'  → 'doctor_cabinet'
 *       - 'clinic'   → 'clinic'
 *       - 'pharmacy' → 'pharmacy'
 *       - undefined for `doctor` defaults to 'cabinet' (solo is most common).
 *   - Patients always create a `personal_health` tenant.
 *   - This is the value that downstream code (workspace switcher, the
 *     cross-tenant availability guard in Slice 9c, etc.) reads to know what
 *     kind of workplace each tenant represents.
 */
export type WorkplaceKind = "cabinet" | "clinic" | "pharmacy" | "personal_health";

function errMessage(error: unknown): string {
  return error instanceof Error ? error.message : String(error);
}

function rowField<T>(row: unknown, key: string): T | undefined {
  if (row && typeof row === "object" && key in row) {
    return (row as Record<string, T>)[key];
  }
  return undefined;
}

export class RegistrationService {
  async registerUser(
    email: string,
    password: string,
    fullName: string,
    role: string = "patient",
    workplaceName?: string,
    pharmacyName?: string,
    workplaceKind?: WorkplaceKind,
  ) {
    console.log("=== REGISTRATION START (WITH EMAIL VERIFICATION) ===");
    console.log("Registration request for:", {
      email,
      role,
      fullName,
      workplaceName,
      pharmacyName,
      workplaceKind,
    });

    try {
      console.log("Step 1: Checking for existing user...");
      const existingUser = await this.checkExistingUser(email);

      if (existingUser) {
        const existingUserId = rowField<string>(existingUser, "id") ?? "";
        const existingUserEmail = rowField<string>(existingUser, "email") ?? email;
        const existingUserVerified = Boolean(
          rowField<boolean | string>(existingUser, "email_verified"),
        );
        console.log("User already exists:", existingUserId);

        // ✅ NEW: Check if user exists but email not verified
        if (!existingUserVerified) {
          console.log(
            "⚠️ User exists but email not verified. Resending verification email...",
          );

          // Get tenant_id for existing user
          const tenantId = await this.getTenantIdForUser(existingUserId);

          if (!tenantId) {
            throw new Error("Could not find tenant for existing user");
          }

          // Create new verification token
          const tokenResult =
            await databaseService.createEmailVerificationToken(
              existingUserId,
              tenantId,
              existingUserEmail,
            );

          if (!tokenResult.success) {
            throw new Error("Failed to create verification token");
          }

          // Send verification email
          const verificationUrl = `${config.PUBLIC_FRONTEND_URL}/verify-email?token=${encodeURIComponent(tokenResult.token)}`;

          const sent = await emailService.sendEmailConfirmation(
            email,
            verificationUrl,
          );
          if (!sent) {
            throw new Error("Failed to send verification email");
          }

          console.log("✅ Verification email resent");

          return {
            success: true,
            message:
              "Account already exists. Verification email resent. Please check your inbox.",
            userId: existingUserId,
            requiresVerification: true,
          };
        }

        // User exists and is verified
        console.log(
          "ERROR: User already exists and is verified:",
          existingUserId,
        );
        throw new Error("User already exists with this email");
      }

      console.log("✓ No existing user found");

      const userId = crypto.randomUUID();
      const hashedPassword = await passwordService.hashPassword(password);
      console.log("Step 2: Generated userId:", userId);

      // Determine tenant type and name based on role + workplaceKind.
      const { tenantType, tenantName } = this.resolveTenantTypeAndName({
        role,
        fullName,
        workplaceName,
        pharmacyName,
        workplaceKind,
      });

      console.log("Step 3: Determined tenant type:", {
        tenantType,
        tenantName,
      });

      console.log("Step 4: Checking for existing tenant...");
      const existingTenant = await this.checkExistingTenant(userId);

      let tenant;
      if (existingTenant) {
        console.log("✓ Found existing tenant:", {
          id: existingTenant.id,
          name: existingTenant.name,
          schema: existingTenant.schema,
        });
        tenant = existingTenant;
      } else {
        console.log("Step 4a: Creating new tenant with type...");
        tenant = await this.createTenantWithType(
          userId,
          tenantType,
          tenantName,
        );
        console.log("✓ Tenant created successfully:", {
          id: tenant.id,
          name: tenant.name,
          schema: tenant.schema,
        });
      }

      // ✅ MODIFIED: Create user in auth.users with email_verified = false
      console.log(
        "Step 5: Creating user in auth.users (email_verified=false)...",
      );
      const user = await databaseService.createUserInAuthTable(
        userId,
        email,
        fullName,
        hashedPassword,
        role,
      );
      console.log("✓ User created in auth.users:", user.id);

      if (!existingTenant) {
        console.log("Step 6: Updating tenant record...");
        await postgresService.updateTenantWithUser(tenant.id, userId);
        console.log("✓ Tenant updated with user association");
      } else {
        console.log("Step 6: Skipped tenant update (existing tenant)");
      }

      // Create user_tenants junction record for primary tenant
      console.log("Step 7: Creating primary user_tenants relationship...");
      await postgresService.query(
        `INSERT INTO public.user_tenants 
         (user_id, tenant_id, is_primary, role, is_active) 
         VALUES ($1, $2, true, $3, true)`,
        [userId, tenant.id, role],
      );
      console.log("✓ Primary user_tenants record created:", {
        userId,
        tenantId: tenant.id,
        role,
      });

      await ensurePersonalHealthWorkspaceForUser({
        userId,
        fullName,
        role,
        primaryTenantId: tenant.id as string,
      });

      // Auto-accept any pending invitations for this email
      console.log("Step 8: Checking for pending invitations...");
      const acceptedCount =
        await invitationService.autoAcceptPendingInvitations(email, userId);

      if (acceptedCount > 0) {
        console.log(`✓ Auto-accepted ${acceptedCount} pending invitation(s)`);
      } else {
        console.log("✓ No pending invitations to accept");
      }

      // ============================================================================
      // ✅ NEW: EMAIL VERIFICATION FLOW
      // ============================================================================

      console.log("Step 9: Creating email verification token...");
      const tokenResult = await databaseService.createEmailVerificationToken(
        userId,
        tenant.id,
        email,
      );

      if (!tokenResult.success) {
        console.error(
          "❌ Failed to create verification token:",
          tokenResult.error,
        );
        // Rollback user creation if verification token fails
        await this.rollbackUserCreation(userId, tenant.id);
        throw new Error("Failed to create verification token");
      }

      console.log("✓ Verification token created:", tokenResult.token);

      // Send verification email
      console.log("Step 10: Sending verification email...");
      const verificationUrl = `${config.PUBLIC_FRONTEND_URL}/verify-email?token=${encodeURIComponent(tokenResult.token)}`;

      try {
        const sent = await emailService.sendEmailConfirmation(
          email,
          verificationUrl,
        );
        if (!sent) {
          throw new Error("Failed to send verification email");
        }
        console.log("✓ Verification email sent successfully");
      } catch (emailError) {
        console.error("❌ Failed to send verification email:", emailError);
        // Don't rollback - user can request a new verification email
        // Just log the error and continue
        console.warn(
          "⚠️ User created but verification email failed. User can resend verification email.",
        );
      }

      // ============================================================================
      // ✅ MODIFIED: Return success message WITHOUT tokens
      // User must verify email before they can login
      // ============================================================================

      const result = {
        success: true,
        message:
          "Registration successful! Please check your email to verify your account.",
        userId: user.id,
        email: user.email,
        requiresVerification: true,
        invitations_accepted: acceptedCount,
        // ❌ NO TOKENS - User must verify email first
      };

      console.log("=== REGISTRATION SUCCESS (EMAIL VERIFICATION REQUIRED) ===");
      console.log("Final result:", {
        userId: result.userId,
        email: result.email,
        requiresVerification: result.requiresVerification,
        invitationsAccepted: result.invitations_accepted,
      });

      return result;
    } catch (error) {
      console.error("=== REGISTRATION FAILED ===");
      console.error("Error details:", {
        message: errMessage(error),
        stack: error instanceof Error ? error.stack : undefined,
        name: error instanceof Error ? error.name : undefined,
      });
      throw error;
    }
  }

  /**
   * ✅ NEW: Helper method to rollback user creation if email verification fails
   */
  private async rollbackUserCreation(
    userId: string,
    tenantId: string,
  ): Promise<void> {
    console.log("🔄 Rolling back user creation...");

    try {
      // Delete from user_tenants
      await postgresService.query(
        `DELETE FROM public.user_tenants WHERE user_id = $1`,
        [userId],
      );

      // Delete from auth.users
      await postgresService.query(`DELETE FROM auth.users WHERE id = $1`, [
        userId,
      ]);

      // Note: We don't delete the tenant as it might be needed for future registration attempts

      console.log("✓ User creation rolled back");
    } catch (rollbackError) {
      console.error("❌ Error during rollback:", rollbackError);
      // Log but don't throw - we've already failed
    }
  }

  /**
   * ✅ NEW: Helper method to get tenant_id for a user
   */
  private async getTenantIdForUser(userId: string): Promise<string | null> {
    try {
      const result = await postgresService.query(
        `SELECT tenant_id FROM public.user_tenants WHERE user_id = $1 AND is_primary = true LIMIT 1`,
        [userId],
      );

      if (result.rows.length > 0) {
        return rowField<string>(result.rows[0], "tenant_id") ?? null;
      }

      return null;
    } catch (error) {
      console.error("Error getting tenant_id for user:", error);
      return null;
    }
  }

  /**
   * Slice 9a — single source of truth for the role+workplaceKind → tenant_type
   * decision. Exposed via `tenantsRowTenantType` (called by `createTenantWithType`)
   * and consumed directly by `resolveTenantTypeAndName` for `registerUser` /
   * `ensureUserForOAuth`.
   *
   * Allowed `tenant_type` values (see migration_019):
   *   - 'personal_health' (every user has exactly one of these — see
   *      `personalHealthWorkspaceService.ts`)
   *   - 'doctor_cabinet'  (solo private practice)
   *   - 'clinic'          (multi-doctor clinic)
   *   - 'pharmacy'
   */
  private tenantsRowTenantType(registrationKind: string): string {
    switch (registrationKind) {
      case "personal":
      case "personal_health":
        return "personal_health";
      case "cabinet":
      case "doctor_cabinet":
        return "doctor_cabinet";
      case "clinic":
        return "clinic";
      case "pharmacy":
        return "pharmacy";
      default:
        return "personal_health";
    }
  }

  /**
   * Slice 9a — resolves the tenant_type AND display name for the primary
   * tenant created at signup. Pulled into a method so `registerUser` and
   * `ensureUserForOAuth` share one decision tree (and the unit tests can call
   * it without mocking the DB).
   */
  resolveTenantTypeAndName(args: {
    role: string;
    fullName: string;
    workplaceName?: string;
    pharmacyName?: string;
    workplaceKind?: WorkplaceKind;
  }): { tenantType: string; tenantName: string } {
    const { role, fullName, workplaceName, pharmacyName, workplaceKind } = args;
    const r = role.toLowerCase();
    if (r === "patient") {
      return {
        tenantType: "personal",
        tenantName: `${fullName}'s Health Records`,
      };
    }
    if (r === "doctor" || r === "doctor_owner" || r === "cabinet_owner") {
      // Owner-style signup picks: 'cabinet' (default) vs 'clinic'.
      const kind = workplaceKind === "clinic" ? "clinic" : "cabinet";
      if (kind === "clinic") {
        return {
          tenantType: "clinic",
          tenantName: workplaceName || `${fullName}'s Clinic`,
        };
      }
      return {
        tenantType: "cabinet",
        tenantName: workplaceName || `Dr. ${fullName} Cabinet`,
      };
    }
    if (r === "pharmacist" || r === "pharmacy_owner") {
      return {
        tenantType: "pharmacy",
        tenantName: pharmacyName || `${fullName}'s Pharmacy`,
      };
    }
    return {
      tenantType: "personal",
      tenantName: `${fullName}'s Account`,
    };
  }

  private async createTenantWithType(
    userId: string,
    tenantType: string,
    tenantName: string,
  ): Promise<any> {
    const tenantId = crypto.randomUUID();
    const schemaName = `tenant_${tenantId.replace(/-/g, "_")}`;
    const dbTenantType = this.tenantsRowTenantType(tenantType);

    console.log("Creating tenant:", {
      tenantId,
      tenantType,
      dbTenantType,
      tenantName,
      schemaName,
    });

    const result = await postgresService.query(
      `INSERT INTO public.tenants 
       (id, name, schema, domain, is_active, created_at, updated_at, tenant_type) 
       VALUES ($1, $2, $3, $4, true, NOW(), NOW(), $5)
       RETURNING *`,
      [tenantId, tenantName, schemaName, userId, dbTenantType],
    );

    if (result.rows.length === 0) {
      throw new Error("Failed to create tenant record");
    }

    const tenant = result.rows[0] as Record<string, unknown>;

    // Create tenant schema (empty for now - business tables added later)
    await postgresService.createTenantSchema(schemaName);

    console.log("Tenant created:", {
      id: rowField<string>(tenant, "id"),
      name: rowField<string>(tenant, "name"),
    });

    return tenant;
  }

  private async checkExistingUser(email: string) {
    try {
      console.log("Checking for existing user with email:", email);

      const result = await postgresService.query(
        "SELECT * FROM auth.users WHERE email = $1 LIMIT 1",
        [email],
      );

      if (result.rows.length > 0) {
        const row = result.rows[0] as Record<string, unknown>;
        console.log("Found existing user:", rowField<string>(row, "id"));
        return row;
      }

      console.log("✓ No existing user found");
      return null;
    } catch (error) {
      console.error("Error checking existing user:", errMessage(error));
      throw error;
    }
  }

  private async checkExistingTenant(userId: string) {
    try {
      console.log(
        "Checking for existing tenant with user ID as domain:",
        userId,
      );

      const result = await postgresService.query(
        "SELECT * FROM public.tenants WHERE domain = $1 AND is_active = true LIMIT 1",
        [userId],
      );

      if (result.rows.length > 0) {
        const row = result.rows[0] as Record<string, unknown>;
        console.log("Found existing tenant:", rowField<string>(row, "id"));
        return row;
      }

      console.log("✓ No existing tenant found for user");
      return null;
    } catch (error) {
      console.error("Error checking existing tenant:", errMessage(error));
      throw error;
    }
  }

  /**
   * Google / FranceConnect (and similar) — find or create user + primary tenant,
   * mark email verified, return fields needed for JWT issuance.
   */
  async ensureUserForOAuth(
    email: string,
    fullName: string,
    _authMethod: string,
  ): Promise<{
    id: string;
    email: string;
    role: string;
    tenant_id: string;
  }> {
    const existing = await this.checkExistingUser(email);
    if (existing) {
      const existingId = rowField<string>(existing, "id") ?? "";
      const tenantId = await this.getTenantIdForUser(existingId);
      if (!tenantId) {
        throw new Error(
          "OAuth login failed: user has no primary tenant. Contact support.",
        );
      }
      await postgresService.query(
        `UPDATE auth.users SET email_verified = true, updated_at = NOW() WHERE id = $1`,
        [existingId],
      );
      return {
        id: existingId,
        email: rowField<string>(existing, "email") ?? email,
        role: rowField<string>(existing, "role") ?? "patient",
        tenant_id: tenantId,
      };
    }

    const userId = crypto.randomUUID();
    const hashedPassword = await passwordService.hashPassword(crypto.randomUUID());
    const tenantType = "personal";
    const tenantName = `${fullName}'s Health Records`;
    const role = "patient";

    const tenant = await this.createTenantWithType(
      userId,
      tenantType,
      tenantName,
    );

    const user = await databaseService.createUserInAuthTable(
      userId,
      email,
      fullName,
      hashedPassword,
      role,
    );

    await postgresService.updateTenantWithUser(tenant.id, userId);

    await postgresService.query(
      `INSERT INTO public.user_tenants 
       (user_id, tenant_id, is_primary, role, is_active) 
       VALUES ($1, $2, true, $3, true)`,
      [userId, tenant.id, role],
    );

    await ensurePersonalHealthWorkspaceForUser({
      userId,
      fullName,
      role,
      primaryTenantId: tenant.id as string,
    });

    await postgresService.query(
      `UPDATE auth.users SET email_verified = true, updated_at = NOW() WHERE id = $1`,
      [userId],
    );

    console.log("✅ OAuth user provisioned:", { userId, tenantId: tenant.id });

    return {
      id: user.id,
      email: user.email,
      role: user.role,
      tenant_id: tenant.id as string,
    };
  }
}

export const registrationService = new RegistrationService();
