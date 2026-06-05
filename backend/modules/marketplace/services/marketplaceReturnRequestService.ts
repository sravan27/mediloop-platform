/**
 * PR-12 — Marketplace return request lifecycle (buyer + seller; no Stripe refund).
 */

import { postgresService } from "../../../shared/services/postgresService.ts";
import { PrescriptionServiceError } from "../../prescriptions/services/errors.ts";
import {
  type QueryRunner,
  withTransaction,
} from "../../../shared/services/transaction.ts";
import {
  assertProfileAllowsMarketplaceAuth,
  ensureMarketplaceCustomerRecords,
  getCustomerProfile,
} from "./marketplaceCustomerProfileService.ts";
import type { MarketplaceSellerActor } from "../types/sellerFulfilment.ts";
import { emitSupplierReturnRequestedWebhook } from "./marketplaceSupplierWebhookEventBridge.ts";
import {
  BUYER_RETURN_TRANSITIONS,
  isReturnPolicyEligible,
  resolveReturnPolicyFromItemMetadata,
  SELLER_RETURN_TRANSITIONS,
  type RefundStatus,
  type ReturnRequestItemInput,
  type ReturnRequestItemResponse,
  type ReturnRequestResponse,
  type ReturnRequestStatus,
} from "../types/returnRequest.ts";
import {
  isSupplierSellerTenantId,
  recordSupplierAnalyticsEvent,
} from "./marketplaceSupplierAnalyticsRecorder.ts";

const UUID_RE =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

/** Return requests in these statuses block new active requests for the same order item. */
const ACTIVE_RETURN_STATUSES = [
  "requested",
  "approved",
  "received",
  "refund_pending",
] as const;

export class MarketplaceReturnError extends Error {
  constructor(
    message: string,
    readonly code: string,
    readonly details?: Record<string, unknown>,
  ) {
    super(message);
    this.name = "MarketplaceReturnError";
  }
}

function parseUuid(id: string, field: string): string {
  const trimmed = id.trim();
  if (!UUID_RE.test(trimmed)) {
    throw new MarketplaceReturnError(`${field} must be a UUID.`, "invalid_id");
  }
  return trimmed;
}

function metadataDisplayName(metadata: Record<string, unknown>): string {
  const title = metadata.publicTitle;
  return typeof title === "string" && title.trim() ? title : "Marketplace item";
}

async function getProfileIdForUser(userId: string): Promise<string> {
  let profile = await getCustomerProfile(userId);
  if (!profile) {
    const ensured = await ensureMarketplaceCustomerRecords(userId, {
      profileOrigin: "unknown",
      touchLogin: false,
    });
    profile = ensured.profile;
  }
  assertProfileAllowsMarketplaceAuth(profile);
  return profile.id;
}

type ReturnRequestRow = {
  id: string;
  order_id: string;
  seller_tenant_id: string;
  status: ReturnRequestStatus;
  reason: string;
  customer_message: string | null;
  seller_message: string | null;
  refund_status: RefundStatus;
  requested_at: string;
  approved_at: string | null;
  rejected_at: string | null;
  received_at: string | null;
  created_at: string;
  updated_at: string;
};

type ReturnItemRow = {
  id: string;
  order_item_id: string;
  quantity: number;
  reason: string;
  condition_reported: string | null;
  metadata: Record<string, unknown>;
};

function mapReturnRow(row: Record<string, unknown>): ReturnRequestRow {
  return {
    id: String(row.id),
    order_id: String(row.order_id),
    seller_tenant_id: String(row.seller_tenant_id),
    status: String(row.status) as ReturnRequestStatus,
    reason: String(row.reason),
    customer_message: row.customer_message == null
      ? null
      : String(row.customer_message),
    seller_message: row.seller_message == null ? null : String(row.seller_message),
    refund_status: String(row.refund_status) as RefundStatus,
    requested_at: String(row.requested_at),
    approved_at: row.approved_at == null ? null : String(row.approved_at),
    rejected_at: row.rejected_at == null ? null : String(row.rejected_at),
    received_at: row.received_at == null ? null : String(row.received_at),
    created_at: String(row.created_at),
    updated_at: String(row.updated_at),
  };
}

