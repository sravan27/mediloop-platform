/**
 * PR-10 — Seller-side fulfilment management for paid marketplace orders.
 */

import { postgresService } from "../../../shared/services/postgresService.ts";
import { PrescriptionServiceError } from "../../prescriptions/services/errors.ts";
import {
  type QueryRunner,
  withTransaction,
} from "../../../shared/services/transaction.ts";
import { ensureShipmentForReadyFulfilment } from "./marketplaceShipmentCreationService.ts";
import { emitSupplierFulfilmentWebhook } from "./marketplaceSupplierWebhookEventBridge.ts";
import type {
  MarketplaceSellerActor,
  SellerFulfilmentItemResponse,
  SellerFulfilmentResponse,
  SellerFulfilmentStatus,
} from "../types/sellerFulfilment.ts";
import {
  SELLER_FULFILMENT_TRANSITIONS,
} from "../types/sellerFulfilment.ts";

const UUID_RE =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

function parseUuid(id: string, field: string): string {
  const trimmed = id.trim();
  if (!UUID_RE.test(trimmed)) {
    throw PrescriptionServiceError.badRequest(
      "invalid_id",
      `${field} must be a UUID.`,
    );
  }
  return trimmed;
}

function metadataDisplayName(metadata: Record<string, unknown>): string {
  const title = metadata.publicTitle;
  return typeof title === "string" && title.trim() ? title : "Marketplace item";
}

type FulfilmentRow = {
  id: string;
  order_id: string;
  seller_tenant_id: string;
  status: SellerFulfilmentStatus;
  created_at: string;
  updated_at: string;
  accepted_at: string | null;
  prepared_at: string | null;
  ready_at: string | null;
  cancelled_at: string | null;
  paid_at: string | null;
};

function mapFulfilmentRow(row: Record<string, unknown>): FulfilmentRow {
  return {
    id: String(row.id),
    order_id: String(row.order_id),
    seller_tenant_id: String(row.seller_tenant_id),
    status: String(row.status) as SellerFulfilmentStatus,
    created_at: String(row.created_at),
    updated_at: String(row.updated_at),
    accepted_at: row.accepted_at == null ? null : String(row.accepted_at),
    prepared_at: row.prepared_at == null ? null : String(row.prepared_at),
    ready_at: row.ready_at == null ? null : String(row.ready_at),
    cancelled_at: row.cancelled_at == null ? null : String(row.cancelled_at),
    paid_at: row.paid_at == null ? null : String(row.paid_at),
  };
}

async function loadFulfilmentItems(
  fulfilmentId: string,
  runner: Pick<QueryRunner, "query"> = postgresService,
): Promise<SellerFulfilmentItemResponse[]> {
  const result = await runner.query(
    `SELECT fi.id::text, fi.order_item_id::text, fi.quantity, fi.status,
            oi.listing_id::text, oi.unit_price_amount, oi.line_total_amount,
            oi.currency, oi.metadata
     FROM marketplace.seller_fulfilment_items fi
     JOIN marketplace.order_items oi ON oi.id = fi.order_item_id
     WHERE fi.seller_fulfilment_id = $1::uuid
     ORDER BY fi.created_at ASC`,
    [fulfilmentId],
  );

  return result.rows.map((row) => {
    const r = row as Record<string, unknown>;
    const meta = (r.metadata ?? {}) as Record<string, unknown>;
    return {
      id: String(r.id),
      orderItemId: String(r.order_item_id),
      quantity: Number(r.quantity),
      status: String(r.status) as SellerFulfilmentStatus,
      displayName: metadataDisplayName(meta),
      listingId: String(r.listing_id),
      unitPriceAmount: Number(r.unit_price_amount),
      lineTotalAmount: Number(r.line_total_amount),
      currency: String(r.currency ?? "EUR"),
    };
  });
}

function toResponse(
  row: FulfilmentRow,
  items: SellerFulfilmentItemResponse[],
): SellerFulfilmentResponse {
  const itemCount = items.reduce((sum, item) => sum + item.quantity, 0);
  return {
    id: row.id,
    orderId: row.order_id,
    status: row.status,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
    acceptedAt: row.accepted_at,
    preparedAt: row.prepared_at,
    readyAt: row.ready_at,
    cancelledAt: row.cancelled_at,
    orderPaidAt: row.paid_at,
    orderReference: row.order_id.slice(0, 8),
    items,
    itemCount,
  };
}

export class MarketplaceSellerFulfilmentService {
  constructor(
    private readonly txRunner: typeof withTransaction = withTransaction,
  ) {}

