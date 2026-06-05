/**
 * PR-11 — Marketplace shipment lifecycle (seller + buyer-safe reads).
 */

import { postgresService } from "../../../shared/services/postgresService.ts";
import { PrescriptionServiceError } from "../../prescriptions/services/errors.ts";
import {
  type QueryRunner,
  withTransaction,
} from "../../../shared/services/transaction.ts";
import { marketplaceOrderShippingAddressService } from "./marketplaceOrderShippingAddressService.ts";
import type { MarketplaceSellerActor } from "../types/sellerFulfilment.ts";
import {
  buyerShipmentStatusLabel,
  type BuyerShipmentStatusResponse,
  type DeliveryMethod,
  type SellerShipmentResponse,
  SHIPMENT_TRANSITIONS,
  type ShipmentStatus,
} from "../types/shipment.ts";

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

type ShipmentRow = {
  id: string;
  order_id: string;
  seller_fulfilment_id: string;
  seller_tenant_id: string;
  status: ShipmentStatus;
  delivery_method: DeliveryMethod;
  carrier_name: string | null;
  tracking_number: string | null;
  tracking_url: string | null;
  ready_at: string | null;
  dispatched_at: string | null;
  delivered_at: string | null;
  failed_at: string | null;
  cancelled_at: string | null;
  created_at: string;
  updated_at: string;
};

function mapShipmentRow(row: Record<string, unknown>): ShipmentRow {
  return {
    id: String(row.id),
    order_id: String(row.order_id),
    seller_fulfilment_id: String(row.seller_fulfilment_id),
    seller_tenant_id: String(row.seller_tenant_id),
    status: String(row.status) as ShipmentStatus,
    delivery_method: String(row.delivery_method) as DeliveryMethod,
    carrier_name: row.carrier_name == null ? null : String(row.carrier_name),
    tracking_number: row.tracking_number == null ? null : String(row.tracking_number),
    tracking_url: row.tracking_url == null ? null : String(row.tracking_url),
    ready_at: row.ready_at == null ? null : String(row.ready_at),
    dispatched_at: row.dispatched_at == null ? null : String(row.dispatched_at),
    delivered_at: row.delivered_at == null ? null : String(row.delivered_at),
    failed_at: row.failed_at == null ? null : String(row.failed_at),
    cancelled_at: row.cancelled_at == null ? null : String(row.cancelled_at),
    created_at: String(row.created_at),
    updated_at: String(row.updated_at),
  };
}

const SHIPMENT_SELECT = `
  s.id::text, s.order_id::text, s.seller_fulfilment_id::text,
  s.seller_tenant_id::text, s.status, s.delivery_method,
  s.carrier_name, s.tracking_number, s.tracking_url,
  s.ready_at::text, s.dispatched_at::text, s.delivered_at::text,
  s.failed_at::text, s.cancelled_at::text,
  s.created_at::text, s.updated_at::text
`;

async function toSellerResponse(row: ShipmentRow): Promise<SellerShipmentResponse> {
  const shippingAddress = await marketplaceOrderShippingAddressService
    .getShippingAddressForOrder(row.order_id);

  return {
    id: row.id,
    orderId: row.order_id,
    sellerFulfilmentId: row.seller_fulfilment_id,
    status: row.status,
    deliveryMethod: row.delivery_method,
    carrierName: row.carrier_name,
    trackingNumber: row.tracking_number,
    trackingUrl: row.tracking_url,
    readyAt: row.ready_at,
    dispatchedAt: row.dispatched_at,
    deliveredAt: row.delivered_at,
    failedAt: row.failed_at,
    cancelledAt: row.cancelled_at,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
    orderReference: row.order_id.slice(0, 8),
    shippingAddress,
  };
}

export class MarketplaceShipmentService {
  constructor(
    private readonly txRunner: typeof withTransaction = withTransaction,
  ) {}

  async listSellerShipments(
    actor: MarketplaceSellerActor,
    opts: { status?: string | null; limit?: string | null; offset?: string | null },
  ): Promise<{ shipments: SellerShipmentResponse[]; total: number }> {
    const limit = Math.min(Math.max(Number(opts.limit ?? 50) || 50, 1), 100);
    const offset = Math.max(Number(opts.offset ?? 0) || 0, 0);
    const params: unknown[] = [actor.tenantId];
    let statusFilter = "";

    if (opts.status?.trim()) {
      params.push(opts.status.trim());
      statusFilter = ` AND s.status = $${params.length}`;
    }

    const countResult = await postgresService.query(
      `SELECT COUNT(*)::int AS n FROM marketplace.shipments s
       WHERE s.seller_tenant_id = $1::uuid${statusFilter}`,
      params,
    );
    const total = Number((countResult.rows[0] as { n: number }).n);

    params.push(limit, offset);
    const listResult = await postgresService.query(
      `SELECT ${SHIPMENT_SELECT}
       FROM marketplace.shipments s
       WHERE s.seller_tenant_id = $1::uuid${statusFilter}
       ORDER BY s.created_at DESC
       LIMIT $${params.length - 1} OFFSET $${params.length}`,
      params,
    );

    const shipments: SellerShipmentResponse[] = [];
    for (const row of listResult.rows) {
      shipments.push(await toSellerResponse(mapShipmentRow(row as Record<string, unknown>)));
    }

    return { shipments, total };
  }

