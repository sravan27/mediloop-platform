/**
 * ✅ INTEGRATED: databaseService.ts - WITH EMAIL VERIFICATION SUPPORT
 *
 * This version preserves ALL existing logic and adds email verification methods
 */

import { PostgresService } from "./postgresService.ts";
import { passwordService } from "../../modules/auth/services/passwordService.ts";
import { config } from "../config/env.ts";
import { User } from "../types/auth.ts";
import { Profile } from "../types/tenant.ts";

// Import email verification service (you'll need to add this file)
import { EmailVerificationService } from "../../modules/auth/services/emailVerificationService.ts";
import { r2UrlForKey } from "./r2StorageService.ts";

export class DatabaseService {
  private postgresService: PostgresService;

  constructor(postgresService: PostgresService) {
    this.postgresService = postgresService;
  }

  /**
   * ✅ FIXED: Use passwordService (bcrypt) for password verification
   */
  async verifyUserPassword(
    email: string,
    passwordPlain: string,
  ): Promise<User> {
    const client = await this.postgresService.getClient();

    try {
      // Query auth.users table
      const result = await client.queryObject<User>(
        "SELECT id, email, phone, password_hash, full_name, role, role_id, email_verified, created_at, updated_at FROM auth.users WHERE email = $1 LIMIT 1",
        [email],
      );

      if (result.rows.length === 0) {
        throw new Error("Invalid login credentials");
      }

      const user = result.rows[0];

      if (!user.password_hash) {
        throw new Error("Password data not found for user");
      }

      // ✅ FIX: Use bcrypt verification via passwordService
      const passwordValid = await passwordService.verifyPassword(
        passwordPlain,
        user.password_hash,
      );

      if (!passwordValid) {
        throw new Error("Invalid login credentials");
      }

      console.log("✅ Password verification successful for:", email);
      return user;
    } catch (error) {
      const msg = error instanceof Error ? error.message : "";
      if (msg === "Invalid login credentials") {
        throw error;
      }
      if (msg === "Password data not found for user") {
        throw new Error("Invalid login credentials");
      }
      console.error("Error verifying password:", error);
      throw new Error("Invalid login credentials");
    } finally {
      this.postgresService.releaseClient(client);
    }
  }

  async getUserProfile(userId: string, schema?: string): Promise<Profile> {
    const client = await this.postgresService.getClient();

    try {
      const schemaPrefix = schema ? `${schema}.` : "";
      const result = await client.queryObject<Profile>(
        `SELECT * FROM ${schemaPrefix}profiles WHERE user_id = $1 LIMIT 1`,
        [userId],
      );

      if (result.rows.length === 0) {
        throw new Error("Profile not found");
      }

      return result.rows[0];
    } catch (error) {
      console.error("Error fetching user profile:", error);
      throw new Error("Failed to fetch user profile");
    } finally {
      this.postgresService.releaseClient(client);
    }
  }

  async getUserByEmail(email: string): Promise<User> {
    const client = await this.postgresService.getClient();

    try {
      const result = await client.queryObject<User>(
        "SELECT * FROM auth.users WHERE email = $1 LIMIT 1",
        [email],
      );

      if (result.rows.length === 0) {
        throw new Error("User not found");
      }

      return result.rows[0];
    } catch (error) {
      console.error("Error fetching user:", error);
      throw new Error("Failed to fetch user");
    } finally {
      this.postgresService.releaseClient(client);
    }
  }

  /**
   * ✅ NEW: Get user by phone number
   */
  async getUserByPhone(phone: string): Promise<User> {
    const client = await this.postgresService.getClient();

    try {
      const result = await client.queryObject<User>(
        "SELECT * FROM auth.users WHERE phone = $1 LIMIT 1",
        [phone],
      );

      if (result.rows.length === 0) {
        throw new Error("User not found");
      }

      return result.rows[0];
    } catch (error) {
      console.error("Error fetching user by phone:", error);
      throw new Error("Failed to fetch user");
    } finally {
      this.postgresService.releaseClient(client);
    }
  }

