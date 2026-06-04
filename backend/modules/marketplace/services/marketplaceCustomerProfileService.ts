import { postgresService } from "../../../shared/services/postgresService.ts";

export type MarketplaceProfileOrigin =
  | "public_signup"
  | "sso_link"
  | "admin_provision"
  | "unknown";

export type MarketplaceCustomerProfileRow = {
  id: string;
  user_id: string;
  profile_origin: MarketplaceProfileOrigin;
  status: "active" | "suspended" | "closed";
  display_name: string | null;
  preferred_locale: string | null;
  last_marketplace_login_at: string | null;
};

export type MarketplaceConsentRow = {
  user_id: string;
  marketing_emails: boolean;
  product_recommendations: boolean;
  personalized_marketplace_content: boolean;
  supplier_promotions: boolean;
};

export class MarketplaceProfileNotActiveError extends Error {
  constructor(
    public readonly status: "suspended" | "closed",
  ) {
    super(`Marketplace profile is ${status}`);
    this.name = "MarketplaceProfileNotActiveError";
  }
}

export async function getCustomerProfile(
  userId: string,
): Promise<MarketplaceCustomerProfileRow | null> {
  const r = await postgresService.query(
    `SELECT id::text, user_id::text, profile_origin, status, display_name,
            preferred_locale, last_marketplace_login_at
     FROM marketplace.customer_profiles
     WHERE user_id = $1::uuid
     LIMIT 1`,
    [userId],
  );
  if (!r.rows.length) return null;
  return r.rows[0] as MarketplaceCustomerProfileRow;
}

export async function getConsentPreferences(
  userId: string,
): Promise<MarketplaceConsentRow | null> {
  const r = await postgresService.query(
    `SELECT user_id::text, marketing_emails, product_recommendations,
            personalized_marketplace_content, supplier_promotions
     FROM marketplace.consent_preferences
     WHERE user_id = $1::uuid
     LIMIT 1`,
    [userId],
  );
  if (!r.rows.length) return null;
  return r.rows[0] as MarketplaceConsentRow;
}

export function assertProfileAllowsMarketplaceAuth(
  profile: MarketplaceCustomerProfileRow,
): void {
  if (profile.status === "suspended" || profile.status === "closed") {
    throw new MarketplaceProfileNotActiveError(profile.status);
  }
}

/**
 * Idempotent: creates profile and consent rows when missing.
 */
export async function ensureMarketplaceCustomerRecords(
  userId: string,
  options: {
    profileOrigin: MarketplaceProfileOrigin;
    displayName?: string | null;
    touchLogin?: boolean;
  },
): Promise<{
  profile: MarketplaceCustomerProfileRow;
  consents: MarketplaceConsentRow;
}> {
  const existing = await getCustomerProfile(userId);
  if (existing) {
    assertProfileAllowsMarketplaceAuth(existing);
    if (options.touchLogin) {
      await postgresService.query(
        `UPDATE marketplace.customer_profiles
         SET last_marketplace_login_at = now(), updated_at = now()
         WHERE user_id = $1::uuid`,
        [userId],
      );
    }
  } else {
    await postgresService.query(
      `INSERT INTO marketplace.customer_profiles
         (user_id, profile_origin, display_name, last_marketplace_login_at)
       VALUES ($1::uuid, $2, $3, CASE WHEN $4::boolean THEN now() ELSE NULL END)`,
      [
        userId,
        options.profileOrigin,
        options.displayName ?? null,
        options.touchLogin ?? false,
      ],
    );
  }

  await postgresService.query(
    `INSERT INTO marketplace.consent_preferences (user_id)
     VALUES ($1::uuid)
     ON CONFLICT (user_id) DO NOTHING`,
    [userId],
  );

  const profile = await getCustomerProfile(userId);
  const consents = await getConsentPreferences(userId);
  if (!profile || !consents) {
    throw new Error("Failed to ensure marketplace customer records");
  }
  assertProfileAllowsMarketplaceAuth(profile);
  return { profile, consents };
}

export function toMarketplaceConsentResponse(row: MarketplaceConsentRow) {
  return {
    marketing: row.marketing_emails,
    recommendations: row.product_recommendations,
    personalization: row.personalized_marketplace_content,
    supplierPromotions: row.supplier_promotions,
  };
}

export function toMarketplaceSessionBody(
  profile: MarketplaceCustomerProfileRow,
  consents: MarketplaceConsentRow,
  user: { id: string; email: string; full_name?: string | null },
  authenticated: boolean,
) {
  return {
    authenticated,
    user: {
      id: user.id,
      email: user.email,
      displayName: profile.display_name ?? user.full_name ?? null,
    },
    marketplaceProfile: {
      status: profile.status,
      profileOrigin: profile.profile_origin,
    },
    consents: toMarketplaceConsentResponse(consents),
  };
}
