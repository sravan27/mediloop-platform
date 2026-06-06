import { assertEquals, assertThrows } from "https://deno.land/std@0.224.0/assert/mod.ts";
import {
  assertNoSensitivePaymentFields,
  rowToPublicPaymentMethod,
} from "../../../backend/modules/payments/services/paymentDataBoundary.ts";
import type { PatientPaymentMethodRow } from "../../../backend/modules/payments/types/patientPaymentMethod.ts";

const testOpts = { sanitizeResources: false, sanitizeOps: false } as const;

const sampleRow: PatientPaymentMethodRow = {
  id: "11111111-1111-4111-8111-111111111111",
  user_id: "22222222-2222-4222-8222-222222222222",
  stripe_payment_method_id: "pm_test_123",
  card_brand: "visa",
  card_last4: "4242",
  card_exp_month: 12,
  card_exp_year: 2030,
  billing_name: "Jane Doe",
  nickname: "Personal Card",
  card_theme: "dark",
  is_default: true,
  created_at: "2026-01-01T00:00:00Z",
  updated_at: "2026-01-01T00:00:00Z",
};

Deno.test(
  "rowToPublicPaymentMethod exposes only safe fields",
  testOpts,
  () => {
    const dto = rowToPublicPaymentMethod(sampleRow);
    assertEquals(dto.last4, "4242");
    assertEquals(dto.brand, "visa");
    assertEquals(Object.keys(dto).sort(), [
      "billingName",
      "brand",
      "cardTheme",
      "createdAt",
      "expMonth",
      "expYear",
      "id",
      "isDefault",
      "last4",
      "nickname",
      "stripePaymentMethodId",
    ].sort());
  },
);

Deno.test(
  "assertNoSensitivePaymentFields rejects PAN-like keys",
  testOpts,
  () => {
    assertThrows(
      () =>
        assertNoSensitivePaymentFields({
          paymentMethods: [{ last4: "4242", pan: "4111111111111111" }],
        }),
      Error,
      "forbidden",
    );
    assertThrows(
      () => assertNoSensitivePaymentFields({ cvv: "123" }),
      Error,
      "forbidden",
    );
  },
);

Deno.test(
  "assertNoSensitivePaymentFields allows public list payload",
  testOpts,
  () => {
    assertNoSensitivePaymentFields({
      paymentMethods: [rowToPublicPaymentMethod(sampleRow)],
    });
  },
);
