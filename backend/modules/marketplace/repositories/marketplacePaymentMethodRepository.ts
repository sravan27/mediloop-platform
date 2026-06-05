import { postgresService } from "../../../shared/services/postgresService.ts";
import type { MarketplacePaymentMethodRow } from "../types/marketplacePaymentMethod.ts";

function mapRow(row: Record<string, unknown>): MarketplacePaymentMethodRow {
  return {
    id: String(row.id),
    customer_profile_id: String(row.customer_profile_id),
    buyer_user_id: String(row.buyer_user_id),
    payment_provider: String(row.payment_provider),
    stripe_customer_id: String(row.stripe_customer_id),
    stripe_payment_method_id: String(row.stripe_payment_method_id),
    brand: row.brand != null ? String(row.brand) : null,
    last4: row.last4 != null ? String(row.last4) : null,
    exp_month: row.exp_month != null ? Number(row.exp_month) : null,
    exp_year: row.exp_year != null ? Number(row.exp_year) : null,
    is_default: Boolean(row.is_default),
    status: String(row.status) as MarketplacePaymentMethodRow["status"],
    created_at: String(row.created_at),
    updated_at: String(row.updated_at),
    removed_at: row.removed_at != null ? String(row.removed_at) : null,
    metadata: typeof row.metadata === "object" && row.metadata !== null && !Array.isArray(row.metadata)
      ? row.metadata as Record<string, unknown>
      : {},
  };
}

const SELECT_COLUMNS = `
  id, customer_profile_id, buyer_user_id, payment_provider, stripe_customer_id,
  stripe_payment_method_id, brand, last4, exp_month, exp_year, is_default, status,
  created_at, updated_at, removed_at, metadata
`;

export class MarketplacePaymentMethodRepository {
  async findStripeCustomerId(customerProfileId: string): Promise<string | null> {
    const r = await postgresService.query(
      `SELECT stripe_customer_id::text AS cid
       FROM marketplace.customer_profiles
       WHERE id = $1::uuid
       LIMIT 1`,
      [customerProfileId],
    );
    const cid = r.rows[0] ? (r.rows[0] as Record<string, unknown>).cid : null;
    return cid == null ? null : String(cid);
  }

  async setStripeCustomerId(
    customerProfileId: string,
    stripeCustomerId: string,
  ): Promise<void> {
    await postgresService.query(
      `UPDATE marketplace.customer_profiles
       SET stripe_customer_id = $2, updated_at = now()
       WHERE id = $1::uuid`,
      [customerProfileId, stripeCustomerId],
    );
  }

  async listActiveByProfile(
    customerProfileId: string,
  ): Promise<MarketplacePaymentMethodRow[]> {
    const r = await postgresService.query(
      `SELECT ${SELECT_COLUMNS}
       FROM marketplace.customer_payment_methods
       WHERE customer_profile_id = $1::uuid AND status = 'active'
       ORDER BY is_default DESC, created_at DESC`,
      [customerProfileId],
    );
    return r.rows.map((row) => mapRow(row as Record<string, unknown>));
  }

  async findActiveByIdForProfile(
    paymentMethodId: string,
    customerProfileId: string,
  ): Promise<MarketplacePaymentMethodRow | null> {
    const r = await postgresService.query(
      `SELECT ${SELECT_COLUMNS}
       FROM marketplace.customer_payment_methods
       WHERE id = $1::uuid
         AND customer_profile_id = $2::uuid
         AND status = 'active'
       LIMIT 1`,
      [paymentMethodId, customerProfileId],
    );
    return r.rows.length
      ? mapRow(r.rows[0] as Record<string, unknown>)
      : null;
  }

