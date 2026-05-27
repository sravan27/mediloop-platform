import { postgresService } from "../../../shared/services/postgresService.ts";
import type {
  BoostProduct,
  BoostProductSeedDefinition,
  UpdateBoostProductInput,
} from "../types/boostProduct.ts";

function rowToProduct(row: Record<string, unknown>): BoostProduct {
  return {
    id: String(row.id),
    key: String(row.key),
    name: String(row.name),
    description: String(row.description),
    ownerType: row.owner_type as BoostProduct["ownerType"],
    targetEntityType: row.target_entity_type as BoostProduct["targetEntityType"],
    campaignType: row.campaign_type as BoostProduct["campaignType"],
    visibilityTemplateKey: String(row.visibility_template_key),
    label: row.label as BoostProduct["label"],
    priceCents: Number(row.price_cents),
    currency: String(row.currency ?? "EUR"),
    billingPeriod: row.billing_period as BoostProduct["billingPeriod"],
    durationDays: row.duration_days != null ? Number(row.duration_days) : null,
    maxImpressions: row.max_impressions != null ? Number(row.max_impressions) : null,
    maxClicks: row.max_clicks != null ? Number(row.max_clicks) : null,
    boostWeight: Number(row.boost_weight),
    isActive: Boolean(row.is_active),
    metadata: (row.metadata ?? {}) as Record<string, unknown>,
    createdAt: new Date(row.created_at as string).toISOString(),
    updatedAt: new Date(row.updated_at as string).toISOString(),
  };
}

export class BoostProductRepository {
  async list(filters?: {
    ownerType?: string;
    targetEntityType?: string;
    activeOnly?: boolean;
  }): Promise<BoostProduct[]> {
    const clauses: string[] = [];
    const params: unknown[] = [];
    let i = 1;
    if (filters?.activeOnly !== false) {
      clauses.push(`is_active = true`);
    }
    if (filters?.ownerType) {
      clauses.push(`owner_type = $${i++}`);
      params.push(filters.ownerType);
    }
    if (filters?.targetEntityType) {
      clauses.push(`target_entity_type = $${i++}`);
      params.push(filters.targetEntityType);
    }
    const where = clauses.length ? `WHERE ${clauses.join(" AND ")}` : "";
    const { rows } = await postgresService.query(
      `SELECT * FROM boost_products ${where} ORDER BY owner_type, name ASC`,
      params,
    );
    return rows.map((r) => rowToProduct(r as Record<string, unknown>));
  }

  async listAllAdmin(): Promise<BoostProduct[]> {
    const { rows } = await postgresService.query(
      `SELECT * FROM boost_products ORDER BY owner_type, name ASC`,
    );
    return rows.map((r) => rowToProduct(r as Record<string, unknown>));
  }

  async getByKey(key: string): Promise<BoostProduct | null> {
    const { rows } = await postgresService.query(
      `SELECT * FROM boost_products WHERE key = $1 LIMIT 1`,
      [key],
    );
    if (!rows.length) return null;
    return rowToProduct(rows[0] as Record<string, unknown>);
  }

  async getById(id: string): Promise<BoostProduct | null> {
    const { rows } = await postgresService.query(
      `SELECT * FROM boost_products WHERE id = $1`,
      [id],
    );
    if (!rows.length) return null;
    return rowToProduct(rows[0] as Record<string, unknown>);
  }

  async upsertSeed(def: BoostProductSeedDefinition): Promise<BoostProduct> {
    const metadata = {
      ...(def.metadata ?? {}),
      seed_version: 1,
      doctor_paid_ranking: false,
    };
    const { rows } = await postgresService.query(
      `INSERT INTO boost_products (
         key, name, description, owner_type, target_entity_type, campaign_type,
         visibility_template_key, label, price_cents, currency, billing_period,
         duration_days, boost_weight, is_active, metadata
       ) VALUES (
         $1, $2, $3, $4, $5, $6, $7, $8, $9, 'EUR', $10, $11, $12, true, $13::jsonb
       )
       ON CONFLICT (key) DO UPDATE SET
         name = EXCLUDED.name,
         description = EXCLUDED.description,
         owner_type = EXCLUDED.owner_type,
         target_entity_type = EXCLUDED.target_entity_type,
         campaign_type = EXCLUDED.campaign_type,
         visibility_template_key = EXCLUDED.visibility_template_key,
         label = EXCLUDED.label,
         price_cents = EXCLUDED.price_cents,
         billing_period = EXCLUDED.billing_period,
         duration_days = EXCLUDED.duration_days,
         boost_weight = EXCLUDED.boost_weight,
         metadata = EXCLUDED.metadata,
         updated_at = now()
       RETURNING *`,
      [
        def.key,
        def.name,
        def.description,
        def.ownerType,
        def.targetEntityType,
        def.campaignType,
        def.visibilityTemplateKey,
        def.label,
        def.priceCents,
        def.billingPeriod,
        def.durationDays,
        def.boostWeight ?? 1.1,
        JSON.stringify(metadata),
      ],
    );
    return rowToProduct(rows[0] as Record<string, unknown>);
  }

  async update(id: string, input: UpdateBoostProductInput): Promise<BoostProduct | null> {
    const sets: string[] = ["updated_at = now()"];
    const params: unknown[] = [];
    let i = 1;
    const assign = (col: string, val: unknown) => {
      sets.push(`${col} = $${i++}`);
      params.push(val);
    };
    if (input.name !== undefined) assign("name", input.name);
    if (input.description !== undefined) assign("description", input.description);
    if (input.priceCents !== undefined) assign("price_cents", input.priceCents);
    if (input.isActive !== undefined) assign("is_active", input.isActive);
    if (input.boostWeight !== undefined) assign("boost_weight", input.boostWeight);
    if (input.maxImpressions !== undefined) assign("max_impressions", input.maxImpressions);
    if (input.maxClicks !== undefined) assign("max_clicks", input.maxClicks);
    if (input.metadata !== undefined) {
      sets.push(`metadata = $${i++}::jsonb`);
      params.push(JSON.stringify(input.metadata));
    }
    if (sets.length === 1) return this.getById(id);
    params.push(id);
    const { rows } = await postgresService.query(
      `UPDATE boost_products SET ${sets.join(", ")} WHERE id = $${i} RETURNING *`,
      params,
    );
    if (!rows.length) return null;
    return rowToProduct(rows[0] as Record<string, unknown>);
  }
}

export const boostProductRepository = new BoostProductRepository();