  /**
   * Full app profile + permission_ids for the authenticated user (JWT `sub`).
   * Used by GET /api/auth/profile for frontend session/RBAC.
   */
  async fetchAppSessionProfile(userId: string): Promise<{
    profile: Record<string, unknown>;
    permissions: string[];
  }> {
    const client = await this.postgresService.getClient();

    try {
      // Neon Option C: session profile from auth.users only.
      type SessionUserRow = {
        id: string;
        email: string;
        full_name: string;
        role: string;
        role_id: string | null;
        has_dashboard: boolean | null;
        dashboard_route: string | null;
        email_verified?: boolean;
        created_at?: string;
        updated_at?: string;
      };
      // Performance — Slice "perf-1": this method used to fan out into 5
      // sequential queries (user, role_permissions, user_pharmacies,
      // email_verified, R2 keys). Each round-trip on Neon free-tier costs
      // ~200–300ms, and they could starve `useDashboardAccess` behind them
      // (manifesting as the "Loading your dashboard..." spinner hanging).
      //
      // We collapse all of it into one query using LATERAL subqueries:
      //  - permissions are array-aggregated by role_id
      //  - pharmacy_id is pulled from public.user_pharmacies
      //  - R2 asset keys come straight off auth.users
      // The redundant standalone `email_verified` query is dropped because
      // the same column is already SELECTed from auth.users in the main row.
      type ConsolidatedRow = SessionUserRow & {
        avatar_r2_key: string | null;
        doctor_logo_r2_key: string | null;
        doctor_signature_r2_key: string | null;
        pharmacist_stamp_r2_key: string | null;
        pharmacist_signature_r2_key: string | null;
        pharmacy_id: string | null;
        permission_ids: string[] | null;
        /** Slice 7b — optional until migration_051 applied */
        date_of_birth?: unknown;
        cns_number?: string | null;
        cns_card_front_url?: string | null;
        cns_card_back_url?: string | null;
        professional_title?: string | null;
        allow_third_party_ocr?: boolean | null;
      };
      let uResult: { rows: ConsolidatedRow[] };
      try {
        uResult = await client.queryObject<ConsolidatedRow>(
          `SELECT
             u.id,
             u.email,
             u.full_name,
             u.role,
             u.role_id,
             (
               COALESCE(r.has_dashboard, false)
               OR LOWER(u.role) IN ('cabinet_owner', 'doctor_owner', 'pharmacy_owner')
             ) AS has_dashboard,
             COALESCE(
               r.dashboard_route,
               CASE LOWER(u.role)
                 WHEN 'cabinet_owner' THEN '/doctor/dashboard'
                 WHEN 'doctor_owner' THEN '/doctor/dashboard'
                 WHEN 'pharmacy_owner' THEN '/pharmacy/dashboard'
                 ELSE NULL
               END
             ) AS dashboard_route,
             u.email_verified,
             u.created_at,
             u.updated_at,
             u.date_of_birth,
             u.cns_number,
             u.cns_card_front_url,
             u.cns_card_back_url,
             u.professional_title,
             u.allow_third_party_ocr,
             u.avatar_r2_key,
             u.doctor_logo_r2_key,
             u.doctor_signature_r2_key,
             u.pharmacist_stamp_r2_key,
             u.pharmacist_signature_r2_key,
             ph.pharmacy_id,
             perms.permission_ids
           FROM auth.users u
           LEFT JOIN public.roles r
             ON r.id = u.role_id OR LOWER(r.name) = LOWER(u.role)
           LEFT JOIN LATERAL (
             SELECT pharmacy_id
             FROM public.user_pharmacies
             WHERE user_id = u.id
             LIMIT 1
           ) ph ON TRUE
           LEFT JOIN LATERAL (
             SELECT array_agg(rp.permission_id) AS permission_ids
             FROM public.role_permissions rp
             WHERE rp.role_id = u.role_id
           ) perms ON TRUE
           WHERE u.id = $1
           LIMIT 1`,
          [userId],
        );
      } catch {
        // Backward compatibility for databases where role dashboard columns
        // (or the LATERAL-joined tables) are not migrated yet — infer defaults
        // from auth.users.role and recover with side queries below. Note that
        // the fallback row will not carry permission_ids / pharmacy_id / R2 keys
        // — those stay null and we fill them in via the legacy side queries.
        uResult = await client.queryObject<ConsolidatedRow>(
          `SELECT
             id,
             email,
             full_name,
             role,
             role_id,
             CASE
               WHEN LOWER(role) IN (
                 'patient',
                 'doctor',
                 'pharmacist',
                 'superadmin',
                 'cabinet_owner',
                 'doctor_owner',
                 'pharmacy_owner'
               ) THEN true
               ELSE false
             END AS has_dashboard,
             CASE LOWER(role)
               WHEN 'patient' THEN '/dashboard'
               WHEN 'doctor' THEN '/doctor/dashboard'
               WHEN 'pharmacist' THEN '/pharmacy/dashboard'
               WHEN 'superadmin' THEN '/superadmin/dashboard'
               WHEN 'cabinet_owner' THEN '/doctor/dashboard'
               WHEN 'doctor_owner' THEN '/doctor/dashboard'
               WHEN 'pharmacy_owner' THEN '/pharmacy/dashboard'
               ELSE NULL
             END AS dashboard_route,
             email_verified,
             created_at,
             updated_at,
             NULL::date AS date_of_birth,
             NULL::text AS cns_number,
             NULL::text AS cns_card_front_url,
             NULL::text AS cns_card_back_url,
             true::boolean AS allow_third_party_ocr,
             NULL::text AS avatar_r2_key,
             NULL::text AS doctor_logo_r2_key,
             NULL::text AS doctor_signature_r2_key,
             NULL::text AS pharmacist_stamp_r2_key,
             NULL::text AS pharmacist_signature_r2_key,
             NULL::uuid AS pharmacy_id,
             NULL::text[] AS permission_ids
           FROM auth.users
           WHERE id = $1
           LIMIT 1`,
          [userId],
        );
      }
      if (uResult.rows.length === 0) {
        throw new Error("User not found");
      }
      const u = uResult.rows[0];

      const toDateOnlyString = (v: unknown): string | null => {
        if (v == null || v === "") return null;
        const d = v instanceof Date ? v : new Date(String(v));
        if (Number.isNaN(d.getTime())) return null;
        return d.toISOString().slice(0, 10);
      };

      const roleId: string | null = u.role_id ?? null;
      const row: Record<string, unknown> = {
        id: u.id,
        role: u.role,
        role_id: u.role_id,
        full_name: u.full_name,
        email: u.email,
        avatar_url: null,
        auth_method: null,
        is_blocked: false,
        city: null,
        date_of_birth: toDateOnlyString(u.date_of_birth),
        license_number: null,
        cns_card_front: u.cns_card_front_url ?? null,
        cns_card_back: u.cns_card_back_url ?? null,
        cns_number: u.cns_number ?? null,
        professional_title: u.professional_title ?? null,
        allow_third_party_ocr: u.allow_third_party_ocr ?? true,
        doctor_logo_url: null,
        doctor_signature_url: null,
        pharmacist_stamp_url: null,
        pharmacist_signature_url: null,
        deleted_at: null,
        created_at: u.created_at ?? null,
        updated_at: u.updated_at ?? null,
        pharmacy_name: null,
        pharmacy_logo_url: null,
        has_dashboard: Boolean(u.has_dashboard),
        dashboard_route: u.dashboard_route ?? null,
      };

      let permissions: string[] = Array.isArray(u.permission_ids)
        ? u.permission_ids.filter((p): p is string => typeof p === "string")
        : [];

      // Fallback path: only fires when the consolidated query failed (e.g.
      // missing R2 columns or pharmacy table) AND the row therefore arrived
      // without the LATERAL-joined columns populated. In normal operation
      // (every modern Mediloop schema) this whole block is a no-op and we
      // pay exactly one round-trip.
      if (roleId && permissions.length === 0 && u.permission_ids === null) {
        try {
          const permResult = await client.queryObject<{ permission_id: string }>(
            `SELECT permission_id FROM public.role_permissions WHERE role_id = $1`,
            [roleId],
          );
          permissions = permResult.rows.map((r) => r.permission_id);
        } catch (permErr) {
          console.warn(
            "[fetchAppSessionProfile] role_permissions query failed:",
            permErr,
          );
          permissions = [];
        }
      }

      let pharmacyId: string | null = u.pharmacy_id ?? null;
      if (pharmacyId === null) {
        try {
          const phResult = await client.queryObject<{ pharmacy_id: string }>(
            `SELECT pharmacy_id FROM public.user_pharmacies WHERE user_id = $1 LIMIT 1`,
            [userId],
          );
          if (phResult.rows.length > 0) {
            pharmacyId = phResult.rows[0].pharmacy_id;
          }
        } catch {
          // table may be missing in some environments
        }
      }

      const emailVerified = Boolean(u.email_verified);

      // R2: avatar + stamp/signature preview URLs (signed GETs) from object keys.
      // The keys themselves come from the consolidated SELECT above (no extra
      // round-trip in the happy path); only the signed-URL generation runs here.
      try {
        const hasAnyR2Key =
          u.avatar_r2_key !== null ||
          u.doctor_logo_r2_key !== null ||
          u.doctor_signature_r2_key !== null ||
          u.pharmacist_stamp_r2_key !== null ||
          u.pharmacist_signature_r2_key !== null;
        if (hasAnyR2Key) {
          row.avatar_url = await r2UrlForKey(u.avatar_r2_key);
          row.doctor_logo_url = await r2UrlForKey(u.doctor_logo_r2_key);
          row.doctor_signature_url = await r2UrlForKey(u.doctor_signature_r2_key);
          row.pharmacist_stamp_url = await r2UrlForKey(u.pharmacist_stamp_r2_key);
          row.pharmacist_signature_url = await r2UrlForKey(
            u.pharmacist_signature_r2_key,
          );
        }
      } catch (e) {
        console.warn(
          "[fetchAppSessionProfile] R2 signed URL generation skipped:",
          e,
        );
      }

      return {
        profile: { ...row, pharmacy_id: pharmacyId, email_verified: emailVerified },
        permissions,
      };
    } finally {
      this.postgresService.releaseClient(client);
    }
  }

