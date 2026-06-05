import { postgresService } from "../../../shared/services/postgresService.ts";
import type {
  SupplierWebhookDeliveryRecord,
  SupplierWebhookEndpointRecord,
  SupplierWebhookEventType,
} from "../types/supplierDeveloper.ts";

function mapEndpoint(row: Record<string, unknown>): SupplierWebhookEndpointRecord {
  return {
    id: String(row.id),
    sellerTenantId: String(row.seller_tenant_id),
    url: String(row.url),
    description: row.description == null ? null : String(row.description),
    eventTypes: (row.event_types as string[]).map(String) as SupplierWebhookEventType[],
    status: String(row.status) as SupplierWebhookEndpointRecord["status"],
    createdAt: String(row.created_at),
    updatedAt: String(row.updated_at),
    disabledAt: row.disabled_at == null ? null : String(row.disabled_at),
  };
}

export class MarketplaceSupplierWebhookRepository {
  async listEndpoints(
    sellerTenantId: string,
  ): Promise<SupplierWebhookEndpointRecord[]> {
    const { rows } = await postgresService.query(
      `SELECT id::text, seller_tenant_id::text, url, description, event_types, status,
              created_at::text, updated_at::text, disabled_at::text
       FROM marketplace.supplier_webhook_endpoints
       WHERE seller_tenant_id = $1::uuid
       ORDER BY created_at DESC`,
      [sellerTenantId],
    );
    return rows.map((r) => mapEndpoint(r as Record<string, unknown>));
  }

  async findEndpoint(
    endpointId: string,
    sellerTenantId: string,
  ): Promise<
    (SupplierWebhookEndpointRecord & {
      secretHash: string;
      secretCiphertext: string;
    }) | null
  > {
    const { rows } = await postgresService.query(
      `SELECT id::text, seller_tenant_id::text, url, description, event_types, status,
              secret_hash, secret_ciphertext, created_at::text, updated_at::text,
              disabled_at::text
       FROM marketplace.supplier_webhook_endpoints
       WHERE id = $1::uuid AND seller_tenant_id = $2::uuid
       LIMIT 1`,
      [endpointId, sellerTenantId],
    );
    if (!rows.length) return null;
    const row = rows[0] as Record<string, unknown>;
    return {
      ...mapEndpoint(row),
      secretHash: String(row.secret_hash),
      secretCiphertext: String(row.secret_ciphertext),
    };
  }

  async createEndpoint(input: {
    sellerTenantId: string;
    url: string;
    description: string | null;
    eventTypes: SupplierWebhookEventType[];
    secretHash: string;
    secretCiphertext: string;
  }): Promise<SupplierWebhookEndpointRecord> {
    const { rows } = await postgresService.query(
      `INSERT INTO marketplace.supplier_webhook_endpoints (
         seller_tenant_id, url, description, event_types, secret_hash, secret_ciphertext
       ) VALUES ($1::uuid, $2, $3, $4::text[], $5, $6)
       RETURNING id::text, seller_tenant_id::text, url, description, event_types, status,
                 created_at::text, updated_at::text, disabled_at::text`,
      [
        input.sellerTenantId,
        input.url,
        input.description,
        input.eventTypes,
        input.secretHash,
        input.secretCiphertext,
      ],
    );
    return mapEndpoint(rows[0] as Record<string, unknown>);
  }

