/**
 * Payment data boundary — Mediloop must never persist or expose PAN, CVV,
 * or raw Stripe card tokens. See PR plan + compliance checklist.
 */

import type {
  PatientPaymentMethodDto,
  PatientPaymentMethodRow,
} from "../types/patientPaymentMethod.ts";

const FORBIDDEN_RESPONSE_KEYS = [
  "pan",
  "card_number",
  "cardNumber",
  "number",
  "cvc",
  "cvv",
  "security_code",
  "raw_token",
  "rawToken",
  "payment_method_token",
] as const;

export function rowToPublicPaymentMethod(
  row: PatientPaymentMethodRow,
): PatientPaymentMethodDto {
  return {
    id: row.id,
    stripePaymentMethodId: row.stripe_payment_method_id,
    brand: row.card_brand,
    last4: row.card_last4,
    expMonth: row.card_exp_month,
    expYear: row.card_exp_year,
    billingName: row.billing_name,
    nickname: row.nickname,
    cardTheme: row.card_theme,
    isDefault: row.is_default,
    createdAt: row.created_at,
  };
}

/** Deep-check JSON-serializable API payloads for forbidden card secrets. */
export function assertNoSensitivePaymentFields(
  value: unknown,
  path = "",
): void {
  if (value == null || typeof value !== "object") return;

  if (Array.isArray(value)) {
    for (let i = 0; i < value.length; i++) {
      assertNoSensitivePaymentFields(value[i], `${path}[${i}]`);
    }
    return;
  }

  for (const [key, child] of Object.entries(value as Record<string, unknown>)) {
    const lower = key.toLowerCase();
    for (const forbidden of FORBIDDEN_RESPONSE_KEYS) {
      if (lower === forbidden.toLowerCase()) {
        throw new Error(
          `Payment data boundary violation at ${path}.${key}: forbidden field`,
        );
      }
    }
    assertNoSensitivePaymentFields(child, path ? `${path}.${key}` : key);
  }
}