function toReturnResponse(
  row: ReturnRequestRow,
  items: ReturnItemRow[],
): ReturnRequestResponse {
  return {
    id: row.id,
    orderId: row.order_id,
    sellerTenantId: row.seller_tenant_id,
    status: row.status,
    reason: row.reason,
    customerMessage: row.customer_message,
    sellerMessage: row.seller_message,
    refundStatus: row.refund_status,
    requestedAt: row.requested_at,
    approvedAt: row.approved_at,
    rejectedAt: row.rejected_at,
    receivedAt: row.received_at,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
    orderReference: row.order_id.slice(0, 8),
    items: items.map((item) => ({
      id: item.id,
      orderItemId: item.order_item_id,
      quantity: item.quantity,
      reason: item.reason,
      conditionReported: item.condition_reported,
      displayName: metadataDisplayName(item.metadata),
    })),
  };
}

/** Seller-safe response — no buyer identifiers. */
function toSellerReturnResponse(
  row: ReturnRequestRow,
  items: ReturnItemRow[],
): Omit<ReturnRequestResponse, "customerMessage"> & {
  customerMessage: string | null;
} {
  return toReturnResponse(row, items);
}

async function loadReturnItems(
  returnRequestId: string,
  runner: QueryRunner = postgresService,
): Promise<ReturnItemRow[]> {
  const result = await runner.query(
    `SELECT rri.id::text, rri.order_item_id::text, rri.quantity, rri.reason,
            rri.condition_reported, oi.metadata
     FROM marketplace.return_request_items rri
     JOIN marketplace.order_items oi ON oi.id = rri.order_item_id
     WHERE rri.return_request_id = $1::uuid
     ORDER BY rri.created_at ASC`,
    [returnRequestId],
  );

  return result.rows.map((row) => ({
    id: String((row as Record<string, unknown>).id),
    order_item_id: String((row as Record<string, unknown>).order_item_id),
    quantity: Number((row as Record<string, unknown>).quantity),
    reason: String((row as Record<string, unknown>).reason),
    condition_reported: (row as Record<string, unknown>).condition_reported == null
      ? null
      : String((row as Record<string, unknown>).condition_reported),
    metadata: ((row as Record<string, unknown>).metadata ?? {}) as Record<
      string,
      unknown
    >,
  }));
}

async function loadReturnRequest(
  returnRequestId: string,
  runner: QueryRunner = postgresService,
): Promise<ReturnRequestRow | null> {
  const result = await runner.query(
    `SELECT id::text, order_id::text, seller_tenant_id::text, status, reason,
            customer_message, seller_message, refund_status,
            requested_at::text, approved_at::text, rejected_at::text,
            received_at::text, created_at::text, updated_at::text
     FROM marketplace.return_requests
     WHERE id = $1::uuid
     LIMIT 1`,
    [returnRequestId],
  );
  if (!result.rows.length) return null;
  return mapReturnRow(result.rows[0] as Record<string, unknown>);
}

async function assertSellerShipmentDelivered(
  orderId: string,
  sellerTenantId: string,
): Promise<void> {
  const result = await postgresService.query(
    `SELECT status FROM marketplace.shipments
     WHERE order_id = $1::uuid AND seller_tenant_id = $2::uuid
     ORDER BY created_at DESC
     LIMIT 1`,
    [orderId, sellerTenantId],
  );

  if (!result.rows.length) {
    throw new MarketplaceReturnError(
      "Delivery has not been confirmed for this seller. Returns require a delivered shipment.",
      "RETURN_NOT_DELIVERED",
      { fallback: "no_shipment_row" },
    );
  }

  const status = String((result.rows[0] as Record<string, unknown>).status);
  if (status !== "delivered") {
    throw new MarketplaceReturnError(
      "Items must be delivered before a return can be requested.",
      "RETURN_NOT_DELIVERED",
      { shipmentStatus: status },
    );
  }
}

async function countActiveReturnQuantityForItem(
  orderItemId: string,
  runner: QueryRunner = postgresService,
): Promise<number> {
  const result = await runner.query(
    `SELECT COALESCE(SUM(rri.quantity), 0)::int AS qty
     FROM marketplace.return_request_items rri
     JOIN marketplace.return_requests rr ON rr.id = rri.return_request_id
     WHERE rri.order_item_id = $1::uuid
       AND rr.status = ANY($2::text[])`,
    [orderItemId, ACTIVE_RETURN_STATUSES],
  );
  return Number((result.rows[0] as Record<string, unknown>).qty ?? 0);
}

