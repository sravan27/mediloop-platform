import { postgresService } from "../../../shared/services/postgresService.ts";
import { isStripeSecretKeyConfigured } from "../../payments/services/stripeSdkClient.ts";
import {
  assertProfileAllowsMarketplaceAuth,
  ensureMarketplaceCustomerRecords,
  getCustomerProfile,
} from "./marketplaceCustomerProfileService.ts";
import {
  MarketplaceStripeCheckoutProvider,
  marketplaceOrderPaymentIdempotencyKey,
  resolveMarketplacePaymentUrls,
  type MarketplaceStripeCheckoutClient,
} from "./marketplaceStripeCheckoutProvider.ts";
import { defaultMarketplaceStripeCheckoutClient } from "./marketplaceStripeCheckoutClientFactory.ts";
import {
  marketplaceDeliveryPricingService,
  MarketplaceDeliveryPricingError,
} from "./marketplaceDeliveryPricingService.ts";
import { deliveryMethodLabel } from "../types/deliveryPricing.ts";

export type MarketplacePaymentRequestResponse = {
  checkoutUrl: string;
  orderId: string;
};

export class MarketplaceOrderPaymentError extends Error {
  constructor(
    message: string,
    readonly code: string,
    readonly details?: Record<string, unknown>,
  ) {
    super(message);
    this.name = "MarketplaceOrderPaymentError";
  }
}

type OrderPaymentRow = {
  id: string;
  customer_profile_id: string;
  buyer_user_id: string;
  status: string;
  currency: string;
  subtotal_amount: number;
  total_amount: number;
  payment_status: string;
  stripe_checkout_session_id: string | null;
  payment_expires_at: string | null;
  delivery_method: string | null;
  delivery_fee_amount: number;
};

