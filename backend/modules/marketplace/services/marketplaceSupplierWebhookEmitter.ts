/**
 * PR-18 — Enqueue supplier webhook deliveries for marketplace events.
 */

import {
  MarketplaceSupplierWebhookRepository,
  marketplaceSupplierWebhookRepository,
} from "../repositories/marketplaceSupplierWebhookRepository.ts";
import type { SupplierWebhookEventType } from "../types/supplierDeveloper.ts";

export class MarketplaceSupplierWebhookEmitter {
  constructor(
    private readonly repo: MarketplaceSupplierWebhookRepository =
      marketplaceSupplierWebhookRepository,
  ) {}

  async enqueueForSeller(
    sellerTenantId: string,
    eventType: SupplierWebhookEventType,
    payload: Record<string, unknown>,
  ): Promise<string[]> {
    const endpoints = await this.repo.listActiveEndpointsForEvent(
      sellerTenantId,
      eventType,
    );
    const deliveryIds: string[] = [];
    for (const endpoint of endpoints) {
      const id = await this.repo.createDelivery({
        endpointId: endpoint.id,
        sellerTenantId,
        eventType,
        payload,
      });
      deliveryIds.push(id);
    }
    return deliveryIds;
  }

  async enqueueForEndpoint(
    endpointId: string,
    sellerTenantId: string,
    eventType: SupplierWebhookEventType,
    payload: Record<string, unknown>,
  ): Promise<string> {
    return await this.repo.createDelivery({
      endpointId,
      sellerTenantId,
      eventType,
      payload,
    });
  }
}

export const marketplaceSupplierWebhookEmitter =
  new MarketplaceSupplierWebhookEmitter();