  /**
   * Slice 7b — PATCH /api/auth/profile: updates columns on auth.users.
   * Email cannot be changed here (use account flows).
   */
  async updateAppProfile(
    userId: string,
    patch: {
      full_name?: string;
      date_of_birth?: string | null;
      cns_number?: string | null;
      cns_card_front_url?: string | null;
      cns_card_back_url?: string | null;
      professional_title?: string | null;
      allow_third_party_ocr?: boolean;
    },
  ): Promise<{ profile: Record<string, unknown>; permissions: string[] }> {
    const client = await this.postgresService.getClient();
    try {
      const fragments: string[] = [];
      const params: unknown[] = [];
      let n = 1;

      if (patch.full_name !== undefined) {
        const fn = String(patch.full_name).trim();
        if (fn.length < 1 || fn.length > 200) {
          throw new Error("full_name must be between 1 and 200 characters");
        }
        fragments.push(`full_name = $${n++}`);
        params.push(fn);
      }
      if (patch.date_of_birth !== undefined) {
        fragments.push(`date_of_birth = $${n++}`);
        params.push(patch.date_of_birth);
      }
      if (patch.cns_number !== undefined) {
        const cn = patch.cns_number === null
          ? null
          : String(patch.cns_number).trim().slice(0, 64);
        fragments.push(`cns_number = $${n++}`);
        params.push(cn);
      }
      if (patch.cns_card_front_url !== undefined) {
        const u = patch.cns_card_front_url === null
          ? null
          : String(patch.cns_card_front_url).trim().slice(0, 2048);
        fragments.push(`cns_card_front_url = $${n++}`);
        params.push(u);
      }
      if (patch.cns_card_back_url !== undefined) {
        const u = patch.cns_card_back_url === null
          ? null
          : String(patch.cns_card_back_url).trim().slice(0, 2048);
        fragments.push(`cns_card_back_url = $${n++}`);
        params.push(u);
      }
      if (patch.professional_title !== undefined) {
        const title = patch.professional_title === null
          ? null
          : String(patch.professional_title).trim().slice(0, 32);
        fragments.push(`professional_title = $${n++}`);
        params.push(title);
      }
      if (patch.allow_third_party_ocr !== undefined) {
        fragments.push(`allow_third_party_ocr = $${n++}`);
        params.push(Boolean(patch.allow_third_party_ocr));
      }

      if (fragments.length === 0) {
        throw new Error("No updatable fields supplied");
      }

      fragments.push(`updated_at = NOW()`);
      params.push(userId);

      await client.queryObject(
        `UPDATE auth.users SET ${fragments.join(", ")} WHERE id = $${n}`,
        params,
      );

      return await this.fetchAppSessionProfile(userId);
    } finally {
      this.postgresService.releaseClient(client);
    }
  }