  async updateEndpoint(
    endpointId: string,
    sellerTenantId: string,
    patch: {
      url?: string;
      description?: string | null;
      eventTypes?: SupplierWebhookEventType[];
      status?: "active" | "disabled";
    },
  ): Promise<SupplierWebhookEndpointRecord | null> {
    const sets: string[] = ["updated_at = now()"];
    const params: unknown[] = [endpointId, sellerTenantId];
    let idx = 3;
    if (patch.url != null) {
      sets.push(`url = $${idx}`);
      params.push(patch.url);
      idx++;
    }
    if (patch.description !== undefined) {
      sets.push(`description = $${idx}`);
      params.push(patch.description);
      idx++;
    }
    if (patch.eventTypes != null) {
      sets.push(`event_types = $${idx}::text[]`);
      params.push(patch.eventTypes);
      idx++;
    }
    if (patch.status != null) {
      sets.push(`status = $${idx}`);
      params.push(patch.status);
      idx++;
      if (patch.status === "disabled") {
        sets.push("disabled_at = now()");
      } else {
        sets.push("disabled_at = NULL");
      }
    }
    const { rows } = await postgresService.query(
      `UPDATE marketplace.supplier_webhook_endpoints
       SET ${sets.join(", ")}
       WHERE id = $1::uuid AND seller_tenant_id = $2::uuid
       RETURNING id::text, seller_tenant_id::text, url, description, event_types, status,
                 created_at::text, updated_at::text, disabled_at::text`,
      params,
    );
    if (!rows.length) return null;
    return mapEndpoint(rows[0] as Record<string, unknown>);
  }

  async deleteEndpoint(
    endpointId: string,
    sellerTenantId: string,
  ): Promise<boolean> {
    const { rows } = await postgresService.query(
      `DELETE FROM marketplace.supplier_webhook_endpoints
       WHERE id = $1::uuid AND seller_tenant_id = $2::uuid
       RETURNING id::text`,
      [endpointId, sellerTenantId],
    );
    return rows.length > 0;
  }

  async listActiveEndpointsForEvent(
    sellerTenantId: string,
    eventType: SupplierWebhookEventType,
  ): Promise<
    Array<
      SupplierWebhookEndpointRecord & {
        secretHash: string;
        secretCiphertext: string;
      }
    >
  > {
    const { rows } = await postgresService.query(
      `SELECT id::text, seller_tenant_id::text, url, description, event_types, status,
              secret_hash, secret_ciphertext, created_at::text, updated_at::text,
              disabled_at::text
       FROM marketplace.supplier_webhook_endpoints
       WHERE seller_tenant_id = $1::uuid
         AND status = 'active'
         AND $2 = ANY(event_types)`,
      [sellerTenantId, eventType],
    );
    return rows.map((r) => {
      const row = r as Record<string, unknown>;
      return {
        ...mapEndpoint(row),
        secretHash: String(row.secret_hash),
        secretCiphertext: String(row.secret_ciphertext),
      };
    });
  }

  async createDelivery(input: {
    endpointId: string;
    sellerTenantId: string;
    eventType: SupplierWebhookEventType;
    payload: Record<string, unknown>;
  }): Promise<string> {
    const { rows } = await postgresService.query(
      `INSERT INTO marketplace.supplier_webhook_deliveries (
         endpoint_id, seller_tenant_id, event_type, payload
       ) VALUES ($1::uuid, $2::uuid, $3, $4::jsonb)
       RETURNING id::text`,
      [
        input.endpointId,
        input.sellerTenantId,
        input.eventType,
        JSON.stringify(input.payload),
      ],
    );
    return String((rows[0] as Record<string, unknown>).id);
  }

  async claimPendingDeliveries(limit = 20): Promise<
    Array<{
      id: string;
      endpointId: string;
      sellerTenantId: string;
      eventType: SupplierWebhookEventType;
      payload: Record<string, unknown>;
      attemptCount: number;
      url: string;
      secretCiphertext: string;
      endpointStatus: string;
    }>
  > {
    const { rows } = await postgresService.query(
      `WITH claimed AS (
         SELECT d.id
         FROM marketplace.supplier_webhook_deliveries d
         JOIN marketplace.supplier_webhook_endpoints e ON e.id = d.endpoint_id
         WHERE d.status = 'pending'
           AND d.next_attempt_at <= now()
           AND e.status = 'active'
         ORDER BY d.created_at ASC
         LIMIT $1
         FOR UPDATE OF d SKIP LOCKED
       )
       UPDATE marketplace.supplier_webhook_deliveries d
       SET attempt_count = d.attempt_count + 1
       FROM claimed c
       JOIN marketplace.supplier_webhook_endpoints e ON e.id = d.endpoint_id
       WHERE d.id = c.id
       RETURNING d.id::text, d.endpoint_id::text, d.seller_tenant_id::text,
                 d.event_type, d.payload, d.attempt_count,
                 e.url, e.secret_ciphertext, e.status AS endpoint_status`,
      [limit],
    );
    return rows.map((r) => {
      const row = r as Record<string, unknown>;
      return {
        id: String(row.id),
        endpointId: String(row.endpoint_id),
        sellerTenantId: String(row.seller_tenant_id),
        eventType: String(row.event_type) as SupplierWebhookEventType,
        payload: row.payload as Record<string, unknown>,
        attemptCount: Number(row.attempt_count),
        url: String(row.url),
        secretCiphertext: String(row.secret_ciphertext),
        endpointStatus: String(row.endpoint_status),
      };
    });
  }