type OrderItemPaymentRow = {
  quantity: number;
  unit_price_amount: number;
  line_total_amount: number;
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

function metadataDisplayName(metadata: Record<string, unknown>): string {
  const title = metadata.publicTitle;
  return typeof title === "string" && title.trim() ? title : "Marketplace item";
}

function assertOrderPayable(order: OrderPaymentRow): void {
  if (order.status !== "awaiting_payment") {
    throw new MarketplaceOrderPaymentError(
      "Order is not awaiting payment",
      "ORDER_NOT_PAYABLE",
      { status: order.status },
    );
  }
  if (order.payment_status !== "pending") {
    throw new MarketplaceOrderPaymentError(
      "Order payment is not pending",
      "ORDER_NOT_PAYABLE",
      { paymentStatus: order.payment_status },
    );
  }
}

function validateOrderItemTotals(
  order: OrderPaymentRow,
  items: OrderItemPaymentRow[],
): void {
  if (!items.length) {
    throw new MarketplaceOrderPaymentError(
      "Order has no line items",
      "ORDER_NOT_PAYABLE",
    );
  }

  const computedSubtotal = items.reduce(
    (sum, item) => sum + item.line_total_amount,
    0,
  );

  if (computedSubtotal !== order.subtotal_amount) {
    throw new MarketplaceOrderPaymentError(
      "Order subtotal does not match line items",
      "ORDER_AMOUNT_MISMATCH",
      {
        subtotalAmount: order.subtotal_amount,
        computedSubtotal,
      },
    );
  }

  const expectedTotal = order.subtotal_amount + (order.delivery_fee_amount ?? 0);
  if (expectedTotal !== order.total_amount) {
    throw new MarketplaceOrderPaymentError(
      "Order total does not match subtotal plus delivery fee",
      "ORDER_AMOUNT_MISMATCH",
      {
        subtotalAmount: order.subtotal_amount,
        deliveryFeeAmount: order.delivery_fee_amount,
        totalAmount: order.total_amount,
        expectedTotal,
      },
    );
  }
}

async function loadOwnedOrder(
  orderId: string,
  customerProfileId: string,
): Promise<OrderPaymentRow | null> {
  const result = await postgresService.query(
    `SELECT id::text, customer_profile_id::text, buyer_user_id::text,
            status, currency, subtotal_amount, total_amount, payment_status,
            stripe_checkout_session_id, payment_expires_at::text,
            delivery_method, delivery_fee_amount
     FROM marketplace.orders
     WHERE id = $1::uuid AND customer_profile_id = $2::uuid
     LIMIT 1`,
    [orderId, customerProfileId],
  );
  if (!result.rows.length) return null;
  const row = result.rows[0] as Record<string, unknown>;
  return {
    id: String(row.id),
    customer_profile_id: String(row.customer_profile_id),
    buyer_user_id: String(row.buyer_user_id),
    status: String(row.status),
    currency: String(row.currency ?? "EUR"),
    subtotal_amount: Number(row.subtotal_amount),
    total_amount: Number(row.total_amount),
    payment_status: String(row.payment_status),
    stripe_checkout_session_id: row.stripe_checkout_session_id == null
      ? null
      : String(row.stripe_checkout_session_id),
    payment_expires_at: row.payment_expires_at == null
      ? null
      : String(row.payment_expires_at),
    delivery_method: row.delivery_method == null ? null : String(row.delivery_method),
    delivery_fee_amount: Number(row.delivery_fee_amount ?? 0),
  };
}

async function loadOrderItems(orderId: string): Promise<OrderItemPaymentRow[]> {
  const result = await postgresService.query(
    `SELECT quantity, unit_price_amount, line_total_amount, metadata
     FROM marketplace.order_items
     WHERE order_id = $1::uuid
     ORDER BY created_at ASC`,
    [orderId],
  );
  return result.rows.map((row) => ({
    quantity: Number((row as Record<string, unknown>).quantity),
    unit_price_amount: Number((row as Record<string, unknown>).unit_price_amount),
    line_total_amount: Number((row as Record<string, unknown>).line_total_amount),
    metadata: ((row as Record<string, unknown>).metadata ?? {}) as Record<
      string,
      unknown
    >,
  }));
}

async function persistPaymentSession(
  orderId: string,
  session: {
    sessionId: string;
    checkoutUrl: string;
    expiresAt: string | null;
    paymentIntentId: string | null;
  },
): Promise<void> {
  await postgresService.query(
    `UPDATE marketplace.orders
     SET payment_provider = 'stripe',
         payment_reference = $2,
         stripe_checkout_session_id = $2,
         stripe_payment_intent_id = $3,
         payment_requested_at = now(),
         payment_expires_at = $4::timestamptz,
         payment_metadata = jsonb_build_object(
           'checkout_url_host', split_part($5, '/', 3)
         ),
         updated_at = now()
     WHERE id = $1::uuid`,
    [
      orderId,
      session.sessionId,
      session.paymentIntentId,
      session.expiresAt,
      session.checkoutUrl,
    ],
  );
}

export class MarketplaceOrderPaymentService {
  constructor(
    private readonly stripeProvider: MarketplaceStripeCheckoutProvider | null,
  ) {}

  async requestPayment(
    userId: string,
    orderId: string,
    body?: Record<string, unknown>,
  ): Promise<MarketplacePaymentRequestResponse> {
    if (!this.stripeProvider) {
      throw new MarketplaceOrderPaymentError(
        "Stripe is not configured",
        "STRIPE_NOT_CONFIGURED",
      );
    }

    const profileId = await getProfileIdForUser(userId);
    const pricingService = marketplaceDeliveryPricingService();
    let order = await loadOwnedOrder(orderId.trim(), profileId);
    if (!order) {
      throw new MarketplaceOrderPaymentError("Order not found", "ORDER_NOT_FOUND");
    }

    assertOrderPayable(order);

    const requestedMethod = body?.deliveryMethod ?? body?.delivery_method;
    if (order.delivery_method == null) {
      if (String(requestedMethod ?? "pickup") === "pickup") {
        await pricingService.applyPickupIfNeeded(order.id);
        order = await loadOwnedOrder(order.id, profileId);
        if (!order) {
          throw new MarketplaceOrderPaymentError("Order not found", "ORDER_NOT_FOUND");
        }
      }
    }

    try {
      await pricingService.assertOrderReadyForPayment(order);
    } catch (err) {
      if (err instanceof MarketplaceDeliveryPricingError) {
        throw new MarketplaceOrderPaymentError(
          err.message,
          err.code,
          err.details,
        );
      }
      throw err;
    }

    const items = await loadOrderItems(order.id);
    validateOrderItemTotals(order, items);

    if (order.stripe_checkout_session_id) {
      const existing = await this.stripeProvider.retrieveOpenSession(
        order.stripe_checkout_session_id,
      );
      if (existing) {
        return { checkoutUrl: existing.checkoutUrl, orderId: order.id };
      }
    }

    const { successUrl, cancelUrl } = resolveMarketplacePaymentUrls(order.id);
    const idempotencyKey = marketplaceOrderPaymentIdempotencyKey(order.id);

    const stripeLineItems = items.map((item) => ({
      quantity: item.quantity,
      unitPriceAmount: item.unit_price_amount,
      displayName: metadataDisplayName(item.metadata),
    }));

    if (order.delivery_fee_amount > 0) {
      const methodLabel = order.delivery_method
        ? deliveryMethodLabel(
          order.delivery_method as "pickup" | "local_delivery" | "carrier_delivery",
        )
        : "Delivery";
      stripeLineItems.push({
        quantity: 1,
        unitPriceAmount: order.delivery_fee_amount,
        displayName: methodLabel,
      });
    }

    let session;
    try {
      session = await this.stripeProvider.createCheckoutSession({
        orderId: order.id,
        buyerUserId: order.buyer_user_id,
        customerProfileId: order.customer_profile_id,
        currency: order.currency,
        lineItems: stripeLineItems,
        successUrl,
        cancelUrl,
        idempotencyKey,
      });
    } catch (err) {
      const message = err instanceof Error ? err.message : String(err);
      throw new MarketplaceOrderPaymentError(
        message,
        "PAYMENT_PROVIDER_ERROR",
      );
    }

    await persistPaymentSession(order.id, session);

    return { checkoutUrl: session.checkoutUrl, orderId: order.id };
  }
}

let testStripeClientOverride: MarketplaceStripeCheckoutClient | null = null;

export function _setMarketplaceStripeCheckoutClientForTests(
  client: MarketplaceStripeCheckoutClient | null,
): void {
  testStripeClientOverride = client;
}

export function createMarketplaceOrderPaymentService(
  client?: MarketplaceStripeCheckoutClient | null,
): MarketplaceOrderPaymentService {
  const resolvedClient = client !== undefined
    ? client
    : testStripeClientOverride;

  if (resolvedClient) {
    return new MarketplaceOrderPaymentService(
      new MarketplaceStripeCheckoutProvider(resolvedClient),
    );
  }

  if (!isStripeSecretKeyConfigured()) {
    return new MarketplaceOrderPaymentService(null);
  }

  return new MarketplaceOrderPaymentService(
    new MarketplaceStripeCheckoutProvider(defaultMarketplaceStripeCheckoutClient()),
  );
}

let cachedService: MarketplaceOrderPaymentService | null = null;

export function getMarketplaceOrderPaymentService(): MarketplaceOrderPaymentService {
  if (!cachedService) {
    cachedService = createMarketplaceOrderPaymentService();
  }
  return cachedService;
}

export function _resetMarketplaceOrderPaymentServiceForTests(): void {
  cachedService = null;
  testStripeClientOverride = null;
}