  async createUser(
    email: string,
    passwordPlain: string,
    fullName: string,
    role: string,
    phone?: string,
  ): Promise<User> {
    const client = await this.postgresService.getClient();

    try {
      // ✅ FIX: Use bcrypt via passwordService
      const passwordHash = await passwordService.hashPassword(passwordPlain);

      // Look up role_id
      const roleResult = await client.queryObject<{ id: string }>(
        `SELECT id FROM public.roles WHERE name = $1 LIMIT 1`,
        [role],
      );

      if (roleResult.rows.length === 0) {
        throw new Error(`Role "${role}" not found in public.roles table`);
      }

      const roleId = roleResult.rows[0].id;

      // ✅ NEW: Insert with email_verified = false (will be verified after email verification)
      const result = await client.queryObject<User>(
        `INSERT INTO auth.users (email, phone, password_hash, full_name, role, role_id, email_verified, created_at, updated_at)
         VALUES ($1, $2, $3, $4, $5, $6, false, NOW(), NOW())
         RETURNING *`,
        [email, phone, passwordHash, fullName, role, roleId],
      );

      if (result.rows.length === 0) {
        throw new Error("Failed to insert user");
      }

      console.log("New user created in auth.users:", email);
      return result.rows[0];
    } catch (error) {
      console.error("Error creating user:", error);
      throw new Error("Failed to create user");
    } finally {
      this.postgresService.releaseClient(client);
    }
  }

