import { postgresService } from "../../../shared/services/postgresService.ts";
import type {
  CreateVisibilityCampaignInput,
  UpdateVisibilityCampaignInput,
  VisibilityCampaign,
  VisibilityCampaignStatus,
} from "../types/visibilityCampaign.ts";

function rowToCampaign(row: Record<string, unknown>): VisibilityCampaign {
  return {
    id: String(row.id),
    name: String(row.name),
    description: row.description != null ? String(row.description) : null,
    ownerTenantId: row.owner_tenant_id != null ? String(row.owner_tenant_id) : null,
    ownerUserId: row.owner_user_id != null ? String(row.owner_user_id) : null,
    ownerType: row.owner_type as VisibilityCampaign["ownerType"],
    campaignType: row.campaign_type as VisibilityCampaign["campaignType"],
    targetEntityType: row.target_entity_type as VisibilityCampaign["targetEntityType"],
    targetEntityId: row.target_entity_id != null ? String(row.target_entity_id) : null,
    geographyJson: row.geography_json as Record<string, unknown> | null,
    categories: Array.isArray(row.categories)
      ? (row.categories as string[])
      : null,
    startAt: new Date(row.start_at as string).toISOString(),
    endAt: new Date(row.end_at as string).toISOString(),
    status: row.status as VisibilityCampaign["status"],
    label: row.label as VisibilityCampaign["label"],
    boostWeight: Number(row.boost_weight),
    maxImpressions: row.max_impressions != null ? Number(row.max_impressions) : null,
    maxClicks: row.max_clicks != null ? Number(row.max_clicks) : null,
    budgetCents: row.budget_cents != null ? Number(row.budget_cents) : null,
    currency: String(row.currency ?? "EUR"),
    metadata: (row.metadata ?? {}) as Record<string, unknown>,
    createdAt: new Date(row.created_at as string).toISOString(),
    updatedAt: new Date(row.updated_at as string).toISOString(),
  };
}

export class VisibilityCampaignRepository {
  async list(filters?: {
    status?: VisibilityCampaignStatus;
    ownerType?: string;
    limit?: number;
  }): Promise<VisibilityCampaign[]> {
    const clauses: string[] = [];
    const params: unknown[] = [];
    let i = 1;
    if (filters?.status) {
      clauses.push(`status = $${i++}`);
      params.push(filters.status);
    }
    if (filters?.ownerType) {
      clauses.push(`owner_type = $${i++}`);
      params.push(filters.ownerType);
    }
    const where = clauses.length ? `WHERE ${clauses.join(" AND ")}` : "";
    const limit = Math.min(filters?.limit ?? 200, 500);
    params.push(limit);
    const { rows } = await postgresService.query(
      `SELECT * FROM visibility_campaigns ${where}
       ORDER BY updated_at DESC
       LIMIT $${i}`,
      params,
    );
    return rows.map((r) => rowToCampaign(r as Record<string, unknown>));
  }

  async getById(id: string): Promise<VisibilityCampaign | null> {
    const { rows } = await postgresService.query(
      `SELECT * FROM visibility_campaigns WHERE id = $1`,
      [id],
    );
    if (!rows.length) return null;
    return rowToCampaign(rows[0] as Record<string, unknown>);
  }

  async getByTemplateKey(templateKey: string): Promise<VisibilityCampaign | null> {
    const { rows } = await postgresService.query(
      `SELECT * FROM visibility_campaigns
       WHERE owner_type = 'platform'
         AND metadata->>'template_key' = $1
       LIMIT 1`,
      [templateKey],
    );
    if (!rows.length) return null;
    return rowToCampaign(rows[0] as Record<string, unknown>);
  }

  async listActiveForTarget(
    targetEntityType: string,
    at: Date = new Date(),
  ): Promise<VisibilityCampaign[]> {
    const { rows } = await postgresService.query(
      `SELECT * FROM visibility_campaigns
       WHERE status = 'active'
         AND start_at <= $1
         AND end_at > $1
         AND target_entity_type = $2
       ORDER BY boost_weight DESC`,
      [at.toISOString(), targetEntityType],
    );
    return rows.map((r) => rowToCampaign(r as Record<string, unknown>));
  }