function assertBuyerTransition(
  current: ReturnRequestStatus,
  target: ReturnRequestStatus,
): void {
  const allowed = BUYER_RETURN_TRANSITIONS[current] ?? [];
  if (!(allowed as readonly string[]).includes(target)) {
    throw new MarketplaceReturnError(
      `Cannot transition return from ${current} to ${target}.`,
      "INVALID_RETURN_TRANSITION",
      { currentStatus: current, targetStatus: target },
    );
  }
}

function assertSellerTransition(
  current: ReturnRequestStatus,
  target: ReturnRequestStatus,
): void {
  const allowed = SELLER_RETURN_TRANSITIONS[current] ?? [];
  if (!(allowed as readonly string[]).includes(target)) {
    throw PrescriptionServiceError.conflict(
      "invalid_return_transition",
      `Cannot transition return from ${current} to ${target}.`,
      { currentStatus: current, targetStatus: target },
    );
  }
}

function parseReturnItemsInput(raw: unknown): ReturnRequestItemInput[] {
  if (!Array.isArray(raw) || raw.length === 0) {
    throw new MarketplaceReturnError(
      "At least one return item is required.",
      "RETURN_ITEMS_REQUIRED",
    );
  }

  return raw.map((entry, index) => {
    if (!entry || typeof entry !== "object") {
      throw new MarketplaceReturnError(
        `Item at index ${index} is invalid.`,
        "RETURN_ITEM_INVALID",
      );
    }
    const obj = entry as Record<string, unknown>;
    const orderItemId = String(obj.orderItemId ?? obj.order_item_id ?? "").trim();
    if (!orderItemId) {
      throw new MarketplaceReturnError(
        `orderItemId is required for item at index ${index}.`,
        "RETURN_ITEM_INVALID",
      );
    }
    const quantity = Number(obj.quantity);
    if (!Number.isInteger(quantity) || quantity <= 0) {
      throw new MarketplaceReturnError(
        `quantity must be a positive integer for item at index ${index}.`,
        "RETURN_QUANTITY_INVALID",
      );
    }
    const reason = String(obj.reason ?? "").trim();
    if (!reason) {
      throw new MarketplaceReturnError(
        `reason is required for item at index ${index}.`,
        "RETURN_ITEM_INVALID",
      );
    }
    const conditionReported = obj.conditionReported ?? obj.condition_reported;
    return {
      orderItemId,
      quantity,
      reason,
      conditionReported: conditionReported == null
        ? null
        : String(conditionReported).trim() || null,
    };
  });
}

export class MarketplaceReturnRequestService {
  constructor(
    private readonly txRunner: typeof withTransaction = withTransaction,
  ) {}