  async getSellerShipment(
    actor: MarketplaceSellerActor,
    shipmentId: string,
  ): Promise<SellerShipmentResponse> {
    const id = parseUuid(shipmentId, "shipmentId");
    const result = await postgresService.query(
      `SELECT ${SHIPMENT_SELECT}
       FROM marketplace.shipments s
       WHERE s.id = $1::uuid AND s.seller_tenant_id = $2::uuid
       LIMIT 1`,
      [id, actor.tenantId],
    );
    if (!result.rows.length) {
      throw PrescriptionServiceError.notFound(
        "shipment_not_found",
        "Shipment does not exist.",
      );
    }
    return toSellerResponse(mapShipmentRow(result.rows[0] as Record<string, unknown>));
  }

  private assertTransition(current: ShipmentStatus, next: ShipmentStatus): void {
    const allowed = SHIPMENT_TRANSITIONS[current] ?? [];
    if (!allowed.includes(next)) {
      throw PrescriptionServiceError.conflict(
        "invalid_shipment_transition",
        `Cannot transition from "${current}" to "${next}".`,
        { currentStatus: current, targetStatus: next },
      );
    }
  }

  private async transition(
    actor: MarketplaceSellerActor,
    shipmentId: string,
    targetStatus: ShipmentStatus,
    extras?: {
      carrierName?: string | null;
      trackingNumber?: string | null;
      trackingUrl?: string | null;
    },
  ): Promise<SellerShipmentResponse> {
    const id = parseUuid(shipmentId, "shipmentId");

    return await this.txRunner(async (runner: QueryRunner) => {
      const locked = await runner.query(
        `SELECT ${SHIPMENT_SELECT}
         FROM marketplace.shipments s
         WHERE s.id = $1::uuid AND s.seller_tenant_id = $2::uuid
         FOR UPDATE OF s`,
        [id, actor.tenantId],
      );

      if (!locked.rows.length) {
        throw PrescriptionServiceError.notFound(
          "shipment_not_found",
          "Shipment does not exist.",
        );
      }

      const current = mapShipmentRow(locked.rows[0] as Record<string, unknown>);
      this.assertTransition(current.status, targetStatus);

      const timestampColumn = targetStatus === "dispatched"
        ? "dispatched_at"
        : targetStatus === "delivered"
        ? "delivered_at"
        : targetStatus === "failed"
        ? "failed_at"
        : targetStatus === "cancelled"
        ? "cancelled_at"
        : null;

      const setTimestamp = timestampColumn ? `, ${timestampColumn} = now()` : "";

      if (targetStatus === "dispatched") {
        await runner.query(
          `UPDATE marketplace.shipments
           SET status = $2,
               updated_at = now()${setTimestamp},
               carrier_name = COALESCE($3, carrier_name),
               tracking_number = COALESCE($4, tracking_number),
               tracking_url = COALESCE($5, tracking_url)
           WHERE id = $1::uuid`,
          [
            id,
            targetStatus,
            extras?.carrierName ?? null,
            extras?.trackingNumber ?? null,
            extras?.trackingUrl ?? null,
          ],
        );
      } else {
        await runner.query(
          `UPDATE marketplace.shipments
           SET status = $2, updated_at = now()${setTimestamp}
           WHERE id = $1::uuid`,
          [id, targetStatus],
        );
      }

      const refreshed = await runner.query(
        `SELECT ${SHIPMENT_SELECT} FROM marketplace.shipments s WHERE s.id = $1::uuid`,
        [id],
      );
      return toSellerResponse(mapShipmentRow(refreshed.rows[0] as Record<string, unknown>));
    });
  }

  markDispatched(
    actor: MarketplaceSellerActor,
    shipmentId: string,
    body: Record<string, unknown> = {},
  ) {
    return this.transition(actor, shipmentId, "dispatched", {
      carrierName: body.carrierName != null || body.carrier_name != null
        ? String(body.carrierName ?? body.carrier_name).trim() || null
        : undefined,
      trackingNumber: body.trackingNumber != null || body.tracking_number != null
        ? String(body.trackingNumber ?? body.tracking_number).trim() || null
        : undefined,
      trackingUrl: body.trackingUrl != null || body.tracking_url != null
        ? String(body.trackingUrl ?? body.tracking_url).trim() || null
        : undefined,
    });
  }

  markDelivered(actor: MarketplaceSellerActor, shipmentId: string) {
    return this.transition(actor, shipmentId, "delivered");
  }

  markFailed(actor: MarketplaceSellerActor, shipmentId: string) {
    return this.transition(actor, shipmentId, "failed");
  }

  /** Buyer-safe shipment statuses for an order (no seller tenant ids). */
  async listBuyerShipmentStatuses(
    orderId: string,
  ): Promise<BuyerShipmentStatusResponse[]> {
    const result = await postgresService.query(
      `SELECT status, delivery_method
       FROM marketplace.shipments
       WHERE order_id = $1::uuid
       ORDER BY created_at ASC`,
      [orderId],
    );

    return result.rows.map((row) => {
      const status = String((row as Record<string, unknown>).status) as ShipmentStatus;
      const deliveryMethod = String(
        (row as Record<string, unknown>).delivery_method,
      ) as DeliveryMethod;
      return {
        status,
        buyerStatusLabel: buyerShipmentStatusLabel(status),
        deliveryMethod,
      };
    });
  }
}

let cachedService: MarketplaceShipmentService | null = null;

export function marketplaceShipmentService(): MarketplaceShipmentService {
  if (!cachedService) cachedService = new MarketplaceShipmentService();
  return cachedService;
}

export function _resetMarketplaceShipmentServiceForTests(): void {
  cachedService = null;
}
