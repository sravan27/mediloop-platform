import { postgresService } from "../../../shared/services/postgresService.ts";
import {
  type QueryRunner,
  withTransaction,
} from "../../../shared/services/transaction.ts";
import {
  MarketplaceCartError,
  validateMarketplaceLineQuantity,
  type MarketplaceCartItemRow,
} from "./marketplaceCartService.ts";
import {
  assertProfileAllowsMarketplaceAuth,
  ensureMarketplaceCustomerRecords,
  getCustomerProfile,
} from "./marketplaceCustomerProfileService.ts";
import {
  resolvePublicListingById,
  type PublicListingSnapshot,
} from "./marketplacePublicListingResolver.ts";
import {
  buyerStatusLabel,
  type BuyerFulfilmentStatusResponse,
} from "../types/sellerFulfilment.ts";
import { marketplaceSellerFulfilmentService } from "./marketplaceSellerFulfilmentService.ts";
import {
  type BuyerShipmentStatusResponse,
} from "../types/shipment.ts";
import { marketplaceShipmentService } from "./marketplaceShipmentService.ts";
import { marketplaceOrderShippingAddressService } from "./marketplaceOrderShippingAddressService.ts";
import { recordSupplierAnalyticsCheckoutStarted } from "./marketplaceSupplierAnalyticsRecorder.ts";
import type { ShippingAddressSnapshot } from "../types/shipment.ts";

export type MarketplaceOrderItemResponse = {
  id: string;
  listingId: string;
  quantity: number;
  unitPriceAmount: number;
  lineTotalAmount: number;
  currency: string;
  displayName: string;
  imageUrl: string | null;
  categoryLabel: string | null;
  sellerType?: "pharmacy" | "supplier";
  publicAvailability?: string;
};

export type MarketplaceOrderResponse = {
  order: {
    id: string;
    status: string;
    currency: string;
    subtotalAmount: number;
    totalAmount: number;
    paymentStatus: string;
    createdAt: string;
    updatedAt: string;
    items: MarketplaceOrderItemResponse[];
    itemCount: number;
    deliveryMethod?: string | null;
    deliveryFeeAmount?: number;
    deliveryFeeCurrency?: string | null;
    sellerFulfilments?: BuyerFulfilmentStatusResponse[];
    shipments?: BuyerShipmentStatusResponse[];
    shippingAddress?: ShippingAddressSnapshot;
  };
};

export type MarketplaceOrderListResponse = {
  orders: Array<{
    id: string;
    status: string;
    currency: string;
    subtotalAmount: number;
    totalAmount: number;
    paymentStatus: string;
    createdAt: string;
    updatedAt: string;
    itemCount: number;
  }>;
};

export class MarketplaceCheckoutError extends Error {
  constructor(
    message: string,
    readonly code: string,
    readonly details?: Record<string, unknown>,
  ) {
    super(message);
    this.name = "MarketplaceCheckoutError";
  }
}

type ValidatedCheckoutLine = {
  listingId: string;
  sellerTenantId: string;
  productId: string | null;
  quantity: number;
  unitPriceAmount: number;
  lineTotalAmount: number;
  currency: string;
  publicAvailabilitySnapshot: string | null;
  metadata: Record<string, unknown>;
};

type OrderRow = {
  id: string;
  status: string;
  currency: string;
  subtotal_amount: number;
  total_amount: number;
  payment_status: string;
  created_at: string;
  updated_at: string;
  delivery_method: string | null;
  delivery_fee_amount: number;
  delivery_fee_currency: string | null;
};

type OrderItemRow = {
  id: string;
  listing_id: string;
  quantity: number;
  unit_price_amount: number;
  line_total_amount: number;
  currency: string;
  public_availability_snapshot: string | null;
  metadata: Record<string, unknown>;
};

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

async function loadActiveCartRow(
  customerProfileId: string,
): Promise<{ id: string; currency: string; updated_at: string } | null> {
  const existing = await postgresService.query(
    `SELECT id::text, currency, updated_at::text
     FROM marketplace.carts
     WHERE customer_profile_id = $1::uuid AND status = 'active'
     LIMIT 1`,
    [customerProfileId],
  );
  if (!existing.rows.length) return null;
  return existing.rows[0] as { id: string; currency: string; updated_at: string };
}