  async createReturnRequest(
    userId: string,
    orderId: string,
    body: Record<string, unknown>,
  ): Promise<{ returnRequests: ReturnRequestResponse[] }> {
    const parsedOrderId = parseUuid(orderId, "orderId");
    const profileId = await getProfileIdForUser(userId);

    const orderResult = await postgresService.query(
      `SELECT id::text, status, buyer_user_id::text
       FROM marketplace.orders
       WHERE id = $1::uuid AND customer_profile_id = $2::uuid
       LIMIT 1`,
      [parsedOrderId, profileId],
    );
    if (!orderResult.rows.length) {
      throw new MarketplaceReturnError("Order not found.", "ORDER_NOT_FOUND");
    }

    const order = orderResult.rows[0] as Record<string, unknown>;
    if (String(order.status) !== "paid") {
      throw new MarketplaceReturnError(
        "Returns can only be requested for paid orders.",
        "ORDER_NOT_PAID",
      );
    }

    const reason = String(body.reason ?? "").trim();
    if (!reason) {
      throw new MarketplaceReturnError(
        "Return reason is required.",
        "RETURN_REASON_REQUIRED",
      );
    }
    const customerMessage = body.customerMessage ?? body.customer_message;
    const customerMessageStr = customerMessage == null
      ? null
      : String(customerMessage).trim() || null;

    const items = parseReturnItemsInput(body.items);

    const orderItemsResult = await postgresService.query(
      `SELECT id::text, listing_id::text, seller_tenant_id::text, quantity, metadata
       FROM marketplace.order_items
       WHERE order_id = $1::uuid`,
      [parsedOrderId],
    );
    const orderItemsById = new Map<string, Record<string, unknown>>();
    for (const row of orderItemsResult.rows) {
      orderItemsById.set(
        String((row as Record<string, unknown>).id),
        row as Record<string, unknown>,
      );
    }

    type ValidatedItem = ReturnRequestItemInput & {
      sellerTenantId: string;
      purchasedQuantity: number;
    };
    const validated: ValidatedItem[] = [];

    for (const item of items) {
      const orderItem = orderItemsById.get(item.orderItemId);
      if (!orderItem) {
        throw new MarketplaceReturnError(
          "One or more order items do not belong to this order.",
          "ORDER_ITEM_NOT_FOUND",
          { orderItemId: item.orderItemId },
        );
      }

      const purchasedQuantity = Number(orderItem.quantity);
      if (item.quantity > purchasedQuantity) {
        throw new MarketplaceReturnError(
          "Return quantity cannot exceed purchased quantity.",
          "RETURN_QUANTITY_EXCEEDS_PURCHASED",
          { orderItemId: item.orderItemId, purchasedQuantity },
        );
      }

      const metadata = (orderItem.metadata ?? {}) as Record<string, unknown>;
      const policy = resolveReturnPolicyFromItemMetadata(metadata);
      if (!isReturnPolicyEligible(policy)) {
        throw new MarketplaceReturnError(
          "This item is not eligible for return.",
          "ITEM_NOT_RETURNABLE",
          { orderItemId: item.orderItemId, returnPolicy: policy },
        );
      }

      const activeQty = await countActiveReturnQuantityForItem(item.orderItemId);
      if (activeQty + item.quantity > purchasedQuantity) {
        throw new MarketplaceReturnError(
          "An active return request already exists for this item.",
          "DUPLICATE_ACTIVE_RETURN",
          { orderItemId: item.orderItemId, activeQuantity: activeQty },
        );
      }

      validated.push({
        ...item,
        sellerTenantId: String(orderItem.seller_tenant_id),
        purchasedQuantity,
      });
    }

    const bySeller = new Map<string, ValidatedItem[]>();
    for (const item of validated) {
      const list = bySeller.get(item.sellerTenantId) ?? [];
      list.push(item);
      bySeller.set(item.sellerTenantId, list);
    }

    for (const sellerTenantId of bySeller.keys()) {
      await assertSellerShipmentDelivered(parsedOrderId, sellerTenantId);
    }

    const created = await this.txRunner(async (runner) => {
      const responses: ReturnRequestResponse[] = [];

      for (const [sellerTenantId, sellerItems] of bySeller) {
        const insert = await runner.query(
          `INSERT INTO marketplace.return_requests (
             order_id, buyer_user_id, customer_profile_id, seller_tenant_id,
             status, reason, customer_message, refund_status
           ) VALUES ($1::uuid, $2::uuid, $3::uuid, $4::uuid,
             'requested', $5, $6, 'not_applicable')
           RETURNING id::text, order_id::text, seller_tenant_id::text, status,
             reason, customer_message, seller_message, refund_status,
             requested_at::text, approved_at::text, rejected_at::text,
             received_at::text, created_at::text, updated_at::text`,
          [
            parsedOrderId,
            userId,
            profileId,
            sellerTenantId,
            reason,
            customerMessageStr,
          ],
        );

        const row = mapReturnRow(insert.rows[0] as Record<string, unknown>);

        for (const item of sellerItems) {
          await runner.query(
            `INSERT INTO marketplace.return_request_items (
               return_request_id, order_item_id, quantity, reason, condition_reported
             ) VALUES ($1::uuid, $2::uuid, $3, $4, $5)`,
            [
              row.id,
              item.orderItemId,
              item.quantity,
              item.reason,
              item.conditionReported ?? null,
            ],
          );
        }

        const loadedItems = await loadReturnItems(row.id, runner);
        responses.push(toReturnResponse(row, loadedItems));
      }

      return responses;
    });

    for (const rr of created) {
      if (await isSupplierSellerTenantId(rr.sellerTenantId)) {
        emitSupplierReturnRequestedWebhook({
          returnRequestId: rr.id,
          orderId: parsedOrderId,
          sellerTenantId: rr.sellerTenantId,
          reason: rr.reason,
          itemCount: rr.items.length,
        });
      }
      if (!(await isSupplierSellerTenantId(rr.sellerTenantId))) continue;
      for (const item of rr.items) {
        const orderItem = orderItemsById.get(item.orderItemId);
        const listingId = orderItem
          ? String((orderItem as Record<string, unknown>).listing_id ?? "")
          : null;
        recordSupplierAnalyticsEvent({
          sellerTenantId: rr.sellerTenantId,
          listingId: listingId || null,
          eventType: "return_requested",
          customerProfileId: profileId,
          orderId: parsedOrderId,
          orderItemId: item.orderItemId,
          metadata: { quantity: item.quantity },
        });
      }
    }

    return { returnRequests: created };
  }

