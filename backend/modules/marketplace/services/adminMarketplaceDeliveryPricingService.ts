/**
 * PR-13 — Superadmin delivery pricing rule management.
 */

import { postgresService } from "../../../shared/services/postgresService.ts";
import type { DeliveryMethod } from "../types/shipment.ts";
import {
  type DeliveryPricingRuleRow,
  normalizeDeliveryCountry,
  parseDeliveryMethod,
} from "../types/deliveryPricing.ts";

export class AdminDeliveryPricingError extends Error {
  constructor(
    message: string,
    readonly code: string,
    readonly details?: Record<string, unknown>,
  ) {
    super(message);
    this.name = "AdminDeliveryPricingError";
  }
}

function mapRuleRow(row: Record<string, unknown>): DeliveryPricingRuleRow {
  return {
    id: String(row.id),
    country: String(row.country),
    region: row.region == null ? null : String(row.region),
    deliveryMethod: String(row.delivery_method) as DeliveryMethod,
    baseFeeAmount: Number(row.base_fee_amount),
    perKmAmount: row.per_km_amount == null ? null : Number(row.per_km_amount),
    freeDeliveryThresholdAmount: row.free_delivery_threshold_amount == null
      ? null
      : Number(row.free_delivery_threshold_amount),
    currency: String(row.currency ?? "EUR"),
    isActive: Boolean(row.is_active),
    priority: Number(row.priority),
    validFrom: row.valid_from == null ? null : String(row.valid_from),
    validUntil: row.valid_until == null ? null : String(row.valid_until),
    createdAt: String(row.created_at),
    updatedAt: String(row.updated_at),
  };
}

function parseRuleInput(body: Record<string, unknown>, partial = false) {
  const countryRaw = body.country;
  const deliveryMethodRaw = body.deliveryMethod ?? body.delivery_method;
  const baseFeeRaw = body.baseFeeAmount ?? body.base_fee_amount;

  if (!partial && (countryRaw == null || deliveryMethodRaw == null || baseFeeRaw == null)) {
    throw new AdminDeliveryPricingError(
      "country, deliveryMethod, and baseFeeAmount are required",
      "RULE_INVALID",
    );
  }

  const parsed: Record<string, unknown> = {};
  if (countryRaw != null) parsed.country = normalizeDeliveryCountry(countryRaw);
  if (deliveryMethodRaw != null) {
    try {
      parsed.delivery_method = parseDeliveryMethod(deliveryMethodRaw);
    } catch {
      throw new AdminDeliveryPricingError(
        "Invalid deliveryMethod",
        "RULE_INVALID",
      );
    }
  }
  if (baseFeeRaw != null) {
    const baseFee = Number(baseFeeRaw);
    if (!Number.isInteger(baseFee) || baseFee < 0) {
      throw new AdminDeliveryPricingError(
        "baseFeeAmount must be a non-negative integer (cents)",
        "RULE_INVALID",
      );
    }
    parsed.base_fee_amount = baseFee;
  }

  const regionRaw = body.region;
  if (regionRaw !== undefined) {
    parsed.region = regionRaw == null || String(regionRaw).trim() === ""
      ? null
      : String(regionRaw).trim();
  }

  const thresholdRaw = body.freeDeliveryThresholdAmount ??
    body.free_delivery_threshold_amount;
  if (thresholdRaw !== undefined) {
    parsed.free_delivery_threshold_amount = thresholdRaw == null
      ? null
      : Number(thresholdRaw);
  }

  if (body.currency != null) parsed.currency = String(body.currency).toUpperCase();
  if (body.isActive != null || body.is_active != null) {
    parsed.is_active = Boolean(body.isActive ?? body.is_active);
  }
  if (body.priority != null) parsed.priority = Number(body.priority);

  return parsed;
}

export class AdminMarketplaceDeliveryPricingService {
  async listRules(): Promise<{ rules: DeliveryPricingRuleRow[] }> {
    const result = await postgresService.query(
      `SELECT id::text, country, region, delivery_method, base_fee_amount,
              per_km_amount, free_delivery_threshold_amount, currency,
              is_active, priority, valid_from::text, valid_until::text,
              created_at::text, updated_at::text
       FROM marketplace.delivery_pricing_rules
       ORDER BY country ASC, delivery_method ASC, priority DESC`,
    );
    return {
      rules: result.rows.map((row) => mapRuleRow(row as Record<string, unknown>)),
    };
  }

  async createRule(body: Record<string, unknown>): Promise<{ rule: DeliveryPricingRuleRow }> {
    const parsed = parseRuleInput(body);
    const result = await postgresService.query(
      `INSERT INTO marketplace.delivery_pricing_rules (
         country, region, delivery_method, base_fee_amount,
         free_delivery_threshold_amount, currency, is_active, priority
       ) VALUES ($1, $2, $3, $4, $5, $6, $7, $8)
       RETURNING id::text, country, region, delivery_method, base_fee_amount,
                 per_km_amount, free_delivery_threshold_amount, currency,
                 is_active, priority, valid_from::text, valid_until::text,
                 created_at::text, updated_at::text`,
      [
        parsed.country,
        parsed.region ?? null,
        parsed.delivery_method,
        parsed.base_fee_amount,
        parsed.free_delivery_threshold_amount ?? null,
        parsed.currency ?? "EUR",
        parsed.is_active ?? true,
        parsed.priority ?? 0,
      ],
    );
    return { rule: mapRuleRow(result.rows[0] as Record<string, unknown>) };
  }

  async updateRule(
    ruleId: string,
    body: Record<string, unknown>,
  ): Promise<{ rule: DeliveryPricingRuleRow }> {
    const parsed = parseRuleInput(body, true);
    const sets: string[] = [];
    const params: unknown[] = [ruleId];

    for (const [key, value] of Object.entries(parsed)) {
      params.push(value);
      sets.push(`${key} = $${params.length}`);
    }
    if (!sets.length) {
      throw new AdminDeliveryPricingError("No fields to update", "RULE_INVALID");
    }
    sets.push("updated_at = now()");

    const result = await postgresService.query(
      `UPDATE marketplace.delivery_pricing_rules
       SET ${sets.join(", ")}
       WHERE id = $1::uuid
       RETURNING id::text, country, region, delivery_method, base_fee_amount,
                 per_km_amount, free_delivery_threshold_amount, currency,
                 is_active, priority, valid_from::text, valid_until::text,
                 created_at::text, updated_at::text`,
      params,
    );
    if (!result.rows.length) {
      throw new AdminDeliveryPricingError("Pricing rule not found", "RULE_NOT_FOUND");
    }
    return { rule: mapRuleRow(result.rows[0] as Record<string, unknown>) };
  }

  async deleteRule(ruleId: string): Promise<{ deleted: true }> {
    const result = await postgresService.query(
      `DELETE FROM marketplace.delivery_pricing_rules WHERE id = $1::uuid RETURNING id`,
      [ruleId],
    );
    if (!result.rows.length) {
      throw new AdminDeliveryPricingError("Pricing rule not found", "RULE_NOT_FOUND");
    }
    return { deleted: true };
  }
}

let cachedService: AdminMarketplaceDeliveryPricingService | null = null;

export function adminMarketplaceDeliveryPricingService():
  AdminMarketplaceDeliveryPricingService {
  if (!cachedService) cachedService = new AdminMarketplaceDeliveryPricingService();
  return cachedService;
}

export function _resetAdminMarketplaceDeliveryPricingServiceForTests(): void {
  cachedService = null;
}
