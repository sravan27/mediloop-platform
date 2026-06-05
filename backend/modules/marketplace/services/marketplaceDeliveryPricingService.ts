/**
 * PR-13 — Platform delivery pricing engine (quote + order fee snapshot).
 */

import { postgresService } from "../../../shared/services/postgresService.ts";
import {
  type QueryRunner,
  withTransaction,
} from "../../../shared/services/transaction.ts";
import {
  assertProfileAllowsMarketplaceAuth,
  ensureMarketplaceCustomerRecords,
  getCustomerProfile,
} from "./marketplaceCustomerProfileService.ts";
import { normalizeDeliveryMethod, type DeliveryMethod } from "../types/shipment.ts";
import {
  capabilityFieldForMethod,
  type DeliveryQuoteAddressInput,
  type DeliveryQuoteResponse,
  normalizeDeliveryCountry,
  parseDeliveryMethod,
} from "../types/deliveryPricing.ts";

const UUID_RE =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

export class MarketplaceDeliveryPricingError extends Error {
  constructor(
    message: string,
    readonly code: string,
    readonly details?: Record<string, unknown>,
  ) {
    super(message);
    this.name = "MarketplaceDeliveryPricingError";
  }
}

type PricingRule = {
  id: string;
  country: string;
  region: string | null;
  delivery_method: DeliveryMethod;
  base_fee_amount: number;
  free_delivery_threshold_amount: number | null;
  currency: string;
  priority: number;
};

type OrderQuoteContext = {
  id: string;
  status: string;
  currency: string;
  subtotal_amount: number;
  seller_tenant_ids: string[];
};

function parseUuid(id: string, field: string): string {
  const trimmed = id.trim();
  if (!UUID_RE.test(trimmed)) {
    throw new MarketplaceDeliveryPricingError(
      `${field} must be a UUID.`,
      "invalid_id",
    );
  }
  return trimmed;
}

async function getProfileIdForUser(userId: string): Promise<string> {
  let profile = await getCustomerProfile(userId);
  if (!profile) {
    const ensured = await ensureMarketplaceCustomerRecords(userId, {
      profileOrigin: "unknown",
      touchLogin: false,
    });
    profile = ensured.profile;
  }
  assertProfileAllowsMarketplaceAuth(profile);
  return profile.id;
}

function parseQuoteAddress(body: Record<string, unknown>): DeliveryQuoteAddressInput {
  const shippingAddress = (body.shippingAddress ?? body.shipping_address) as
    | Record<string, unknown>
    | undefined;
  if (!shippingAddress || typeof shippingAddress !== "object") {
    throw new MarketplaceDeliveryPricingError(
      "shippingAddress is required",
      "SHIPPING_ADDRESS_REQUIRED",
    );
  }
  const country = normalizeDeliveryCountry(shippingAddress.country);
  const postalCode = String(shippingAddress.postalCode ?? shippingAddress.postal_code ?? "")
    .trim();
  const city = String(shippingAddress.city ?? "").trim();
  if (!postalCode || !city) {
    throw new MarketplaceDeliveryPricingError(
      "shippingAddress.postalCode and shippingAddress.city are required",
      "SHIPPING_ADDRESS_INVALID",
    );
  }
  const regionRaw = shippingAddress.region;
  return {
    country,
    postalCode,
    city,
    region: regionRaw == null ? null : String(regionRaw).trim() || null,
  };
}

async function loadOrderQuoteContext(
  orderId: string,
  customerProfileId: string,
): Promise<OrderQuoteContext | null> {
  const orderResult = await postgresService.query(
    `SELECT id::text, status, currency, subtotal_amount
     FROM marketplace.orders
     WHERE id = $1::uuid AND customer_profile_id = $2::uuid
     LIMIT 1`,
    [orderId, customerProfileId],
  );
  if (!orderResult.rows.length) return null;

  const order = orderResult.rows[0] as Record<string, unknown>;
  const sellers = await postgresService.query(
    `SELECT DISTINCT seller_tenant_id::text AS seller_tenant_id
     FROM marketplace.order_items
     WHERE order_id = $1::uuid`,
    [orderId],
  );

  return {
    id: String(order.id),
    status: String(order.status),
    currency: String(order.currency ?? "EUR"),
    subtotal_amount: Number(order.subtotal_amount),
    seller_tenant_ids: sellers.rows.map((row) =>
      String((row as Record<string, unknown>).seller_tenant_id)
    ),
  };
}