  async create(input: CreateVisibilityCampaignInput): Promise<VisibilityCampaign> {
    const { rows } = await postgresService.query(
      `INSERT INTO visibility_campaigns (
         name, description, owner_tenant_id, owner_user_id, owner_type,
         campaign_type, target_entity_type, target_entity_id,
         geography_json, categories, start_at, end_at, status, label,
         boost_weight, max_impressions, max_clicks, budget_cents, currency, metadata
       ) VALUES (
         $1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13, $14,
         $15, $16, $17, $18, $19, $20::jsonb
       )
       RETURNING *`,
      [
        input.name,
        input.description ?? null,
        input.ownerTenantId ?? null,
        input.ownerUserId ?? null,
        input.ownerType,
        input.campaignType,
        input.targetEntityType,
        input.targetEntityId ?? null,
        input.geographyJson ? JSON.stringify(input.geographyJson) : null,
        input.categories ?? null,
        input.startAt,
        input.endAt,
        input.status ?? "draft",
        input.label,
        input.boostWeight ?? 1.0,
        input.maxImpressions ?? null,
        input.maxClicks ?? null,
        input.budgetCents ?? null,
        input.currency ?? "EUR",
        JSON.stringify(input.metadata ?? {}),
      ],
    );
    return rowToCampaign(rows[0] as Record<string, unknown>);
  }

  async update(
    id: string,
    input: UpdateVisibilityCampaignInput,
  ): Promise<VisibilityCampaign | null> {
    const sets: string[] = ["updated_at = now()"];
    const params: unknown[] = [];
    let i = 1;
    const assign = (col: string, val: unknown) => {
      sets.push(`${col} = $${i++}`);
      params.push(val);
    };
    if (input.name !== undefined) assign("name", input.name);
    if (input.description !== undefined) assign("description", input.description);
    if (input.startAt !== undefined) assign("start_at", input.startAt);
    if (input.endAt !== undefined) assign("end_at", input.endAt);
    if (input.status !== undefined) assign("status", input.status);
    if (input.label !== undefined) assign("label", input.label);
    if (input.boostWeight !== undefined) assign("boost_weight", input.boostWeight);
    if (input.maxImpressions !== undefined) assign("max_impressions", input.maxImpressions);
    if (input.maxClicks !== undefined) assign("max_clicks", input.maxClicks);
    if (input.budgetCents !== undefined) assign("budget_cents", input.budgetCents);
    if (input.geographyJson !== undefined) {
      assign(
        "geography_json",
        input.geographyJson ? JSON.stringify(input.geographyJson) : null,
      );
    }
    if (input.categories !== undefined) assign("categories", input.categories);
    if (input.metadata !== undefined) {
      sets.push(`metadata = $${i++}::jsonb`);
      params.push(JSON.stringify(input.metadata));
    }
    if (sets.length === 1) return this.getById(id);
    params.push(id);
    const { rows } = await postgresService.query(
      `UPDATE visibility_campaigns SET ${sets.join(", ")}
       WHERE id = $${i}
       RETURNING *`,
      params,
    );
    if (!rows.length) return null;
    return rowToCampaign(rows[0] as Record<string, unknown>);
  }

  async upsertPlatformTemplate(
    templateKey: string,
    input: CreateVisibilityCampaignInput,
  ): Promise<VisibilityCampaign> {
    const metadata = { ...(input.metadata ?? {}), template_key: templateKey };
    const existing = await this.getByTemplateKey(templateKey);
    if (existing) {
      const updated = await this.update(existing.id, {
        name: input.name,
        description: input.description,
        startAt: input.startAt,
        endAt: input.endAt,
        label: input.label,
        boostWeight: input.boostWeight,
        metadata,
      });
      return updated ?? existing;
    }
    return this.create({ ...input, metadata, status: input.status ?? "draft" });
  }

  async setStatus(
    id: string,
    status: VisibilityCampaignStatus,
  ): Promise<VisibilityCampaign | null> {
    const { rows } = await postgresService.query(
      `UPDATE visibility_campaigns
       SET status = $2, updated_at = now()
       WHERE id = $1
       RETURNING *`,
      [id, status],
    );
    if (!rows.length) return null;
    return rowToCampaign(rows[0] as Record<string, unknown>);
  }
}

export const visibilityCampaignRepository = new VisibilityCampaignRepository();