  async updateUserPassword(email: string, newPassword: string): Promise<void> {
    const client = await this.postgresService.getClient();

    try {
      // ✅ FIX: Use bcrypt via passwordService
      const passwordHash = await passwordService.hashPassword(newPassword);

      // Update the password in auth.users
      const result = await client.queryObject(
        "UPDATE auth.users SET password_hash = $1, updated_at = NOW() WHERE email = $2",
        [passwordHash, email],
      );

      if (result.rowCount === 0) {
        throw new Error("User not found");
      }

      console.log("Password updated successfully for user:", email);
    } finally {
      this.postgresService.releaseClient(client);
    }
  }

  /** Proves mailbox access — used after email-link password reset or email OTP reset. */
  async markEmailVerifiedByUserId(userId: string): Promise<void> {
    const client = await this.postgresService.getClient();
    try {
      const result = await client.queryObject(
        `UPDATE auth.users SET email_verified = true, updated_at = NOW() WHERE id = $1`,
        [userId],
      );
      if (result.rowCount === 0) {
        throw new Error("User not found");
      }
      console.log("✅ email_verified set true for user:", userId);
    } finally {
      this.postgresService.releaseClient(client);
    }
  }

  /**
   * ✅ NEW METHOD: Create user in auth.users only (no tenant schema profile)
   * This is simpler and matches true multi-tenant architecture
   */
  async createUserInAuthTable(
    userId: string,
    email: string,
    fullName: string,
    passwordHash: string,
    role: string,
    phone?: string,
  ): Promise<User> {
    const client = await this.postgresService.getClient();

    try {
      // Look up role_id from public.roles
      console.log("🔍 Looking up role_id for role:", role);
      const roleResult = await client.queryObject<{ id: string }>(
        `SELECT id FROM public.roles WHERE name = $1 LIMIT 1`,
        [role],
      );

      if (roleResult.rows.length === 0) {
        throw new Error(`Role "${role}" not found in public.roles table`);
      }

      const roleId = roleResult.rows[0].id;
      console.log("✅ Found role_id:", roleId, "for role:", role);

      // ✅ NEW: Insert with email_verified = false
      console.log("📝 Inserting into auth.users...");
      const userResult = await client.queryObject<User>(
        `INSERT INTO auth.users (id, email, phone, password_hash, full_name, role, role_id, email_verified, created_at, updated_at)
         VALUES ($1, $2, $3, $4, $5, $6, $7, false, NOW(), NOW())
         RETURNING *`,
        [userId, email, phone, passwordHash, fullName, role, roleId],
      );

      if (userResult.rows.length === 0) {
        throw new Error("Failed to insert user in auth.users");
      }

      const user = userResult.rows[0];
      console.log("✅ User created in auth.users:", email);

      return user;
    } catch (error) {
      console.error("❌ Error in createUserInAuthTable:", error);
      throw error;
    } finally {
      this.postgresService.releaseClient(client);
    }
  }