async function assertSellerCapabilities(
  sellerTenantIds: string[],
  deliveryMethod: DeliveryMethod,
): Promise<void> {
  if (!sellerTenantIds.length) {
    throw new MarketplaceDeliveryPricingError(
      "Order has no items",
      "ORDER_NOT_QUOTABLE",
    );
  }

  const field = capabilityFieldForMethod(deliveryMethod);
  for (const sellerTenantId of sellerTenantIds) {
    const result = await postgresService.query(
      `SELECT pickup_enabled, local_delivery_enabled, carrier_delivery_enabled
       FROM marketplace.supplier_delivery_capabilities
       WHERE seller_tenant_id = $1::uuid
       LIMIT 1`,
      [sellerTenantId],
    );

    let enabled: boolean;
    if (!result.rows.length) {
      enabled = deliveryMethod === "pickup" || deliveryMethod === "carrier_delivery";
    } else {
      const row = result.rows[0] as Record<string, unknown>;
      enabled = Boolean(row[field]);
    }

    if (!enabled) {
      throw new MarketplaceDeliveryPricingError(
        "Delivery method is not available for one or more sellers on this order",
        "DELIVERY_METHOD_UNAVAILABLE",
        { sellerTenantId, deliveryMethod },
      );
    }
  }
}

export async function findBestActivePricingRule(
  country: string,
  deliveryMethod: DeliveryMethod,
  region: string | null,
  runner: QueryRunner = postgresService,
): Promise<PricingRule | null> {
  const normalizedCountry = normalizeDeliveryCountry(country);
  const result = await runner.query(
    `SELECT id::text, country, region, delivery_method, base_fee_amount,
            free_delivery_threshold_amount, currency, priority
     FROM marketplace.delivery_pricing_rules
     WHERE is_active = true
       AND country = $1
       AND delivery_method = $2
       AND (valid_from IS NULL OR valid_from <= now())
       AND (valid_until IS NULL OR valid_until > now())
       AND (region IS NULL OR region = $3)
     ORDER BY
       CASE WHEN region IS NOT NULL THEN 1 ELSE 0 END DESC,
       priority DESC,
       created_at DESC
     LIMIT 1`,
    [normalizedCountry, deliveryMethod, region],
  );

  if (!result.rows.length) return null;
  const row = result.rows[0] as Record<string, unknown>;
  return {
    id: String(row.id),
    country: String(row.country),
    region: row.region == null ? null : String(row.region),
    delivery_method: String(row.delivery_method) as DeliveryMethod,
    base_fee_amount: Number(row.base_fee_amount),
    free_delivery_threshold_amount: row.free_delivery_threshold_amount == null
      ? null
      : Number(row.free_delivery_threshold_amount),
    currency: String(row.currency ?? "EUR"),
    priority: Number(row.priority),
  };
}

export function calculateDeliveryFee(
  deliveryMethod: DeliveryMethod,
  subtotalAmount: number,
  rule: PricingRule | null,
): { feeAmount: number; freeDeliveryApplied: boolean; ruleId: string | null } {
  if (deliveryMethod === "pickup") {
    return { feeAmount: 0, freeDeliveryApplied: false, ruleId: rule?.id ?? null };
  }

  if (!rule) {
    throw new MarketplaceDeliveryPricingError(
      "No active delivery pricing rule found for this address and method",
      "PRICING_RULE_NOT_FOUND",
    );
  }

  const threshold = rule.free_delivery_threshold_amount;
  if (threshold != null && subtotalAmount >= threshold) {
    return { feeAmount: 0, freeDeliveryApplied: true, ruleId: rule.id };
  }

  return {
    feeAmount: rule.base_fee_amount,
    freeDeliveryApplied: false,
    ruleId: rule.id,
  };
}

async function persistDeliveryQuoteSnapshot(
  runner: QueryRunner,
  orderId: string,
  quote: {
    deliveryMethod: DeliveryMethod;
    deliveryFeeAmount: number;
    currency: string;
    ruleId: string | null;
    freeDeliveryApplied: boolean;
    address: DeliveryQuoteAddressInput;
  },
): Promise<void> {
  const metadata = {
    freeDeliveryApplied: quote.freeDeliveryApplied,
    country: quote.address.country,
    postalCode: quote.address.postalCode,
    city: quote.address.city,
    region: quote.address.region,
    quotedAt: new Date().toISOString(),
  };

  await runner.query(
    `UPDATE marketplace.orders
     SET delivery_method = $2,
         delivery_fee_amount = $3,
         delivery_fee_currency = $4,
         delivery_pricing_rule_id = $5::uuid,
         delivery_quote_metadata = $6::jsonb,
         total_amount = subtotal_amount + $3,
         updated_at = now()
     WHERE id = $1::uuid
       AND status = 'awaiting_payment'`,
    [
      orderId,
      quote.deliveryMethod,
      quote.deliveryFeeAmount,
      quote.currency,
      quote.ruleId,
      JSON.stringify(metadata),
    ],
  );
}

