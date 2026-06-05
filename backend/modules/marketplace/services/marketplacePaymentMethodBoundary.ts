import { assertNoSensitivePaymentFields } from "../../payments/services/paymentDataBoundary.ts";
import type {
  MarketplacePaymentMethodDto,
  MarketplacePaymentMethodRow,
} from "../types/marketplacePaymentMethod.ts";

const FORBIDDEN_MARKETPLACE_PAYMENT_KEYS = [
  "stripe_customer_id",
  "stripeCustomerId",
  "stripe_payment_method_id",
  "stripePaymentMethodId",
  "clientSecret",
  "client_secret",
  "setupIntent",
  "setup_intent",
] as const;

export function rowToPublicMarketplacePaymentMethod(
  row: MarketplacePaymentMethodRow,
): MarketplacePaymentMethodDto {
  return {
    id: row.id,
    brand: row.brand,
    last4: row.last4,
    expMonth: row.exp_month,
    expYear: row.exp_year,
    isDefault: row.is_default,
    status: row.status,
    createdAt: row.created_at,
  };
}

export function assertNoSensitiveMarketplacePaymentFields(
  value: unknown,
  path = "",
): void {
  assertNoSensitivePaymentFields(value, path);
  if (value == null || typeof value !== "object") return;

  if (Array.isArray(value)) {
    for (let i = 0; i < value.length; i++) {
      assertNoSensitiveMarketplacePaymentFields(value[i], `${path}[${i}]`);
    }
    return;
  }

  for (const [key, child] of Object.entries(value as Record<string, unknown>)) {
    const lower = key.toLowerCase();
    for (const forbidden of FORBIDDEN_MARKETPLACE_PAYMENT_KEYS) {
      if (lower === forbidden.toLowerCase()) {
        throw new Error(
          `Marketplace payment boundary violation at ${path}.${key}: forbidden field`,
        );
      }
    }
    assertNoSensitiveMarketplacePaymentFields(child, path ? `${path}.${key}` : key);
  }
}
