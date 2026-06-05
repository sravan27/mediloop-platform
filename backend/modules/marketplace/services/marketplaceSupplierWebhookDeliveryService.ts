/**
 * PR-18 — Outbound supplier webhook delivery worker.
 */

import {
  MarketplaceSupplierWebhookRepository,
  marketplaceSupplierWebhookRepository,
} from "../repositories/marketplaceSupplierWebhookRepository.ts";
import { signWebhookPayload } from "../utils/supplierWebhookCrypto.ts";
import { decryptWebhookSecret } from "../utils/webhookSecretStorage.ts";

const RESPONSE_PREVIEW_MAX = 500;

function previewBody(text: string): string {
  return text.length > RESPONSE_PREVIEW_MAX
    ? text.slice(0, RESPONSE_PREVIEW_MAX)
    : text;
}

export type WebhookDeliverySweepResult = {
  claimed: number;
  delivered: number;
  retried: number;
  failed: number;
};

export class MarketplaceSupplierWebhookDeliveryService {
  constructor(
    private readonly repo: MarketplaceSupplierWebhookRepository =
      marketplaceSupplierWebhookRepository,
    private readonly fetchFn: typeof fetch = fetch,
  ) {}

  async processPendingDeliveries(limit = 20): Promise<WebhookDeliverySweepResult> {
    const claimed = await this.repo.claimPendingDeliveries(limit);
    const result: WebhookDeliverySweepResult = {
      claimed: claimed.length,
      delivered: 0,
      retried: 0,
      failed: 0,
    };

    for (const delivery of claimed) {
      if (delivery.endpointStatus !== "active") {
        await this.repo.markFailedOrRetry(
          delivery.id,
          null,
          "endpoint_not_active",
          delivery.attemptCount,
        );
        result.failed++;
        continue;
      }

      try {
        const secret = await decryptWebhookSecret(delivery.secretCiphertext);
        const payloadJson = JSON.stringify(delivery.payload);
        const timestamp = Math.floor(Date.now() / 1000);
        const signature = await signWebhookPayload(
          secret,
          payloadJson,
          timestamp,
        );
        const response = await this.fetchFn(delivery.url, {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
            "X-Mediloop-Signature": `t=${timestamp},v1=${signature}`,
            "X-Mediloop-Event-Type": delivery.eventType,
            "X-Mediloop-Delivery-Id": delivery.id,
          },
          body: payloadJson,
        });
        const bodyText = await response.text().catch(() => "");
        if (response.ok) {
          await this.repo.markDelivered(
            delivery.id,
            response.status,
            previewBody(bodyText) || null,
          );
          result.delivered++;
        } else {
          await this.repo.markFailedOrRetry(
            delivery.id,
            response.status,
            previewBody(bodyText) || null,
            delivery.attemptCount,
          );
          if (delivery.attemptCount >= 8) result.failed++;
          else result.retried++;
        }
      } catch (err) {
        const message = err instanceof Error ? err.message : String(err);
        await this.repo.markFailedOrRetry(
          delivery.id,
          null,
          previewBody(message),
          delivery.attemptCount,
        );
        if (delivery.attemptCount >= 8) result.failed++;
        else result.retried++;
      }
    }

    return result;
  }
}

let cachedService: MarketplaceSupplierWebhookDeliveryService | null = null;

export function marketplaceSupplierWebhookDeliveryService():
  MarketplaceSupplierWebhookDeliveryService {
  if (!cachedService) {
    cachedService = new MarketplaceSupplierWebhookDeliveryService();
  }
  return cachedService;
}

export function _resetMarketplaceSupplierWebhookDeliveryServiceForTests(): void {
  cachedService = null;
}