  async listBuyerReturns(
    userId: string,
    opts: { limit?: string | null; offset?: string | null },
  ): Promise<{ returns: ReturnRequestResponse[]; total: number }> {
    const profileId = await getProfileIdForUser(userId);
    const limit = Math.min(Math.max(Number(opts.limit ?? 50) || 50, 1), 100);
    const offset = Math.max(Number(opts.offset ?? 0) || 0, 0);

    const countResult = await postgresService.query(
      `SELECT COUNT(*)::int AS total
       FROM marketplace.return_requests
       WHERE customer_profile_id = $1::uuid`,
      [profileId],
    );
    const total = Number((countResult.rows[0] as Record<string, unknown>).total ?? 0);

    const rows = await postgresService.query(
      `SELECT id::text, order_id::text, seller_tenant_id::text, status, reason,
              customer_message, seller_message, refund_status,
              requested_at::text, approved_at::text, rejected_at::text,
              received_at::text, created_at::text, updated_at::text
       FROM marketplace.return_requests
       WHERE customer_profile_id = $1::uuid
       ORDER BY created_at DESC
       LIMIT $2 OFFSET $3`,
      [profileId, limit, offset],
    );

    const returns: ReturnRequestResponse[] = [];
    for (const raw of rows.rows) {
      const row = mapReturnRow(raw as Record<string, unknown>);
      const items = await loadReturnItems(row.id);
      returns.push(toReturnResponse(row, items));
    }

    return { returns, total };
  }

  async getBuyerReturn(
    userId: string,
    returnId: string,
  ): Promise<ReturnRequestResponse> {
    const id = parseUuid(returnId, "returnId");
    const profileId = await getProfileIdForUser(userId);

    const row = await postgresService.query(
      `SELECT id::text, order_id::text, seller_tenant_id::text, status, reason,
              customer_message, seller_message, refund_status,
              requested_at::text, approved_at::text, rejected_at::text,
              received_at::text, created_at::text, updated_at::text
       FROM marketplace.return_requests
       WHERE id = $1::uuid AND customer_profile_id = $2::uuid
       LIMIT 1`,
      [id, profileId],
    );
    if (!row.rows.length) {
      throw new MarketplaceReturnError("Return request not found.", "RETURN_NOT_FOUND");
    }

    const mapped = mapReturnRow(row.rows[0] as Record<string, unknown>);
    const items = await loadReturnItems(mapped.id);
    return toReturnResponse(mapped, items);
  }

