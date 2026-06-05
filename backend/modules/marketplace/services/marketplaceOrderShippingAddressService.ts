/**
 * PR-11 — Buyer shipping address snapshot on marketplace orders.
 */

import { postgresService } from "../../../shared/services/postgresService.ts";
import {
  assertProfileAllowsMarketplaceAuth,
  getCustomerProfile,
} from "./marketplaceCustomerProfileService.ts";
import { MarketplaceCheckoutError } from "./marketplaceCheckoutService.ts";
import type {
  ShippingAddressInput,
  ShippingAddressSnapshot,
} from "../types/shipment.ts";

function trimRequired(value: unknown, field: string): string {
  const s = value == null ? "" : String(value).trim();
  if (!s) {
    throw new MarketplaceCheckoutError(
      `${field} is required`,
      "SHIPPING_ADDRESS_INVALID",
      { field },
    );
  }
  return s;
}

function trimOptional(value: unknown): string | null {
  if (value == null) return null;
  const s = String(value).trim();
  return s.length ? s : null;
}

export function parseShippingAddressInput(
  body: Record<string, unknown>,
): ShippingAddressInput {
  return {
    fullName: trimRequired(body.fullName ?? body.full_name, "fullName"),
    phone: trimOptional(body.phone),
    email: trimOptional(body.email),
    addressLine1: trimRequired(body.addressLine1 ?? body.address_line1, "addressLine1"),
    addressLine2: trimOptional(body.addressLine2 ?? body.address_line2),
    postalCode: trimRequired(body.postalCode ?? body.postal_code, "postalCode"),
    city: trimRequired(body.city, "city"),
    region: trimOptional(body.region),
    country: trimOptional(body.country) ?? "LU",
    deliveryInstructions: trimOptional(
      body.deliveryInstructions ?? body.delivery_instructions,
    ),
  };
}

function mapRow(row: Record<string, unknown>): ShippingAddressSnapshot {
  return {
    fullName: String(row.full_name),
    phone: row.phone == null ? null : String(row.phone),
    email: row.email == null ? null : String(row.email),
    addressLine1: String(row.address_line1),
    addressLine2: row.address_line2 == null ? null : String(row.address_line2),
    postalCode: String(row.postal_code),
    city: String(row.city),
    region: row.region == null ? null : String(row.region),
    country: String(row.country ?? "LU"),
    deliveryInstructions: row.delivery_instructions == null
      ? null
      : String(row.delivery_instructions),
  };
}

async function assertOrderOwnedByUser(
  orderId: string,
  userId: string,
): Promise<{ profileId: string; status: string }> {
  const profile = await getCustomerProfile(userId);
  if (!profile) {
    throw new MarketplaceCheckoutError("Order not found", "ORDER_NOT_FOUND");
  }
  assertProfileAllowsMarketplaceAuth(profile);

  const result = await postgresService.query(
    `SELECT status FROM marketplace.orders
     WHERE id = $1::uuid AND customer_profile_id = $2::uuid
     LIMIT 1`,
    [orderId, profile.id],
  );
  if (!result.rows.length) {
    throw new MarketplaceCheckoutError("Order not found", "ORDER_NOT_FOUND");
  }
  return {
    profileId: profile.id,
    status: String((result.rows[0] as Record<string, unknown>).status),
  };
}

export class MarketplaceOrderShippingAddressService {
  async saveShippingAddress(
    userId: string,
    orderId: string,
    input: ShippingAddressInput,
  ): Promise<{ saved: true }> {
    const owned = await assertOrderOwnedByUser(orderId, userId);
    if (owned.status === "cancelled" || owned.status === "failed") {
      throw new MarketplaceCheckoutError(
        "Order cannot accept a shipping address",
        "ORDER_NOT_ADDRESSABLE",
      );
    }

    await postgresService.query(
      `INSERT INTO marketplace.order_shipping_addresses (
         order_id, customer_profile_id, full_name, phone, email,
         address_line1, address_line2, postal_code, city, region, country,
         delivery_instructions
       ) VALUES (
         $1::uuid, $2::uuid, $3, $4, $5,
         $6, $7, $8, $9, $10, $11, $12
       )
       ON CONFLICT (order_id) DO UPDATE SET
         full_name = EXCLUDED.full_name,
         phone = EXCLUDED.phone,
         email = EXCLUDED.email,
         address_line1 = EXCLUDED.address_line1,
         address_line2 = EXCLUDED.address_line2,
         postal_code = EXCLUDED.postal_code,
         city = EXCLUDED.city,
         region = EXCLUDED.region,
         country = EXCLUDED.country,
         delivery_instructions = EXCLUDED.delivery_instructions,
         updated_at = now()`,
      [
        orderId,
        owned.profileId,
        input.fullName,
        input.phone,
        input.email,
        input.addressLine1,
        input.addressLine2,
        input.postalCode,
        input.city,
        input.region,
        input.country,
        input.deliveryInstructions,
      ],
    );

    return { saved: true };
  }

  async getShippingAddressForOrder(
    orderId: string,
  ): Promise<ShippingAddressSnapshot | null> {
    const result = await postgresService.query(
      `SELECT full_name, phone, email, address_line1, address_line2,
              postal_code, city, region, country, delivery_instructions
       FROM marketplace.order_shipping_addresses
       WHERE order_id = $1::uuid
       LIMIT 1`,
      [orderId],
    );
    if (!result.rows.length) return null;
    return mapRow(result.rows[0] as Record<string, unknown>);
  }

  /** Buyer-safe summary — city/country only for order list cards. */
  async getShippingSummaryForOrder(
    orderId: string,
  ): Promise<{ city: string; country: string } | null> {
    const result = await postgresService.query(
      `SELECT city, country FROM marketplace.order_shipping_addresses
       WHERE order_id = $1::uuid LIMIT 1`,
      [orderId],
    );
    if (!result.rows.length) return null;
    const row = result.rows[0] as Record<string, unknown>;
    return { city: String(row.city), country: String(row.country) };
  }
}

export const marketplaceOrderShippingAddressService =
  new MarketplaceOrderShippingAddressService();