export class MarketplaceDeliveryPricingService {
  constructor(
    private readonly txRunner: typeof withTransaction = withTransaction,
  ) {}

  async quoteDelivery(
    userId: string,
    body: Record<string, unknown>,
  ): Promise<DeliveryQuoteResponse> {
    const orderId = parseUuid(String(body.orderId ?? body.order_id ?? ""), "orderId");
    let deliveryMethod: DeliveryMethod;
    try {
      deliveryMethod = parseDeliveryMethod(body.deliveryMethod ?? body.delivery_method);
    } catch {
      throw new MarketplaceDeliveryPricingError(
        "deliveryMethod must be pickup, local_delivery, or carrier_delivery",
        "INVALID_DELIVERY_METHOD",
      );
    }

    const address = parseQuoteAddress(body);
    const profileId = await getProfileIdForUser(userId);
    const order = await loadOrderQuoteContext(orderId, profileId);
    if (!order) {
      throw new MarketplaceDeliveryPricingError("Order not found", "ORDER_NOT_FOUND");
    }
    if (order.status !== "awaiting_payment") {
      throw new MarketplaceDeliveryPricingError(
        "Delivery quote is only available before payment",
        "ORDER_NOT_QUOTABLE",
        { status: order.status },
      );
    }

    await assertSellerCapabilities(order.seller_tenant_ids, deliveryMethod);

    const rule = await findBestActivePricingRule(
      address.country,
      deliveryMethod,
      address.region ?? null,
    );

    const { feeAmount, freeDeliveryApplied, ruleId } = calculateDeliveryFee(
      deliveryMethod,
      order.subtotal_amount,
      rule,
    );

    const currency = rule?.currency ?? order.currency;

    await this.txRunner(async (runner) => {
      await persistDeliveryQuoteSnapshot(runner, orderId, {
        deliveryMethod,
        deliveryFeeAmount: feeAmount,
        currency,
        ruleId,
        freeDeliveryApplied,
        address,
      });
    });

    return {
      orderId,
      deliveryMethod,
      currency,
      deliveryFeeAmount: feeAmount,
      freeDeliveryApplied,
      ruleId,
      sellerBreakdown: [],
    };
  }

  /** Apply pickup (zero fee) when payment proceeds without a prior quote. */
  async applyPickupIfNeeded(orderId: string): Promise<void> {
    await postgresService.query(
      `UPDATE marketplace.orders
       SET delivery_method = 'pickup',
           delivery_fee_amount = 0,
           delivery_fee_currency = currency,
           delivery_pricing_rule_id = NULL,
           delivery_quote_metadata = jsonb_build_object(
             'freeDeliveryApplied', false,
             'quotedAt', now()::text,
             'autoAppliedPickup', true
           ),
           total_amount = subtotal_amount,
           updated_at = now()
       WHERE id = $1::uuid
         AND status = 'awaiting_payment'
         AND delivery_method IS NULL`,
      [orderId],
    );
  }

  async assertOrderReadyForPayment(order: {
    id: string;
    delivery_method: string | null;
    delivery_fee_amount: number;
    subtotal_amount: number;
    total_amount: number;
  }): Promise<void> {
    const method = order.delivery_method
      ? normalizeDeliveryMethod(order.delivery_method)
      : null;

    if (!method) {
      throw new MarketplaceDeliveryPricingError(
        "Select a delivery method and request a delivery quote before payment",
        "DELIVERY_QUOTE_REQUIRED",
      );
    }

    if (method !== "pickup" && order.delivery_fee_amount == null) {
      throw new MarketplaceDeliveryPricingError(
        "Delivery quote is required for this delivery method",
        "DELIVERY_QUOTE_REQUIRED",
        { deliveryMethod: method },
      );
    }

    const expectedTotal = order.subtotal_amount + (order.delivery_fee_amount ?? 0);
    if (order.total_amount !== expectedTotal) {
      throw new MarketplaceDeliveryPricingError(
        "Order total does not match subtotal plus delivery fee",
        "ORDER_AMOUNT_MISMATCH",
        {
          subtotalAmount: order.subtotal_amount,
          deliveryFeeAmount: order.delivery_fee_amount,
          totalAmount: order.total_amount,
          expectedTotal,
        },
      );
    }
  }
}

let cachedService: MarketplaceDeliveryPricingService | null = null;

export function marketplaceDeliveryPricingService(): MarketplaceDeliveryPricingService {
  if (!cachedService) cachedService = new MarketplaceDeliveryPricingService();
  return cachedService;
}

export function _resetMarketplaceDeliveryPricingServiceForTests(): void {
  cachedService = null;
}