  async markDelivered(
    deliveryId: string,
    responseStatus: number,
    responseBodyPreview: string | null,
  ): Promise<void> {
    await postgresService.query(
      `UPDATE marketplace.supplier_webhook_deliveries
       SET status = 'delivered', delivered_at = now(),
           response_status = $2, response_body_preview = $3
       WHERE id = $1::uuid`,
      [deliveryId, responseStatus, responseBodyPreview],
    );
  }

  async markFailedOrRetry(
    deliveryId: string,
    responseStatus: number | null,
    responseBodyPreview: string | null,
    attemptCount: number,
  ): Promise<void> {
    const maxAttempts = 8;
    if (attemptCount >= maxAttempts) {
      await postgresService.query(
        `UPDATE marketplace.supplier_webhook_deliveries
         SET status = 'failed', failed_at = now(),
             response_status = $2, response_body_preview = $3
         WHERE id = $1::uuid`,
        [deliveryId, responseStatus, responseBodyPreview],
      );
      return;
    }
    const backoffSec = Math.min(30 * Math.pow(2, attemptCount - 1), 3600);
    await postgresService.query(
      `UPDATE marketplace.supplier_webhook_deliveries
       SET response_status = $2, response_body_preview = $3,
           next_attempt_at = now() + ($4 || ' seconds')::interval
       WHERE id = $1::uuid`,
      [deliveryId, responseStatus, responseBodyPreview, String(backoffSec)],
    );
  }

  async listDeliveries(
    sellerTenantId: string,
    endpointId?: string,
    limit = 50,
  ): Promise<SupplierWebhookDeliveryRecord[]> {
    const params: unknown[] = [sellerTenantId, limit];
    let filter = "";
    if (endpointId) {
      filter = " AND endpoint_id = $3::uuid";
      params.push(endpointId);
    }
    const { rows } = await postgresService.query(
      `SELECT id::text, endpoint_id::text, seller_tenant_id::text, event_type, status,
              attempt_count, response_status, response_body_preview,
              created_at::text, delivered_at::text, failed_at::text
       FROM marketplace.supplier_webhook_deliveries
       WHERE seller_tenant_id = $1::uuid${filter}
       ORDER BY created_at DESC
       LIMIT $2`,
      params,
    );
    return rows.map((r) => {
      const row = r as Record<string, unknown>;
      return {
        id: String(row.id),
        endpointId: String(row.endpoint_id),
        sellerTenantId: String(row.seller_tenant_id),
        eventType: String(row.event_type) as SupplierWebhookEventType,
        status: String(row.status) as SupplierWebhookDeliveryRecord["status"],
        attemptCount: Number(row.attempt_count),
        responseStatus: row.response_status == null
          ? null
          : Number(row.response_status),
        responseBodyPreview: row.response_body_preview == null
          ? null
          : String(row.response_body_preview),
        createdAt: String(row.created_at),
        deliveredAt: row.delivered_at == null ? null : String(row.delivered_at),
        failedAt: row.failed_at == null ? null : String(row.failed_at),
      };
    });
  }
}

export const marketplaceSupplierWebhookRepository =
  new MarketplaceSupplierWebhookRepository();
