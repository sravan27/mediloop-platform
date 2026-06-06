import { postgresService } from "../../../shared/services/postgresService.ts";
import type { PatientPaymentMethodRow } from "../types/patientPaymentMethod.ts";

function mapRow(row: Record<string, unknown>): PatientPaymentMethodRow {
  return {
    id: String(row.id),
    user_id: String(row.user_id),
    stripe_payment_method_id: String(row.stripe_payment_method_id),
    card_brand: row.card_brand != null ? String(row.card_brand) : null,
    card_last4: row.card_last4 != null ? String(row.card_last4) : null,
    card_exp_month: row.card_exp_month != null ? Number(row.card_exp_month) : null,
    card_exp_year: row.card_exp_year != null ? Number(row.card_exp_year) : null,
    billing_name: row.billing_name != null ? String(row.billing_name) : null,
    nickname: row.nickname != null ? String(row.nickname) : null,
    card_theme: row.card_theme === "light" ? "light" : "dark",
    is_default: Boolean(row.is_default),
    created_at: String(row.created_at),
    updated_at: String(row.updated_at),
  };
}

export class PatientPaymentMethodRepository {
  async findStripeCustomerId(userId: string): Promise<string | null> {
    const r = await postgresService.query(
      `SELECT stripe_customer_id::text AS cid
         FROM public.patient_stripe_customers
        WHERE user_id = $1::uuid
        LIMIT 1`,
      [userId],
    );
    return r.rows.length ? String(r.rows[0].cid) : null;
  }

  async upsertStripeCustomer(
    userId: string,
    stripeCustomerId: string,
  ): Promise<void> {
    await postgresService.query(
      `INSERT INTO public.patient_stripe_customers (user_id, stripe_customer_id)
       VALUES ($1::uuid, $2)
       ON CONFLICT (user_id) DO UPDATE
         SET stripe_customer_id = EXCLUDED.stripe_customer_id,
             updated_at = now()`,
      [userId, stripeCustomerId],
    );
  }

  async listByUser(userId: string): Promise<PatientPaymentMethodRow[]> {
    const r = await postgresService.query(
      `SELECT id, user_id, stripe_payment_method_id, card_brand, card_last4,
              card_exp_month, card_exp_year, billing_name, nickname, card_theme,
              is_default, created_at, updated_at
         FROM public.patient_payment_methods
        WHERE user_id = $1::uuid
        ORDER BY is_default DESC, created_at DESC`,
      [userId],
    );
    return r.rows.map((row) => mapRow(row as Record<string, unknown>));
  }

  async findByIdForUser(
    id: string,
    userId: string,
  ): Promise<PatientPaymentMethodRow | null> {
    const r = await postgresService.query(
      `SELECT id, user_id, stripe_payment_method_id, card_brand, card_last4,
              card_exp_month, card_exp_year, billing_name, nickname, card_theme,
              is_default, created_at, updated_at
         FROM public.patient_payment_methods
        WHERE id = $1::uuid AND user_id = $2::uuid
        LIMIT 1`,
      [id, userId],
    );
    return r.rows.length
      ? mapRow(r.rows[0] as Record<string, unknown>)
      : null;
  }

