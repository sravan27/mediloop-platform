/**
 * PR-8 — Stripe Checkout adapter for marketplace orders.
 *
 * Builds line items from server-side order_items (amounts already in cents).
 * Metadata carries only opaque marketplace identifiers — no PHI.
 */

export interface MarketplaceStripeCheckoutSession {
  id: string;
  url: string | null;
  expires_at?: number | null;
  status?: string | null;
  payment_intent?: string | null;
}

export interface MarketplaceStripeCheckoutClient {
  create(
    params: Record<string, unknown>,
    options?: { idempotencyKey?: string },
  ): Promise<MarketplaceStripeCheckoutSession>;
  retrieve(sessionId: string): Promise<MarketplaceStripeCheckoutSession>;
}

export type MarketplaceCheckoutLineItem = {
  quantity: number;
  unitPriceAmount: number;
  displayName: string;
};

export type CreateMarketplaceCheckoutSessionInput = {
  orderId: string;
  buyerUserId: string;
  customerProfileId: string;
  currency: string;
  lineItems: MarketplaceCheckoutLineItem[];
  successUrl: string;
  cancelUrl: string;
  idempotencyKey: string;
};

export type MarketplaceCheckoutSessionResult = {
  sessionId: string;
  checkoutUrl: string;
  expiresAt: string | null;
  paymentIntentId: string | null;
};

const MAX_LINE_ITEM_NAME_LENGTH = 250;
const MAX_ORDER_TOTAL_CENTS = 1_000_000; // €10,000 defensive ceiling

function sanitizeDisplayName(name: string): string {
  const trimmed = name.trim();
  if (!trimmed) return "Marketplace item";
  return trimmed.slice(0, MAX_LINE_ITEM_NAME_LENGTH);
}

export class MarketplaceStripeCheckoutProvider {
  constructor(private readonly client: MarketplaceStripeCheckoutClient) {}

  async createCheckoutSession(
    input: CreateMarketplaceCheckoutSessionInput,
  ): Promise<MarketplaceCheckoutSessionResult> {
    if (!input.lineItems.length) {
      throw new Error("createCheckoutSession: at least one line item is required");
    }
    if (!input.currency || input.currency.length !== 3) {
      throw new Error(`createCheckoutSession: invalid currency "${input.currency}"`);
    }
    if (!input.idempotencyKey) {
      throw new Error("createCheckoutSession: idempotencyKey is required");
    }

    const currency = input.currency.toLowerCase();
    let orderTotalCents = 0;

    const line_items = input.lineItems.map((item) => {
      if (!Number.isFinite(item.quantity) || item.quantity < 1) {
        throw new Error("createCheckoutSession: invalid line quantity");
      }
      if (!Number.isFinite(item.unitPriceAmount) || item.unitPriceAmount < 0) {
        throw new Error("createCheckoutSession: invalid line unit price");
      }
      orderTotalCents += item.unitPriceAmount * item.quantity;
      return {
        quantity: item.quantity,
        price_data: {
          currency,
          unit_amount: Math.round(item.unitPriceAmount),
          product_data: {
            name: sanitizeDisplayName(item.displayName),
          },
        },
      };
    });

    if (orderTotalCents <= 0) {
      throw new Error("createCheckoutSession: order total must be > 0");
    }
    if (orderTotalCents > MAX_ORDER_TOTAL_CENTS) {
      throw new Error("createCheckoutSession: order total exceeds ceiling");
    }

    const params = {
      mode: "payment",
      line_items,
      success_url: input.successUrl,
      cancel_url: input.cancelUrl,
      metadata: {
        marketplace_order_id: input.orderId,
        buyer_user_id: input.buyerUserId,
        customer_profile_id: input.customerProfileId,
      },
    };

    const session = await this.client.create(params, {
      idempotencyKey: input.idempotencyKey,
    });

    if (!session.id) {
      throw new Error("createCheckoutSession: Stripe returned no session id");
    }
    if (!session.url) {
      throw new Error(
        "createCheckoutSession: Stripe returned a session with no hosted URL",
      );
    }

    return {
      sessionId: session.id,
      checkoutUrl: session.url,
      expiresAt: typeof session.expires_at === "number"
        ? new Date(session.expires_at * 1000).toISOString()
        : null,
      paymentIntentId: typeof session.payment_intent === "string"
        ? session.payment_intent
        : null,
    };
  }

  async retrieveOpenSession(
    sessionId: string,
  ): Promise<MarketplaceCheckoutSessionResult | null> {
    const session = await this.client.retrieve(sessionId);
    if (!session.id) return null;

    const status = session.status ?? "open";
    const isOpen = status === "open";
    const notExpired = typeof session.expires_at !== "number" ||
      session.expires_at * 1000 > Date.now();

    if (!isOpen || !notExpired || !session.url) {
      return null;
    }

    return {
      sessionId: session.id,
      checkoutUrl: session.url,
      expiresAt: typeof session.expires_at === "number"
        ? new Date(session.expires_at * 1000).toISOString()
        : null,
      paymentIntentId: typeof session.payment_intent === "string"
        ? session.payment_intent
        : null,
    };
  }
}

export function resolveMarketplacePaymentUrls(orderId: string): {
  successUrl: string;
  cancelUrl: string;
} {
  const base = (Deno.env.get("PUBLIC_MARKETPLACE_URL") ||
    Deno.env.get("NEXT_PUBLIC_MEDILOOP_MARKETPLACE_URL") ||
    "http://localhost:3004").replace(/\/$/, "");
  return {
    successUrl: `${base}/account/orders/${orderId}/success`,
    cancelUrl: `${base}/account/orders/${orderId}/cancel`,
  };
}

export function marketplaceOrderPaymentIdempotencyKey(orderId: string): string {
  return `marketplace-order:${orderId}:payment-request`;
}