  async upsertPaymentMethod(input: {
    customerProfileId: string;
    buyerUserId: string;
    stripeCustomerId: string;
    stripePaymentMethodId: string;
    brand: string | null;
    last4: string | null;
    expMonth: number | null;
    expYear: number | null;
    isDefault: boolean;
  }): Promise<MarketplacePaymentMethodRow> {
    if (input.isDefault) {
      await postgresService.query(
        `UPDATE marketplace.customer_payment_methods
         SET is_default = false, updated_at = now()
         WHERE customer_profile_id = $1::uuid AND status = 'active'`,
        [input.customerProfileId],
      );
    }

    const r = await postgresService.query(
      `INSERT INTO marketplace.customer_payment_methods (
         customer_profile_id, buyer_user_id, payment_provider, stripe_customer_id,
         stripe_payment_method_id, brand, last4, exp_month, exp_year, is_default, status
       ) VALUES ($1::uuid, $2::uuid, 'stripe', $3, $4, $5, $6, $7, $8, $9, 'active')
       ON CONFLICT (payment_provider, stripe_payment_method_id) DO UPDATE
         SET customer_profile_id = EXCLUDED.customer_profile_id,
             buyer_user_id = EXCLUDED.buyer_user_id,
             stripe_customer_id = EXCLUDED.stripe_customer_id,
             brand = EXCLUDED.brand,
             last4 = EXCLUDED.last4,
             exp_month = EXCLUDED.exp_month,
             exp_year = EXCLUDED.exp_year,
             is_default = EXCLUDED.is_default,
             status = 'active',
             removed_at = NULL,
             updated_at = now()
       RETURNING ${SELECT_COLUMNS}`,
      [
        input.customerProfileId,
        input.buyerUserId,
        input.stripeCustomerId,
        input.stripePaymentMethodId,
        input.brand,
        input.last4,
        input.expMonth,
        input.expYear,
        input.isDefault,
      ],
    );
    return mapRow(r.rows[0] as Record<string, unknown>);
  }

  async setDefault(
    customerProfileId: string,
    paymentMethodId: string,
  ): Promise<void> {
    await postgresService.query(
      `UPDATE marketplace.customer_payment_methods
       SET is_default = false, updated_at = now()
       WHERE customer_profile_id = $1::uuid AND status = 'active'`,
      [customerProfileId],
    );
    await postgresService.query(
      `UPDATE marketplace.customer_payment_methods
       SET is_default = true, updated_at = now()
       WHERE id = $1::uuid
         AND customer_profile_id = $2::uuid
         AND status = 'active'`,
      [paymentMethodId, customerProfileId],
    );
  }

  async markRemoved(
    customerProfileId: string,
    paymentMethodId: string,
  ): Promise<MarketplacePaymentMethodRow | null> {
    const r = await postgresService.query(
      `UPDATE marketplace.customer_payment_methods
       SET status = 'removed',
           is_default = false,
           removed_at = now(),
           updated_at = now()
       WHERE id = $1::uuid
         AND customer_profile_id = $2::uuid
         AND status = 'active'
       RETURNING ${SELECT_COLUMNS}`,
      [paymentMethodId, customerProfileId],
    );
    return r.rows.length
      ? mapRow(r.rows[0] as Record<string, unknown>)
      : null;
  }

  async hasAwaitingPaymentOrder(customerProfileId: string): Promise<boolean> {
    const r = await postgresService.query(
      `SELECT 1 FROM marketplace.orders
       WHERE customer_profile_id = $1::uuid AND status = 'awaiting_payment'
       LIMIT 1`,
      [customerProfileId],
    );
    return r.rows.length > 0;
  }

  async findUserEmail(userId: string): Promise<{ email: string; fullName: string } | null> {
    const r = await postgresService.query(
      `SELECT COALESCE(NULLIF(TRIM(email), ''), '') AS email,
              COALESCE(NULLIF(TRIM(full_name), ''), '') AS full_name
       FROM auth.users WHERE id = $1::uuid LIMIT 1`,
      [userId],
    );
    if (!r.rows.length) return null;
    const row = r.rows[0] as { email?: string; full_name?: string };
    const email = String(row.email ?? "").trim();
    if (!email) return null;
    return { email, fullName: String(row.full_name ?? "").trim() };
  }
}

export const marketplacePaymentMethodRepository = new MarketplacePaymentMethodRepository();