  /**
   * ✅ DEPRECATED: Use createUserInAuthTable() instead
   * Keeping this for backward compatibility but should be removed
   */
  async createUserWithPasswordInSchema(
    schema: string,
    userId: string,
    email: string,
    fullName: string,
    passwordHash: string,
    role: string,
    phone?: string,
  ): Promise<{ user: User; profile: Profile }> {
    console.warn(
      "⚠️ createUserWithPasswordInSchema is deprecated - use createUserInAuthTable instead",
    );

    const user = await this.createUserInAuthTable(
      userId,
      email,
      fullName,
      passwordHash,
      role,
      phone,
    );

    // Slice 8.5: align dummy timestamps with the `Profile.created_at: Date`
    // type. The previous comment claimed "strings" but the interface in
    // `shared/types/tenant.ts` types these as `Date`, so we hand back actual
    // Date objects to keep TS honest. Live profile reads still serialize
    // these to ISO strings at the response boundary.
    return {
      user,
      profile: {
        id: userId,
        user_id: userId,
        full_name: fullName,
        email: email,
        phone: phone,
        created_at: new Date(),
        updated_at: new Date(),
      } satisfies Profile,
    };
  }

  // ============================================================================
  // ✅ NEW: EMAIL VERIFICATION METHODS (added for email verification support)
  // ============================================================================

  /**
   * Create email verification token
   */
  async createEmailVerificationToken(
    userId: string,
    tenantId: string,
    email: string,
  ): Promise<{ success: boolean; token?: string; error?: string }> {
    const client = await this.postgresService.getClient();
    try {
      return await EmailVerificationService.createVerificationToken(
        client,
        userId,
        tenantId,
        email,
      );
    } finally {
      this.postgresService.releaseClient(client);
    }
  }

  /**
   * Verify email verification token
   */
  async verifyEmailToken(token: string): Promise<{
    success: boolean;
    userId?: string;
    email?: string;
    error?: string;
  }> {
    const client = await this.postgresService.getClient();
    try {
      return await EmailVerificationService.verifyToken(client, token);
    } finally {
      this.postgresService.releaseClient(client);
    }
  }

  /**
   * Check if user's email is verified
   */
  async isEmailVerified(userId: string): Promise<boolean> {
    const client = await this.postgresService.getClient();
    try {
      return await EmailVerificationService.isEmailVerified(client, userId);
    } finally {
      this.postgresService.releaseClient(client);
    }
  }

  /**
   * Get pending verification for user
   */
  async getPendingEmailVerification(userId: string): Promise<any> {
    const client = await this.postgresService.getClient();
    try {
      return await EmailVerificationService.getPendingVerification(
        client,
        userId,
      );
    } finally {
      this.postgresService.releaseClient(client);
    }
  }

  /**
   * Resend email verification
   */
  async resendEmailVerification(
    userId: string,
    tenantId: string,
    email: string,
  ): Promise<{ success: boolean; token?: string; error?: string }> {
    const client = await this.postgresService.getClient();
    try {
      return await EmailVerificationService.resendVerification(
        client,
        userId,
        tenantId,
        email,
      );
    } finally {
      this.postgresService.releaseClient(client);
    }
  }

  /**
   * Cleanup expired verification tokens (should be run via cron)
   */
  async cleanupExpiredVerificationTokens(): Promise<number> {
    const client = await this.postgresService.getClient();
    try {
      return await EmailVerificationService.cleanupExpiredTokens(client);
    } finally {
      this.postgresService.releaseClient(client);
    }
  }
}

export const databaseService = new DatabaseService(new PostgresService());