  async cancelBuyerReturn(
    userId: string,
    returnId: string,
  ): Promise<ReturnRequestResponse> {
    const id = parseUuid(returnId, "returnId");
    const profileId = await getProfileIdForUser(userId);

    return await this.txRunner(async (runner) => {
      const locked = await runner.query(
        `SELECT id::text, order_id::text, seller_tenant_id::text, status, reason,
                customer_message, seller_message, refund_status,
                requested_at::text, approved_at::text, rejected_at::text,
                received_at::text, created_at::text, updated_at::text
         FROM marketplace.return_requests
         WHERE id = $1::uuid AND customer_profile_id = $2::uuid
         FOR UPDATE`,
        [id, profileId],
      );
      if (!locked.rows.length) {
        throw new MarketplaceReturnError(
          "Return request not found.",
          "RETURN_NOT_FOUND",
        );
      }

      const current = mapReturnRow(locked.rows[0] as Record<string, unknown>);
      assertBuyerTransition(current.status, "cancelled");

      await runner.query(
        `UPDATE marketplace.return_requests
         SET status = 'cancelled', updated_at = now()
         WHERE id = $1::uuid`,
        [id],
      );

      const refreshed = await loadReturnRequest(id, runner);
      const items = await loadReturnItems(id, runner);
      return toReturnResponse(refreshed!, items);
    });
  }

  async listSellerReturns(
    actor: MarketplaceSellerActor,
    opts: { status?: string | null; limit?: string | null; offset?: string | null },
  ): Promise<{ returns: ReturnRequestResponse[]; total: number }> {
    const limit = Math.min(Math.max(Number(opts.limit ?? 50) || 50, 1), 100);
    const offset = Math.max(Number(opts.offset ?? 0) || 0, 0);
    const params: unknown[] = [actor.tenantId];
    let statusFilter = "";
    if (opts.status?.trim()) {
      params.push(opts.status.trim());
      statusFilter = ` AND status = $${params.length}`;
    }

    const countResult = await postgresService.query(
      `SELECT COUNT(*)::int AS total
       FROM marketplace.return_requests
       WHERE seller_tenant_id = $1::uuid${statusFilter}`,
      params,
    );
    const total = Number((countResult.rows[0] as Record<string, unknown>).total ?? 0);

    params.push(limit, offset);
    const rows = await postgresService.query(
      `SELECT id::text, order_id::text, seller_tenant_id::text, status, reason,
              customer_message, seller_message, refund_status,
              requested_at::text, approved_at::text, rejected_at::text,
              received_at::text, created_at::text, updated_at::text
       FROM marketplace.return_requests
       WHERE seller_tenant_id = $1::uuid${statusFilter}
       ORDER BY created_at DESC
       LIMIT $${params.length - 1} OFFSET $${params.length}`,
      params,
    );

    const returns: ReturnRequestResponse[] = [];
    for (const raw of rows.rows) {
      const row = mapReturnRow(raw as Record<string, unknown>);
      const items = await loadReturnItems(row.id);
      returns.push(toSellerReturnResponse(row, items));
    }

    return { returns, total };
  }

  async getSellerReturn(
    actor: MarketplaceSellerActor,
    returnId: string,
  ): Promise<ReturnRequestResponse> {
    const id = parseUuid(returnId, "returnId");
    const row = await postgresService.query(
      `SELECT id::text, order_id::text, seller_tenant_id::text, status, reason,
              customer_message, seller_message, refund_status,
              requested_at::text, approved_at::text, rejected_at::text,
              received_at::text, created_at::text, updated_at::text
       FROM marketplace.return_requests
       WHERE id = $1::uuid AND seller_tenant_id = $2::uuid
       LIMIT 1`,
      [id, actor.tenantId],
    );
    if (!row.rows.length) {
      throw PrescriptionServiceError.notFound(
        "return_not_found",
        "Return request does not exist.",
      );
    }

    const mapped = mapReturnRow(row.rows[0] as Record<string, unknown>);
    const items = await loadReturnItems(mapped.id);
    return toSellerReturnResponse(mapped, items);
  }