  async listFulfilments(
    actor: MarketplaceSellerActor,
    opts: { status?: string | null; limit?: string | null; offset?: string | null },
  ): Promise<{ fulfilments: SellerFulfilmentResponse[]; total: number }> {
    const limit = Math.min(Math.max(Number(opts.limit ?? 50) || 50, 1), 100);
    const offset = Math.max(Number(opts.offset ?? 0) || 0, 0);
    const params: unknown[] = [actor.tenantId];
    let statusFilter = "";

    if (opts.status?.trim()) {
      params.push(opts.status.trim());
      statusFilter = ` AND sf.status = $${params.length}`;
    }

    const countResult = await postgresService.query(
      `SELECT COUNT(*)::int AS n
       FROM marketplace.seller_fulfilments sf
       JOIN marketplace.orders o ON o.id = sf.order_id
       WHERE sf.seller_tenant_id = $1::uuid
         AND o.status = 'paid'${statusFilter}`,
      params,
    );
    const total = Number((countResult.rows[0] as { n: number }).n);

    params.push(limit, offset);
    const listResult = await postgresService.query(
      `SELECT sf.id::text, sf.order_id::text, sf.seller_tenant_id::text,
              sf.status, sf.created_at::text, sf.updated_at::text,
              sf.accepted_at::text, sf.prepared_at::text, sf.ready_at::text,
              sf.cancelled_at::text, o.paid_at::text
       FROM marketplace.seller_fulfilments sf
       JOIN marketplace.orders o ON o.id = sf.order_id
       WHERE sf.seller_tenant_id = $1::uuid
         AND o.status = 'paid'${statusFilter}
       ORDER BY sf.created_at DESC
       LIMIT $${params.length - 1} OFFSET $${params.length}`,
      params,
    );

    const fulfilments: SellerFulfilmentResponse[] = [];
    for (const row of listResult.rows) {
      const mapped = mapFulfilmentRow(row as Record<string, unknown>);
      const items = await loadFulfilmentItems(mapped.id);
      fulfilments.push(toResponse(mapped, items));
    }

    return { fulfilments, total };
  }

  async getFulfilment(
    actor: MarketplaceSellerActor,
    fulfilmentId: string,
  ): Promise<SellerFulfilmentResponse> {
    const id = parseUuid(fulfilmentId, "fulfilmentId");
    const result = await postgresService.query(
      `SELECT sf.id::text, sf.order_id::text, sf.seller_tenant_id::text,
              sf.status, sf.created_at::text, sf.updated_at::text,
              sf.accepted_at::text, sf.prepared_at::text, sf.ready_at::text,
              sf.cancelled_at::text, o.paid_at::text
       FROM marketplace.seller_fulfilments sf
       JOIN marketplace.orders o ON o.id = sf.order_id
       WHERE sf.id = $1::uuid AND sf.seller_tenant_id = $2::uuid
       LIMIT 1`,
      [id, actor.tenantId],
    );

    if (!result.rows.length) {
      throw PrescriptionServiceError.notFound(
        "seller_fulfilment_not_found",
        "Fulfilment does not exist.",
      );
    }

    const mapped = mapFulfilmentRow(result.rows[0] as Record<string, unknown>);
    const items = await loadFulfilmentItems(mapped.id);
    return toResponse(mapped, items);
  }

  private assertTransition(
    current: SellerFulfilmentStatus,
    next: SellerFulfilmentStatus,
  ): void {
    const allowed = SELLER_FULFILMENT_TRANSITIONS[current] ?? [];
    if (!allowed.includes(next)) {
      throw PrescriptionServiceError.conflict(
        "invalid_fulfilment_transition",
        `Cannot transition from "${current}" to "${next}".`,
        { currentStatus: current, targetStatus: next },
      );
    }
  }

