/**
 * PR-13 — Seller delivery capability configuration (availability only, not pricing).
 */

import { postgresService } from "../../../shared/services/postgresService.ts";
import { PrescriptionServiceError } from "../../prescriptions/services/errors.ts";
import type { MarketplaceSellerActor } from "../types/sellerFulfilment.ts";
import type { SupplierDeliveryCapabilitiesResponse } from "../types/deliveryPricing.ts";

function mapCapabilitiesRow(
  sellerTenantId: string,
  row: Record<string, unknown>,
): SupplierDeliveryCapabilitiesResponse {
  return {
    sellerTenantId,
    pickupEnabled: Boolean(row.pickup_enabled),
    localDeliveryEnabled: Boolean(row.local_delivery_enabled),
    carrierDeliveryEnabled: Boolean(row.carrier_delivery_enabled),
    localDeliveryRadiusKm: row.local_delivery_radius_km == null
      ? null
      : Number(row.local_delivery_radius_km),
    freeDeliveryThresholdOverrideAmount:
      row.free_delivery_threshold_override_amount == null
        ? null
        : Number(row.free_delivery_threshold_override_amount),
    updatedAt: String(row.updated_at),
  };
}

const DEFAULT_CAPABILITIES = {
  pickup_enabled: true,
  local_delivery_enabled: false,
  carrier_delivery_enabled: true,
  local_delivery_radius_km: null,
  free_delivery_threshold_override_amount: null,
};

async function ensureCapabilitiesRow(
  sellerTenantId: string,
): Promise<Record<string, unknown>> {
  const existing = await postgresService.query(
    `SELECT pickup_enabled, local_delivery_enabled, carrier_delivery_enabled,
            local_delivery_radius_km, free_delivery_threshold_override_amount,
            updated_at::text
     FROM marketplace.supplier_delivery_capabilities
     WHERE seller_tenant_id = $1::uuid
     LIMIT 1`,
    [sellerTenantId],
  );
  if (existing.rows.length) {
    return existing.rows[0] as Record<string, unknown>;
  }

  const inserted = await postgresService.query(
    `INSERT INTO marketplace.supplier_delivery_capabilities (
       seller_tenant_id, pickup_enabled, local_delivery_enabled,
       carrier_delivery_enabled
     ) VALUES ($1::uuid, true, false, true)
     RETURNING pickup_enabled, local_delivery_enabled, carrier_delivery_enabled,
               local_delivery_radius_km, free_delivery_threshold_override_amount,
               updated_at::text`,
    [sellerTenantId],
  );
  return inserted.rows[0] as Record<string, unknown>;
}

export class MarketplaceSellerDeliveryCapabilitiesService {
  async getCapabilities(
    actor: MarketplaceSellerActor,
  ): Promise<SupplierDeliveryCapabilitiesResponse> {
    const row = await ensureCapabilitiesRow(actor.tenantId);
    return mapCapabilitiesRow(actor.tenantId, row);
  }

  async updateCapabilities(
    actor: MarketplaceSellerActor,
    body: Record<string, unknown>,
  ): Promise<SupplierDeliveryCapabilitiesResponse> {
    if (
      body.baseFeeAmount != null ||
      body.base_fee_amount != null ||
      body.deliveryFeeAmount != null ||
      body.delivery_fee_amount != null ||
      body.deliveryPrice != null
    ) {
      throw PrescriptionServiceError.forbidden(
        "delivery_fee_not_configurable",
        "Sellers cannot set delivery fees; only platform pricing rules apply.",
      );
    }

    await ensureCapabilitiesRow(actor.tenantId);

    const pickupEnabled = body.pickupEnabled ?? body.pickup_enabled;
    const localDeliveryEnabled = body.localDeliveryEnabled ??
      body.local_delivery_enabled;
    const carrierDeliveryEnabled = body.carrierDeliveryEnabled ??
      body.carrier_delivery_enabled;
    const radiusRaw = body.localDeliveryRadiusKm ?? body.local_delivery_radius_km;

    const sets: string[] = [];
    const params: unknown[] = [actor.tenantId];

    if (pickupEnabled !== undefined) {
      params.push(Boolean(pickupEnabled));
      sets.push(`pickup_enabled = $${params.length}`);
    }
    if (localDeliveryEnabled !== undefined) {
      params.push(Boolean(localDeliveryEnabled));
      sets.push(`local_delivery_enabled = $${params.length}`);
    }
    if (carrierDeliveryEnabled !== undefined) {
      params.push(Boolean(carrierDeliveryEnabled));
      sets.push(`carrier_delivery_enabled = $${params.length}`);
    }
    if (radiusRaw !== undefined) {
      const radius = radiusRaw == null || radiusRaw === ""
        ? null
        : Number(radiusRaw);
      if (radius != null && (!Number.isFinite(radius) || radius < 0)) {
        throw PrescriptionServiceError.badRequest(
          "invalid_radius",
          "localDeliveryRadiusKm must be a non-negative number.",
        );
      }
      params.push(radius);
      sets.push(`local_delivery_radius_km = $${params.length}`);
    }

    if (!sets.length) {
      return this.getCapabilities(actor);
    }

    sets.push("updated_at = now()");
    const updated = await postgresService.query(
      `UPDATE marketplace.supplier_delivery_capabilities
       SET ${sets.join(", ")}
       WHERE seller_tenant_id = $1::uuid
       RETURNING pickup_enabled, local_delivery_enabled, carrier_delivery_enabled,
                 local_delivery_radius_km, free_delivery_threshold_override_amount,
                 updated_at::text`,
      params,
    );

    return mapCapabilitiesRow(
      actor.tenantId,
      updated.rows[0] as Record<string, unknown>,
    );
  }
}

let cachedService: MarketplaceSellerDeliveryCapabilitiesService | null = null;

export function marketplaceSellerDeliveryCapabilitiesService():
  MarketplaceSellerDeliveryCapabilitiesService {
  if (!cachedService) {
    cachedService = new MarketplaceSellerDeliveryCapabilitiesService();
  }
  return cachedService;
}

export function _resetMarketplaceSellerDeliveryCapabilitiesServiceForTests(): void {
  cachedService = null;
}