  async upsertPaymentMethod(input: {
    userId: string;
    stripePaymentMethodId: string;
    brand: string | null;
    last4: string | null;
    expMonth: number | null;
    expYear: number | null;
    billingName: string | null;
    isDefault: boolean;
  }): Promise<PatientPaymentMethodRow> {
    if (input.isDefault) {
      await postgresService.query(
        `UPDATE public.patient_payment_methods
            SET is_default = false, updated_at = now()
          WHERE user_id = $1::uuid`,
        [input.userId],
      );
    }

    const r = await postgresService.query(
      `INSERT INTO public.patient_payment_methods (
         user_id, stripe_payment_method_id, card_brand, card_last4,
         card_exp_month, card_exp_year, billing_name, is_default
       ) VALUES ($1::uuid, $2, $3, $4, $5, $6, $7, $8)
       ON CONFLICT (user_id, stripe_payment_method_id) DO UPDATE
         SET card_brand = EXCLUDED.card_brand,
             card_last4 = EXCLUDED.card_last4,
             card_exp_month = EXCLUDED.card_exp_month,
             card_exp_year = EXCLUDED.card_exp_year,
             billing_name = EXCLUDED.billing_name,
             is_default = EXCLUDED.is_default,
             updated_at = now()
       RETURNING id, user_id, stripe_payment_method_id, card_brand, card_last4,
                 card_exp_month, card_exp_year, billing_name, nickname, card_theme,
                 is_default, created_at, updated_at`,
      [
        input.userId,
        input.stripePaymentMethodId,
        input.brand,
        input.last4,
        input.expMonth,
        input.expYear,
        input.billingName,
        input.isDefault,
      ],
    );
    return mapRow(r.rows[0] as Record<string, unknown>);
  }

  async setDefault(userId: string, paymentMethodId: string): Promise<void> {
    await postgresService.query(
      `UPDATE public.patient_payment_methods
          SET is_default = false, updated_at = now()
        WHERE user_id = $1::uuid`,
      [userId],
    );
    await postgresService.query(
      `UPDATE public.patient_payment_methods
          SET is_default = true, updated_at = now()
        WHERE id = $1::uuid AND user_id = $2::uuid`,
      [paymentMethodId, userId],
    );
  }

  async updateDisplayPreferences(
    userId: string,
    paymentMethodId: string,
    input: { nickname?: string | null; cardTheme?: "dark" | "light" },
  ): Promise<PatientPaymentMethodRow | null> {
    const sets: string[] = ["updated_at = now()"];
    const params: unknown[] = [];
    let idx = 1;

    if (input.nickname !== undefined) {
      const trimmed = input.nickname?.trim() ?? "";
      sets.push(`nickname = $${idx++}`);
      params.push(trimmed.length > 0 ? trimmed.slice(0, 64) : null);
    }
    if (input.cardTheme !== undefined) {
      sets.push(`card_theme = $${idx++}`);
      params.push(input.cardTheme);
    }

    if (sets.length === 1) {
      return this.findByIdForUser(paymentMethodId, userId);
    }

    params.push(paymentMethodId, userId);
    const r = await postgresService.query(
      `UPDATE public.patient_payment_methods
          SET ${sets.join(", ")}
        WHERE id = $${idx++}::uuid AND user_id = $${idx}::uuid
        RETURNING id, user_id, stripe_payment_method_id, card_brand, card_last4,
                  card_exp_month, card_exp_year, billing_name, nickname, card_theme,
                  is_default, created_at, updated_at`,
      params,
    );
    return r.rows.length
      ? mapRow(r.rows[0] as Record<string, unknown>)
      : null;
  }

  async deleteById(userId: string, paymentMethodId: string): Promise<boolean> {
    const r = await postgresService.query(
      `DELETE FROM public.patient_payment_methods
        WHERE id = $1::uuid AND user_id = $2::uuid
        RETURNING id`,
      [paymentMethodId, userId],
    );
    return r.rows.length > 0;
  }

  async countByUser(userId: string): Promise<number> {
    const r = await postgresService.query(
      `SELECT COUNT(*)::text AS c FROM public.patient_payment_methods
        WHERE user_id = $1::uuid`,
      [userId],
    );
    return Number(r.rows[0]?.c ?? 0);
  }

  /** Block detach when patient has an open pharmacy payment obligation. */
  async hasAwaitingPaymentOrder(userId: string): Promise<boolean> {
    const r = await postgresService.query(
      `SELECT 1 FROM public.pharmacy_orders
        WHERE patient_id = $1::uuid AND status = 'awaiting_payment'
        LIMIT 1`,
      [userId],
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

export const patientPaymentMethodRepository = new PatientPaymentMethodRepository();