async function loadCartItems(cartId: string): Promise<MarketplaceCartItemRow[]> {
  const r = await postgresService.query(
    `SELECT id::text, listing_id::text, product_id::text, seller_tenant_id::text,
            quantity, unit_price_amount, currency, metadata
     FROM marketplace.cart_items
     WHERE cart_id = $1::uuid
     ORDER BY updated_at ASC`,
    [cartId],
  );
  return r.rows.map((row) => ({
    id: String((row as Record<string, unknown>).id),
    listing_id: String((row as Record<string, unknown>).listing_id),
    product_id: (row as Record<string, unknown>).product_id == null
      ? null
      : String((row as Record<string, unknown>).product_id),
    seller_tenant_id: (row as Record<string, unknown>).seller_tenant_id == null
      ? null
      : String((row as Record<string, unknown>).seller_tenant_id),
    quantity: Number((row as Record<string, unknown>).quantity),
    unit_price_amount: (row as Record<string, unknown>).unit_price_amount == null
      ? null
      : Number((row as Record<string, unknown>).unit_price_amount),
    currency: String((row as Record<string, unknown>).currency ?? "EUR"),
    metadata: ((row as Record<string, unknown>).metadata ?? {}) as Record<
      string,
      unknown
    >,
  }));
}

function listingMetadata(snapshot: PublicListingSnapshot): Record<string, unknown> {
  const meta: Record<string, unknown> = {
    publicTitle: snapshot.metadata.publicTitle,
    imageUrl: snapshot.metadata.imageUrl,
    categoryLabel: snapshot.metadata.categoryLabel,
    sellerType: snapshot.metadata.sellerType,
    returnPolicy: "seller_approval_required",
  };
  if (snapshot.publicAvailability) {
    meta.publicAvailability = snapshot.publicAvailability;
  }
  return meta;
}

function metadataDisplayName(metadata: Record<string, unknown>): string {
  const title = metadata.publicTitle;
  return typeof title === "string" && title.trim() ? title : "Marketplace item";
}

function mapOrderItemRow(row: OrderItemRow): MarketplaceOrderItemResponse {
  const meta = row.metadata ?? {};
  const sellerType = meta.sellerType;
  const publicAvailability = row.public_availability_snapshot ??
    (typeof meta.publicAvailability === "string" ? meta.publicAvailability : undefined);

  return {
    id: row.id,
    listingId: row.listing_id,
    quantity: row.quantity,
    unitPriceAmount: row.unit_price_amount,
    lineTotalAmount: row.line_total_amount,
    currency: row.currency,
    displayName: metadataDisplayName(meta),
    imageUrl: typeof meta.imageUrl === "string" ? meta.imageUrl : null,
    categoryLabel: typeof meta.categoryLabel === "string"
      ? meta.categoryLabel
      : null,
    ...(sellerType === "pharmacy" || sellerType === "supplier"
      ? { sellerType }
      : {}),
    ...(publicAvailability ? { publicAvailability } : {}),
  };
}

function toOrderResponse(
  order: OrderRow,
  items: OrderItemRow[],
  extras?: {
    sellerFulfilments?: BuyerFulfilmentStatusResponse[];
    shipments?: BuyerShipmentStatusResponse[];
    shippingAddress?: ShippingAddressSnapshot;
  },
): MarketplaceOrderResponse {
  const mappedItems = items.map(mapOrderItemRow);
  const itemCount = mappedItems.reduce((sum, item) => sum + item.quantity, 0);

  return {
    order: {
      id: order.id,
      status: order.status,
      currency: order.currency,
      subtotalAmount: order.subtotal_amount,
      totalAmount: order.total_amount,
      paymentStatus: order.payment_status,
      createdAt: order.created_at,
      updatedAt: order.updated_at,
      items: mappedItems,
      itemCount,
      ...(order.delivery_method != null
        ? { deliveryMethod: order.delivery_method }
        : {}),
      deliveryFeeAmount: order.delivery_fee_amount ?? 0,
      ...(order.delivery_fee_currency
        ? { deliveryFeeCurrency: order.delivery_fee_currency }
        : {}),
      ...(extras?.sellerFulfilments?.length
        ? { sellerFulfilments: extras.sellerFulfilments }
        : {}),
      ...(extras?.shipments?.length ? { shipments: extras.shipments } : {}),
      ...(extras?.shippingAddress ? { shippingAddress: extras.shippingAddress } : {}),
    },
  };
}