  private async sellerTransition(
    actor: MarketplaceSellerActor,
    returnId: string,
    targetStatus: ReturnRequestStatus,
    extras?: { sellerMessage?: string | null; refundStatus?: RefundStatus },
  ): Promise<ReturnRequestResponse> {
    const id = parseUuid(returnId, "returnId");

    return await this.txRunner(async (runner) => {
      const locked = await runner.query(
        `SELECT id::text, order_id::text, seller_tenant_id::text, status, reason,
                customer_message, seller_message, refund_status,
                requested_at::text, approved_at::text, rejected_at::text,
                received_at::text, created_at::text, updated_at::text
         FROM marketplace.return_requests
         WHERE id = $1::uuid AND seller_tenant_id = $2::uuid
         FOR UPDATE`,
        [id, actor.tenantId],
      );
      if (!locked.rows.length) {
        throw PrescriptionServiceError.notFound(
          "return_not_found",
          "Return request does not exist.",
        );
      }

      const current = mapReturnRow(locked.rows[0] as Record<string, unknown>);
      assertSellerTransition(current.status, targetStatus);

      const approvedAt = targetStatus === "approved" ? ", approved_at = now()" : "";
      const rejectedAt = targetStatus === "rejected" ? ", rejected_at = now()" : "";
      const receivedAt = targetStatus === "received" ? ", received_at = now()" : "";
      const sellerMessage = extras?.sellerMessage !== undefined
        ? ", seller_message = $3"
        : "";
      const refundSet = extras?.refundStatus
        ? `, refund_status = '${extras.refundStatus}'`
        : "";

      const params: unknown[] = [id, targetStatus];
      if (extras?.sellerMessage !== undefined) {
        params.push(extras.sellerMessage);
      }

      await runner.query(
        `UPDATE marketplace.return_requests
         SET status = $2, updated_at = now()${approvedAt}${rejectedAt}${receivedAt}${sellerMessage}${refundSet}
         WHERE id = $1::uuid`,
        params,
      );

      const refreshed = await loadReturnRequest(id, runner);
      const items = await loadReturnItems(id, runner);
      return toSellerReturnResponse(refreshed!, items);
    });
  }

  approveReturn(
    actor: MarketplaceSellerActor,
    returnId: string,
    body: Record<string, unknown> = {},
  ) {
    const sellerMessage = body.sellerMessage ?? body.seller_message;
    return this.sellerTransition(actor, returnId, "approved", {
      sellerMessage: sellerMessage == null
        ? undefined
        : String(sellerMessage).trim() || null,
    });
  }

  rejectReturn(
    actor: MarketplaceSellerActor,
    returnId: string,
    body: Record<string, unknown> = {},
  ) {
    const sellerMessage = body.sellerMessage ?? body.seller_message;
    return this.sellerTransition(actor, returnId, "rejected", {
      sellerMessage: sellerMessage == null
        ? undefined
        : String(sellerMessage).trim() || null,
    });
  }

  async markReceived(
    actor: MarketplaceSellerActor,
    returnId: string,
  ): Promise<ReturnRequestResponse> {
    const id = parseUuid(returnId, "returnId");

    return await this.txRunner(async (runner) => {
      const locked = await runner.query(
        `SELECT id::text, order_id::text, seller_tenant_id::text, status, reason,
                customer_message, seller_message, refund_status,
                requested_at::text, approved_at::text, rejected_at::text,
                received_at::text, created_at::text, updated_at::text
         FROM marketplace.return_requests
         WHERE id = $1::uuid AND seller_tenant_id = $2::uuid
         FOR UPDATE`,
        [id, actor.tenantId],
      );
      if (!locked.rows.length) {
        throw PrescriptionServiceError.notFound(
          "return_not_found",
          "Return request does not exist.",
        );
      }

      const current = mapReturnRow(locked.rows[0] as Record<string, unknown>);
      assertSellerTransition(current.status, "received");

      await runner.query(
        `UPDATE marketplace.return_requests
         SET status = 'received', received_at = now(), updated_at = now()
         WHERE id = $1::uuid`,
        [id],
      );

      assertSellerTransition("received", "refund_pending");

      await runner.query(
        `UPDATE marketplace.return_requests
         SET status = 'refund_pending', refund_status = 'pending', updated_at = now()
         WHERE id = $1::uuid`,
        [id],
      );

      const refreshed = await loadReturnRequest(id, runner);
      const items = await loadReturnItems(id, runner);
      return toSellerReturnResponse(refreshed!, items);
    });
  }
}

let cachedService: MarketplaceReturnRequestService | null = null;

export function marketplaceReturnRequestService(): MarketplaceReturnRequestService {
  if (!cachedService) cachedService = new MarketplaceReturnRequestService();
  return cachedService;
}

export function _resetMarketplaceReturnRequestServiceForTests(): void {
  cachedService = null;
}