  private async transition(
    actor: MarketplaceSellerActor,
    fulfilmentId: string,
    targetStatus: SellerFulfilmentStatus,
  ): Promise<SellerFulfilmentResponse> {
    const id = parseUuid(fulfilmentId, "fulfilmentId");

    return await this.txRunner(async (runner) => {
      const locked = await runner.query(
        `SELECT sf.id::text, sf.order_id::text, sf.seller_tenant_id::text,
                sf.status, sf.created_at::text, sf.updated_at::text,
                sf.accepted_at::text, sf.prepared_at::text, sf.ready_at::text,
                sf.cancelled_at::text, o.paid_at::text
         FROM marketplace.seller_fulfilments sf
         JOIN marketplace.orders o ON o.id = sf.order_id
         WHERE sf.id = $1::uuid AND sf.seller_tenant_id = $2::uuid
         FOR UPDATE OF sf`,
        [id, actor.tenantId],
      );

      if (!locked.rows.length) {
        throw PrescriptionServiceError.notFound(
          "seller_fulfilment_not_found",
          "Fulfilment does not exist.",
        );
      }

      const current = mapFulfilmentRow(locked.rows[0] as Record<string, unknown>);
      this.assertTransition(current.status, targetStatus);

      const timestampColumn = targetStatus === "accepted"
        ? "accepted_at"
        : targetStatus === "preparing"
        ? "prepared_at"
        : targetStatus === "ready_for_pickup"
        ? "ready_at"
        : targetStatus === "cancelled"
        ? "cancelled_at"
        : null;

      const setTimestamp = timestampColumn
        ? `, ${timestampColumn} = now()`
        : "";

      await runner.query(
        `UPDATE marketplace.seller_fulfilments
         SET status = $2, updated_at = now()${setTimestamp}
         WHERE id = $1::uuid`,
        [id, targetStatus],
      );

      await runner.query(
        `UPDATE marketplace.seller_fulfilment_items
         SET status = $2, updated_at = now()
         WHERE seller_fulfilment_id = $1::uuid`,
        [id, targetStatus],
      );

      if (targetStatus === "ready_for_pickup") {
        await ensureShipmentForReadyFulfilment(id, "carrier_delivery", runner);
      }

      const refreshed = await runner.query(
        `SELECT sf.id::text, sf.order_id::text, sf.seller_tenant_id::text,
                sf.status, sf.created_at::text, sf.updated_at::text,
                sf.accepted_at::text, sf.prepared_at::text, sf.ready_at::text,
                sf.cancelled_at::text, o.paid_at::text
         FROM marketplace.seller_fulfilments sf
         JOIN marketplace.orders o ON o.id = sf.order_id
         WHERE sf.id = $1::uuid`,
        [id],
      );

      const mapped = mapFulfilmentRow(refreshed.rows[0] as Record<string, unknown>);
      const items = await loadFulfilmentItems(mapped.id, runner);
      if (targetStatus === "accepted") {
        emitSupplierFulfilmentWebhook("marketplace.fulfilment.accepted", {
          fulfilmentId: mapped.id,
          orderId: mapped.order_id,
          sellerTenantId: mapped.seller_tenant_id,
          status: mapped.status,
        });
      } else if (targetStatus === "ready_for_pickup") {
        emitSupplierFulfilmentWebhook("marketplace.fulfilment.ready", {
          fulfilmentId: mapped.id,
          orderId: mapped.order_id,
          sellerTenantId: mapped.seller_tenant_id,
          status: mapped.status,
        });
      }
      return toResponse(mapped, items);
    });
  }

  accept(actor: MarketplaceSellerActor, fulfilmentId: string) {
    return this.transition(actor, fulfilmentId, "accepted");
  }

  startPreparation(actor: MarketplaceSellerActor, fulfilmentId: string) {
    return this.transition(actor, fulfilmentId, "preparing");
  }

  markReady(actor: MarketplaceSellerActor, fulfilmentId: string) {
    return this.transition(actor, fulfilmentId, "ready_for_pickup");
  }

  /** Buyer-safe aggregated fulfilment statuses for an order. */
  async listBuyerFulfilmentStatuses(
    orderId: string,
  ): Promise<Array<{ status: SellerFulfilmentStatus; itemCount: number }>> {
    const result = await postgresService.query(
      `SELECT sf.status,
              COALESCE(SUM(fi.quantity), 0)::int AS item_count
       FROM marketplace.seller_fulfilments sf
       LEFT JOIN marketplace.seller_fulfilment_items fi
         ON fi.seller_fulfilment_id = sf.id
       WHERE sf.order_id = $1::uuid
       GROUP BY sf.id, sf.status
       ORDER BY sf.created_at ASC`,
      [orderId],
    );

    return result.rows.map((row) => ({
      status: String((row as Record<string, unknown>).status) as SellerFulfilmentStatus,
      itemCount: Number((row as Record<string, unknown>).item_count),
    }));
  }
}

let cachedService: MarketplaceSellerFulfilmentService | null = null;

export function marketplaceSellerFulfilmentService(): MarketplaceSellerFulfilmentService {
  if (!cachedService) cachedService = new MarketplaceSellerFulfilmentService();
  return cachedService;
}

export function _resetMarketplaceSellerFulfilmentServiceForTests(): void {
  cachedService = null;
}