async function revalidateCheckoutLines(
  cartItems: MarketplaceCartItemRow[],
  currency: string,
): Promise<ValidatedCheckoutLine[]> {
  if (!cartItems.length) {
    throw new MarketplaceCheckoutError("Cart is empty", "EMPTY_CART");
  }

  const validated: ValidatedCheckoutLine[] = [];

  for (const line of cartItems) {
    const snapshot = await resolvePublicListingById(line.listing_id);
    if (!snapshot) {
      throw new MarketplaceCheckoutError(
        "One or more cart items are no longer available",
        "LISTING_NOT_AVAILABLE",
        { listingId: line.listing_id },
      );
    }

    let quantity: number;
    try {
      quantity = validateMarketplaceLineQuantity(snapshot, line.quantity);
    } catch (err) {
      if (err instanceof MarketplaceCartError) {
        if (err.code === "QUANTITY_EXCEEDS_AVAILABLE") {
          throw new MarketplaceCheckoutError(
            err.message,
            "QUANTITY_EXCEEDS_AVAILABLE",
            { listingId: line.listing_id, ...err.details },
          );
        }
        throw new MarketplaceCheckoutError(err.message, err.code, err.details);
      }
      throw err;
    }

    if (snapshot.unitPriceAmount == null) {
      throw new MarketplaceCheckoutError(
        "Price is unavailable for one or more cart items",
        "PRICE_UNAVAILABLE",
        { listingId: line.listing_id },
      );
    }

    const lineCurrency = snapshot.currency || currency;
    const lineTotalAmount = snapshot.unitPriceAmount * quantity;

    validated.push({
      listingId: snapshot.listingId,
      sellerTenantId: snapshot.sellerTenantId,
      productId: snapshot.productId,
      quantity,
      unitPriceAmount: snapshot.unitPriceAmount,
      lineTotalAmount,
      currency: lineCurrency,
      publicAvailabilitySnapshot: snapshot.publicAvailability ?? null,
      metadata: listingMetadata(snapshot),
    });
  }

  return validated;
}

async function insertOrderWithItems(
  runner: QueryRunner,
  params: {
    customerProfileId: string;
    buyerUserId: string;
    sourceCartId: string;
    currency: string;
    lines: ValidatedCheckoutLine[];
  },
): Promise<{ orderId: string }> {
  const subtotal = params.lines.reduce((sum, line) => sum + line.lineTotalAmount, 0);
  const total = subtotal;

  const orderInsert = await runner.query(
    `INSERT INTO marketplace.orders (
       customer_profile_id, buyer_user_id, source_cart_id,
       status, currency, subtotal_amount, total_amount, payment_status
     ) VALUES (
       $1::uuid, $2::uuid, $3::uuid,
       'awaiting_payment', $4, $5, $6, 'pending'
     )
     RETURNING id::text AS id`,
    [
      params.customerProfileId,
      params.buyerUserId,
      params.sourceCartId,
      params.currency,
      subtotal,
      total,
    ],
  );

  const orderId = String((orderInsert.rows[0] as Record<string, unknown>).id);

  for (const line of params.lines) {
    await runner.query(
      `INSERT INTO marketplace.order_items (
         order_id, listing_id, seller_tenant_id, product_id,
         quantity, unit_price_amount, line_total_amount, currency,
         public_availability_snapshot, metadata
       ) VALUES (
         $1::uuid, $2::uuid, $3::uuid, $4::uuid,
         $5, $6, $7, $8, $9, $10::jsonb
       )`,
      [
        orderId,
        line.listingId,
        line.sellerTenantId,
        line.productId,
        line.quantity,
        line.unitPriceAmount,
        line.lineTotalAmount,
        line.currency,
        line.publicAvailabilitySnapshot,
        JSON.stringify(line.metadata),
      ],
    );
  }

  const converted = await runner.query(
    `UPDATE marketplace.carts
     SET status = 'converted', updated_at = now()
     WHERE id = $1::uuid AND status = 'active'
     RETURNING id::text AS id`,
    [params.sourceCartId],
  );

  if (!converted.rows.length) {
    throw new MarketplaceCheckoutError(
      "Active cart could not be converted",
      "CART_NOT_ACTIVE",
    );
  }

  return { orderId };
}

async function loadOrderForProfile(
  orderId: string,
  customerProfileId: string,
): Promise<MarketplaceOrderResponse | null> {
  const orderResult = await postgresService.query(
    `SELECT id::text, status, currency, subtotal_amount, total_amount,
            payment_status, created_at::text, updated_at::text,
            delivery_method, delivery_fee_amount, delivery_fee_currency
     FROM marketplace.orders
     WHERE id = $1::uuid AND customer_profile_id = $2::uuid
     LIMIT 1`,
    [orderId, customerProfileId],
  );
  if (!orderResult.rows.length) return null;

  const order = orderResult.rows[0] as Record<string, unknown>;
  const orderRow: OrderRow = {
    id: String(order.id),
    status: String(order.status),
    currency: String(order.currency ?? "EUR"),
    subtotal_amount: Number(order.subtotal_amount),
    total_amount: Number(order.total_amount),
    payment_status: String(order.payment_status),
    created_at: String(order.created_at),
    updated_at: String(order.updated_at),
    delivery_method: order.delivery_method == null ? null : String(order.delivery_method),
    delivery_fee_amount: Number(order.delivery_fee_amount ?? 0),
    delivery_fee_currency: order.delivery_fee_currency == null
      ? null
      : String(order.delivery_fee_currency),
  };
  const itemsResult = await postgresService.query(
    `SELECT id::text, listing_id::text, quantity, unit_price_amount,
            line_total_amount, currency, public_availability_snapshot, metadata
     FROM marketplace.order_items
     WHERE order_id = $1::uuid
     ORDER BY created_at ASC`,
    [orderId],
  );

  const items = itemsResult.rows.map((row) => ({
    id: String((row as Record<string, unknown>).id),
    listing_id: String((row as Record<string, unknown>).listing_id),
    quantity: Number((row as Record<string, unknown>).quantity),
    unit_price_amount: Number((row as Record<string, unknown>).unit_price_amount),
    line_total_amount: Number((row as Record<string, unknown>).line_total_amount),
    currency: String((row as Record<string, unknown>).currency ?? "EUR"),
    public_availability_snapshot: (row as Record<string, unknown>)
        .public_availability_snapshot == null
      ? null
      : String((row as Record<string, unknown>).public_availability_snapshot),
    metadata: ((row as Record<string, unknown>).metadata ?? {}) as Record<
      string,
      unknown
    >,
  }));

  let sellerFulfilments: BuyerFulfilmentStatusResponse[] | undefined;
  let shipments: BuyerShipmentStatusResponse[] | undefined;
  let shippingAddress: ShippingAddressSnapshot | undefined;

  if (order.status === "paid") {
    const statuses = await marketplaceSellerFulfilmentService()
      .listBuyerFulfilmentStatuses(orderId);
    sellerFulfilments = statuses.map((row) => ({
      status: row.status,
      buyerStatusLabel: buyerStatusLabel(row.status),
      itemCount: row.itemCount,
    }));

    const shipmentRows = await marketplaceShipmentService()
      .listBuyerShipmentStatuses(orderId);
    if (shipmentRows.length) shipments = shipmentRows;
  }

  shippingAddress = await marketplaceOrderShippingAddressService
    .getShippingAddressForOrder(orderId) ?? undefined;

  return toOrderResponse(orderRow, items, {
    sellerFulfilments,
    shipments,
    shippingAddress,
  });
}

export class MarketplaceCheckoutService {
  async checkout(userId: string): Promise<MarketplaceOrderResponse> {
    const profileId = await getProfileIdForUser(userId);
    const cart = await loadActiveCartRow(profileId);
    if (!cart) {
      throw new MarketplaceCheckoutError("Cart is empty", "EMPTY_CART");
    }

    const cartItems = await loadCartItems(cart.id);
    const validatedLines = await revalidateCheckoutLines(cartItems, cart.currency);

    const { orderId } = await withTransaction((runner) =>
      insertOrderWithItems(runner, {
        customerProfileId: profileId,
        buyerUserId: userId,
        sourceCartId: cart.id,
        currency: cart.currency,
        lines: validatedLines,
      })
    );

    const order = await loadOrderForProfile(orderId, profileId);
    if (!order) {
      throw new MarketplaceCheckoutError(
        "Order was created but could not be loaded",
        "ORDER_LOAD_FAILED",
      );
    }

    recordSupplierAnalyticsCheckoutStarted(orderId, profileId).catch((err) => {
      console.error("[checkout] supplier analytics checkout_started failed:", err);
    });

    return order;
  }

  async listOrders(userId: string): Promise<MarketplaceOrderListResponse> {
    const profileId = await getProfileIdForUser(userId);
    const rows = await postgresService.query(
      `SELECT o.id::text, o.status, o.currency, o.subtotal_amount, o.total_amount,
              o.payment_status, o.created_at::text, o.updated_at::text,
              COALESCE(SUM(oi.quantity), 0)::int AS item_count
       FROM marketplace.orders o
       LEFT JOIN marketplace.order_items oi ON oi.order_id = o.id
       WHERE o.customer_profile_id = $1::uuid
       GROUP BY o.id
       ORDER BY o.created_at DESC`,
      [profileId],
    );

    return {
      orders: rows.rows.map((row) => ({
        id: String((row as Record<string, unknown>).id),
        status: String((row as Record<string, unknown>).status),
        currency: String((row as Record<string, unknown>).currency ?? "EUR"),
        subtotalAmount: Number((row as Record<string, unknown>).subtotal_amount),
        totalAmount: Number((row as Record<string, unknown>).total_amount),
        paymentStatus: String((row as Record<string, unknown>).payment_status),
        createdAt: String((row as Record<string, unknown>).created_at),
        updatedAt: String((row as Record<string, unknown>).updated_at),
        itemCount: Number((row as Record<string, unknown>).item_count),
      })),
    };
  }

  async getOrder(
    userId: string,
    orderId: string,
  ): Promise<MarketplaceOrderResponse> {
    const profileId = await getProfileIdForUser(userId);
    const order = await loadOrderForProfile(orderId.trim(), profileId);
    if (!order) {
      throw new MarketplaceCheckoutError("Order not found", "ORDER_NOT_FOUND");
    }
    return order;
  }
}

export const marketplaceCheckoutService = new MarketplaceCheckoutService();
