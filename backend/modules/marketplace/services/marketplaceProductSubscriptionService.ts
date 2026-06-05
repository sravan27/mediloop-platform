/**
 * PR-19 — Marketplace product subscriptions / auto-replenishment.
 */

import { postgresService } from "../../../shared/services/postgresService.ts";
import {
  assertProfileAllowsMarketplaceAuth,
  ensureMarketplaceCustomerRecords,
  getCustomerProfile,
} from "./marketplaceCustomerProfileService.ts";
import {
  MarketplaceCartService,
  MAX_CART_LINE_QUANTITY,
  validateMarketplaceLineQuantity,
} from "./marketplaceCartService.ts";
import {
  resolvePublicListingById,
  type PublicListingSnapshot,
} from "./marketplacePublicListingResolver.ts";
import { marketplacePaymentMethodRepository } from "../repositories/marketplacePaymentMethodRepository.ts";
import {
  MARKETPLACE_AUTO_BILLING_CONSENT_V1,
  resolveBillingConsentVersion,
} from "../config/marketplaceSubscriptionBillingConsent.ts";
import type {
  ProductSubscriptionBillingConsentPreview,
  ProductSubscriptionFrequency,
  ProductSubscriptionItemResponse,
  ProductSubscriptionPaymentMethodSummary,
  ProductSubscriptionPaymentMode,
  ProductSubscriptionResponse,
  ProductSubscriptionRunResponse,
  ProductSubscriptionRunResultResponse,
  ProductSubscriptionRunWarning,
  ProductSubscriptionStatus,
} from "../types/productSubscription.ts";

const UUID_RE =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

const FREQUENCIES = new Set<ProductSubscriptionFrequency>([
  "weekly",
  "monthly",
  "quarterly",
]);

export class MarketplaceProductSubscriptionError extends Error {
  constructor(
    message: string,
    readonly code: string,
    readonly details?: Record<string, unknown>,
  ) {
    super(message);
    this.name = "MarketplaceProductSubscriptionError";
  }
}

type SubscriptionRow = {
  id: string;
  customer_profile_id: string;
  buyer_user_id: string;
  status: ProductSubscriptionStatus;
  frequency: ProductSubscriptionFrequency;
  interval_count: number;
  next_run_at: string;
  delivery_method: string | null;
  payment_mode: ProductSubscriptionPaymentMode;
  default_payment_method_id: string | null;
  off_session_billing_enabled: boolean;
  off_session_billing_consented_at: string | null;
  off_session_billing_consent_version: string | null;
  off_session_billing_consent_text: string | null;
  off_session_billing_disabled_at: string | null;
  created_at: string;
  updated_at: string;
  paused_at: string | null;
  cancelled_at: string | null;
};

type SubscriptionItemRow = {
  id: string;
  subscription_id: string;
  listing_id: string;
  quantity: number;
  last_unit_price_amount: number | null;
  currency: string;
  metadata: Record<string, unknown>;
};

function parseUuid(id: string, field: string): string {
  const trimmed = id.trim();
  if (!UUID_RE.test(trimmed)) {
    throw new MarketplaceProductSubscriptionError(
      `${field} must be a UUID.`,
      "invalid_id",
    );
  }
  return trimmed;
}

function parseFrequency(raw: unknown): ProductSubscriptionFrequency {
  const value = String(raw ?? "").trim().toLowerCase();
  if (!FREQUENCIES.has(value as ProductSubscriptionFrequency)) {
    throw new MarketplaceProductSubscriptionError(
      "frequency must be weekly, monthly, or quarterly.",
      "INVALID_FREQUENCY",
    );
  }
  return value as ProductSubscriptionFrequency;
}

function parseIntervalCount(raw: unknown): number {
  const n = Math.floor(Number(raw ?? 1));
  if (!Number.isFinite(n) || n < 1 || n > 12) {
    throw new MarketplaceProductSubscriptionError(
      "intervalCount must be between 1 and 12.",
      "INVALID_INTERVAL_COUNT",
    );
  }
  return n;
}

function parseQuantity(raw: unknown): number {
  const n = Math.floor(Number(raw ?? 0));
  if (!Number.isFinite(n) || n < 1 || n > MAX_CART_LINE_QUANTITY) {
    throw new MarketplaceProductSubscriptionError(
      "Quantity must be between 1 and 99.",
      "INVALID_QUANTITY",
    );
  }
  return n;
}

export function computeNextRunAt(
  from: Date,
  frequency: ProductSubscriptionFrequency,
  intervalCount: number,
): Date {
  const next = new Date(from.getTime());
  switch (frequency) {
    case "weekly":
      next.setUTCDate(next.getUTCDate() + 7 * intervalCount);
      break;
    case "monthly":
      next.setUTCMonth(next.getUTCMonth() + intervalCount);
      break;
    case "quarterly":
      next.setUTCMonth(next.getUTCMonth() + 3 * intervalCount);
      break;
  }
  return next;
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

function listingSnapshotMetadata(
  snapshot: PublicListingSnapshot,
): Record<string, unknown> {
  return {
    publicTitle: snapshot.metadata.publicTitle,
    imageUrl: snapshot.metadata.imageUrl,
    categoryLabel: snapshot.metadata.categoryLabel,
    sellerType: snapshot.metadata.sellerType,
    ...(snapshot.publicAvailability
      ? { publicAvailability: snapshot.publicAvailability }
      : {}),
  };
}

function itemResponseFromRow(row: SubscriptionItemRow): ProductSubscriptionItemResponse {
  const meta = row.metadata ?? {};
  return {
    id: row.id,
    listingId: row.listing_id,
    quantity: row.quantity,
    lastUnitPriceAmount: row.last_unit_price_amount,
    currency: row.currency,
    displayName:
      typeof meta.publicTitle === "string" && meta.publicTitle.trim()
        ? meta.publicTitle
        : "Marketplace item",
    imageUrl: typeof meta.imageUrl === "string" ? meta.imageUrl : null,
    categoryLabel: typeof meta.categoryLabel === "string" ? meta.categoryLabel : null,
  };
}

function paymentMethodSummaryFromRow(
  row: {
    id: string;
    brand: string | null;
    last4: string | null;
    exp_month: number | null;
    exp_year: number | null;
  } | null,
): ProductSubscriptionPaymentMethodSummary {
  if (!row) return null;
  return {
    id: row.id,
    brand: row.brand,
    last4: row.last4,
    expMonth: row.exp_month,
    expYear: row.exp_year,
  };
}

async function loadDefaultPaymentMethodSummary(
  paymentMethodId: string | null,
  customerProfileId: string,
): Promise<ProductSubscriptionPaymentMethodSummary> {
  if (!paymentMethodId) return null;
  const row = await marketplacePaymentMethodRepository.findActiveByIdForProfile(
    paymentMethodId,
    customerProfileId,
  );
  if (!row) return null;
  return paymentMethodSummaryFromRow({
    id: row.id,
    brand: row.brand,
    last4: row.last4,
    exp_month: row.exp_month,
    exp_year: row.exp_year,
  });
}

function subscriptionResponseFromRow(
  row: SubscriptionRow,
  items: SubscriptionItemRow[],
  defaultPaymentMethod: ProductSubscriptionPaymentMethodSummary = null,
): ProductSubscriptionResponse {
  return {
    id: row.id,
    status: row.status,
    frequency: row.frequency,
    intervalCount: row.interval_count,
    nextRunAt: row.next_run_at,
    deliveryMethod: row.delivery_method,
    paymentMode: row.payment_mode,
    offSessionBillingEnabled: row.off_session_billing_enabled,
    defaultPaymentMethod,
    offSessionBillingConsentedAt: row.off_session_billing_consented_at,
    offSessionBillingConsentVersion: row.off_session_billing_consent_version,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
    pausedAt: row.paused_at,
    cancelledAt: row.cancelled_at,
    items: items.map(itemResponseFromRow),
  };
}

async function subscriptionResponseForRow(
  row: SubscriptionRow,
  items: SubscriptionItemRow[],
): Promise<ProductSubscriptionResponse> {
  const defaultPaymentMethod = await loadDefaultPaymentMethodSummary(
    row.default_payment_method_id,
    row.customer_profile_id,
  );
  return subscriptionResponseFromRow(row, items, defaultPaymentMethod);
}

async function loadSubscriptionRow(
  subscriptionId: string,
): Promise<SubscriptionRow | null> {
  const r = await postgresService.query(
    `SELECT id::text, customer_profile_id::text, buyer_user_id::text, status,
            frequency, interval_count, next_run_at::text, delivery_method,
            payment_mode,
            default_payment_method_id::text,
            off_session_billing_enabled,
            off_session_billing_consented_at::text,
            off_session_billing_consent_version,
            off_session_billing_consent_text,
            off_session_billing_disabled_at::text,
            created_at::text, updated_at::text,
            paused_at::text, cancelled_at::text
     FROM marketplace.product_subscriptions
     WHERE id = $1::uuid
     LIMIT 1`,
    [subscriptionId],
  );
  if (!r.rows.length) return null;
  return r.rows[0] as SubscriptionRow;
}

async function loadSubscriptionItems(
  subscriptionId: string,
): Promise<SubscriptionItemRow[]> {
  const r = await postgresService.query(
    `SELECT id::text, subscription_id::text, listing_id::text, quantity,
            last_unit_price_amount, currency, metadata
     FROM marketplace.product_subscription_items
     WHERE subscription_id = $1::uuid
     ORDER BY created_at ASC`,
    [subscriptionId],
  );
  return r.rows.map((row) => ({
    id: String((row as Record<string, unknown>).id),
    subscription_id: String((row as Record<string, unknown>).subscription_id),
    listing_id: String((row as Record<string, unknown>).listing_id),
    quantity: Number((row as Record<string, unknown>).quantity),
    last_unit_price_amount: (row as Record<string, unknown>).last_unit_price_amount == null
      ? null
      : Number((row as Record<string, unknown>).last_unit_price_amount),
    currency: String((row as Record<string, unknown>).currency ?? "EUR"),
    metadata: ((row as Record<string, unknown>).metadata ?? {}) as Record<string, unknown>,
  }));
}

async function assertSubscriptionOwnedByUser(
  userId: string,
  subscriptionId: string,
): Promise<{ row: SubscriptionRow; items: SubscriptionItemRow[] }> {
  const row = await loadSubscriptionRow(subscriptionId);
  if (!row) {
    throw new MarketplaceProductSubscriptionError(
      "Subscription not found.",
      "SUBSCRIPTION_NOT_FOUND",
    );
  }
  if (row.buyer_user_id !== userId) {
    throw new MarketplaceProductSubscriptionError(
      "Subscription not found.",
      "SUBSCRIPTION_NOT_FOUND",
    );
  }
  const items = await loadSubscriptionItems(subscriptionId);
  return { row, items };
}

async function assertListingSubscriptionEligible(
  listingId: string,
): Promise<PublicListingSnapshot> {
  const snapshot = await resolvePublicListingById(listingId);
  if (!snapshot) {
    throw new MarketplaceProductSubscriptionError(
      "Listing is not available for marketplace subscriptions.",
      "ITEM_NOT_SUBSCRIPTION_ELIGIBLE",
      { listingId },
    );
  }
  return snapshot;
}

function resolveRunQuantity(
  snapshot: PublicListingSnapshot,
  requested: number,
): { quantity: number; warnings: ProductSubscriptionRunWarning[] } {
  const warnings: ProductSubscriptionRunWarning[] = [];
  let quantity = requested;

  if (
    snapshot.sellerType === "supplier" &&
    snapshot.maxPurchasableQuantity != null
  ) {
    if (snapshot.maxPurchasableQuantity <= 0) {
      return {
        quantity: 0,
        warnings: [{
          listingId: snapshot.listingId,
          code: "LISTING_UNAVAILABLE",
          message: "Listing is no longer available.",
        }],
      };
    }
    if (quantity > snapshot.maxPurchasableQuantity) {
      warnings.push({
        listingId: snapshot.listingId,
        code: "QUANTITY_CAPPED",
        message: "Quantity was reduced to match available stock.",
        requestedQuantity: quantity,
        appliedQuantity: snapshot.maxPurchasableQuantity,
      });
      quantity = snapshot.maxPurchasableQuantity;
    }
  }

  quantity = Math.min(Math.max(1, Math.floor(quantity)), MAX_CART_LINE_QUANTITY);
  return { quantity, warnings };
}

function priceChangeWarning(
  listingId: string,
  previous: number | null,
  current: number | null,
): ProductSubscriptionRunWarning | null {
  if (previous == null || current == null || previous === current) return null;
  return {
    listingId,
    code: "PRICE_CHANGED",
    message: "Price has changed since the subscription was created.",
    previousUnitPriceAmount: previous,
    currentUnitPriceAmount: current,
  };
}

export class MarketplaceProductSubscriptionService {
  constructor(
    private readonly cartService = new MarketplaceCartService(),
  ) {}

  async listSubscriptions(userId: string): Promise<{ subscriptions: ProductSubscriptionResponse[] }> {
    const profileId = await getProfileIdForUser(userId);
    const r = await postgresService.query(
      `SELECT id::text
       FROM marketplace.product_subscriptions
       WHERE customer_profile_id = $1::uuid
       ORDER BY created_at DESC`,
      [profileId],
    );

    const subscriptions: ProductSubscriptionResponse[] = [];
    for (const row of r.rows) {
      const id = String((row as Record<string, unknown>).id);
      const subRow = await loadSubscriptionRow(id);
      if (!subRow) continue;
      const items = await loadSubscriptionItems(id);
      subscriptions.push(await subscriptionResponseForRow(subRow, items));
    }
    return { subscriptions };
  }

  async getSubscription(
    userId: string,
    subscriptionId: string,
  ): Promise<ProductSubscriptionResponse> {
    const id = parseUuid(subscriptionId, "subscriptionId");
    const { row, items } = await assertSubscriptionOwnedByUser(userId, id);
    return subscriptionResponseForRow(row, items);
  }

  async createSubscription(
    userId: string,
    body: Record<string, unknown>,
  ): Promise<ProductSubscriptionResponse> {
    const profileId = await getProfileIdForUser(userId);
    const frequency = parseFrequency(body.frequency);
    const intervalCount = parseIntervalCount(body.intervalCount ?? body.interval_count);
    const deliveryMethod = body.deliveryMethod == null && body.delivery_method == null
      ? null
      : String(body.deliveryMethod ?? body.delivery_method ?? "").trim() || null;

    const rawItems = body.items;
    if (!Array.isArray(rawItems) || rawItems.length === 0) {
      throw new MarketplaceProductSubscriptionError(
        "At least one subscription item is required.",
        "ITEMS_REQUIRED",
      );
    }
    if (rawItems.length > 20) {
      throw new MarketplaceProductSubscriptionError(
        "A subscription may include at most 20 items.",
        "TOO_MANY_ITEMS",
      );
    }

    const prepared: Array<{
      listingId: string;
      quantity: number;
      snapshot: PublicListingSnapshot;
    }> = [];

    for (const raw of rawItems) {
      const item = raw as Record<string, unknown>;
      const listingId = parseUuid(String(item.listingId ?? item.listing_id ?? ""), "listingId");
      const quantity = parseQuantity(item.quantity);
      const snapshot = await assertListingSubscriptionEligible(listingId);
      validateMarketplaceLineQuantity(snapshot, quantity);
      prepared.push({ listingId, quantity, snapshot });
    }

    const nextRunAt = computeNextRunAt(new Date(), frequency, intervalCount);

    const inserted = await postgresService.query(
      `INSERT INTO marketplace.product_subscriptions (
         customer_profile_id, buyer_user_id, status, frequency, interval_count,
         next_run_at, delivery_method, payment_mode
       ) VALUES ($1::uuid, $2::uuid, 'active', $3, $4, $5, $6, 'manual_checkout')
       RETURNING id::text`,
      [profileId, userId, frequency, intervalCount, nextRunAt.toISOString(), deliveryMethod],
    );
    const subscriptionId = String((inserted.rows[0] as Record<string, unknown>).id);

    for (const line of prepared) {
      await postgresService.query(
        `INSERT INTO marketplace.product_subscription_items (
           subscription_id, listing_id, quantity, last_unit_price_amount,
           currency, metadata
         ) VALUES ($1::uuid, $2::uuid, $3, $4, $5, $6::jsonb)`,
        [
          subscriptionId,
          line.listingId,
          line.quantity,
          line.snapshot.unitPriceAmount,
          line.snapshot.currency,
          JSON.stringify(listingSnapshotMetadata(line.snapshot)),
        ],
      );
    }

    const row = await loadSubscriptionRow(subscriptionId);
    const items = await loadSubscriptionItems(subscriptionId);
    if (!row) {
      throw new MarketplaceProductSubscriptionError(
        "Subscription could not be loaded after creation.",
        "INTERNAL_ERROR",
      );
    }
    return subscriptionResponseForRow(row, items);
  }

  async updateSubscription(
    userId: string,
    subscriptionId: string,
    body: Record<string, unknown>,
  ): Promise<ProductSubscriptionResponse> {
    const id = parseUuid(subscriptionId, "subscriptionId");
    const { row } = await assertSubscriptionOwnedByUser(userId, id);
    if (row.status === "cancelled") {
      throw new MarketplaceProductSubscriptionError(
        "Cancelled subscriptions cannot be updated.",
        "SUBSCRIPTION_CANCELLED",
      );
    }

    const frequency = body.frequency != null ? parseFrequency(body.frequency) : row.frequency;
    const intervalCount = body.intervalCount != null || body.interval_count != null
      ? parseIntervalCount(body.intervalCount ?? body.interval_count)
      : row.interval_count;
    const deliveryMethod = body.deliveryMethod !== undefined || body.delivery_method !== undefined
      ? (body.deliveryMethod == null && body.delivery_method == null
        ? null
        : String(body.deliveryMethod ?? body.delivery_method ?? "").trim() || null)
      : row.delivery_method;

    await postgresService.query(
      `UPDATE marketplace.product_subscriptions
       SET frequency = $2,
           interval_count = $3,
           delivery_method = $4,
           updated_at = now()
       WHERE id = $1::uuid`,
      [id, frequency, intervalCount, deliveryMethod],
    );

    return this.getSubscription(userId, id);
  }

  async pauseSubscription(
    userId: string,
    subscriptionId: string,
  ): Promise<ProductSubscriptionResponse> {
    const id = parseUuid(subscriptionId, "subscriptionId");
    const { row } = await assertSubscriptionOwnedByUser(userId, id);
    if (row.status === "cancelled") {
      throw new MarketplaceProductSubscriptionError(
        "Cancelled subscriptions cannot be paused.",
        "SUBSCRIPTION_CANCELLED",
      );
    }
    if (row.status === "paused") {
      return subscriptionResponseForRow(row, await loadSubscriptionItems(id));
    }

    await postgresService.query(
      `UPDATE marketplace.product_subscriptions
       SET status = 'paused', paused_at = now(), updated_at = now()
       WHERE id = $1::uuid`,
      [id],
    );
    return this.getSubscription(userId, id);
  }

  async resumeSubscription(
    userId: string,
    subscriptionId: string,
  ): Promise<ProductSubscriptionResponse> {
    const id = parseUuid(subscriptionId, "subscriptionId");
    const { row } = await assertSubscriptionOwnedByUser(userId, id);
    if (row.status === "cancelled") {
      throw new MarketplaceProductSubscriptionError(
        "Cancelled subscriptions cannot be resumed.",
        "SUBSCRIPTION_CANCELLED",
      );
    }

    const nextRunAt = new Date(row.next_run_at) <= new Date()
      ? computeNextRunAt(new Date(), row.frequency, row.interval_count)
      : new Date(row.next_run_at);

    await postgresService.query(
      `UPDATE marketplace.product_subscriptions
       SET status = 'active',
           paused_at = NULL,
           next_run_at = $2,
           updated_at = now()
       WHERE id = $1::uuid`,
      [id, nextRunAt.toISOString()],
    );
    return this.getSubscription(userId, id);
  }

  async cancelSubscription(
    userId: string,
    subscriptionId: string,
  ): Promise<ProductSubscriptionResponse> {
    const id = parseUuid(subscriptionId, "subscriptionId");
    await assertSubscriptionOwnedByUser(userId, id);

    await postgresService.query(
      `UPDATE marketplace.product_subscriptions
       SET status = 'cancelled',
           cancelled_at = now(),
           updated_at = now()
       WHERE id = $1::uuid`,
      [id],
    );
    return this.getSubscription(userId, id);
  }

  async runSubscriptionNow(
    userId: string,
    subscriptionId: string,
  ): Promise<ProductSubscriptionRunResultResponse> {
    const id = parseUuid(subscriptionId, "subscriptionId");
    const { row, items } = await assertSubscriptionOwnedByUser(userId, id);
    if (row.status === "cancelled") {
      throw new MarketplaceProductSubscriptionError(
        "Cancelled subscriptions cannot be run.",
        "SUBSCRIPTION_CANCELLED",
      );
    }
    if (row.status === "paused") {
      throw new MarketplaceProductSubscriptionError(
        "Paused subscriptions must be resumed before running.",
        "SUBSCRIPTION_PAUSED",
      );
    }
    return this.executeSubscriptionRun(userId, row, items, {
      advanceSchedule: true,
      scheduledFor: new Date(),
      markFailedWhenEmpty: false,
    });
  }

  async processDueSubscriptions(limit = 25): Promise<{ processed: number; errors: number }> {
    const due = await postgresService.query(
      `SELECT id::text
       FROM marketplace.product_subscriptions
       WHERE status = 'active' AND next_run_at <= now()
       ORDER BY next_run_at ASC
       LIMIT $1`,
      [limit],
    );

    let processed = 0;
    let errors = 0;

    for (const row of due.rows) {
      const subscriptionId = String((row as Record<string, unknown>).id);
      try {
        const subRow = await loadSubscriptionRow(subscriptionId);
        if (!subRow || subRow.status !== "active") continue;
        const items = await loadSubscriptionItems(subscriptionId);
        await this.executeSubscriptionRun(subRow.buyer_user_id, subRow, items, {
          advanceSchedule: true,
          scheduledFor: new Date(subRow.next_run_at),
          markFailedWhenEmpty: true,
        });
        processed += 1;
      } catch (err) {
        errors += 1;
        console.error("[marketplace/subscriptions] due run failed", subscriptionId, err);
      }
    }

    return { processed, errors };
  }

  private async executeSubscriptionRun(
    userId: string,
    row: SubscriptionRow,
    items: SubscriptionItemRow[],
    options: { advanceSchedule: boolean; scheduledFor: Date; markFailedWhenEmpty?: boolean },
  ): Promise<ProductSubscriptionRunResultResponse> {
    const warnings: ProductSubscriptionRunWarning[] = [];
    let linesAdded = 0;

    for (const item of items) {
      const snapshot = await resolvePublicListingById(item.listing_id);
      if (!snapshot) {
        warnings.push({
          listingId: item.listing_id,
          code: "LISTING_UNAVAILABLE",
          message: "Listing is no longer available.",
        });
        continue;
      }

      const { quantity, warnings: qtyWarnings } = resolveRunQuantity(
        snapshot,
        item.quantity,
      );
      warnings.push(...qtyWarnings);
      if (quantity <= 0) continue;

      const priceWarning = priceChangeWarning(
        item.listing_id,
        item.last_unit_price_amount,
        snapshot.unitPriceAmount,
      );
      if (priceWarning) warnings.push(priceWarning);

      await this.cartService.addItem(userId, item.listing_id, quantity);
      linesAdded += 1;

      await postgresService.query(
        `UPDATE marketplace.product_subscription_items
         SET last_unit_price_amount = $2,
             currency = $3,
             metadata = $4::jsonb,
             updated_at = now()
         WHERE id = $1::uuid`,
        [
          item.id,
          snapshot.unitPriceAmount,
          snapshot.currency,
          JSON.stringify(listingSnapshotMetadata(snapshot)),
        ],
      );
    }

    const cart = await this.cartService.getOrCreateCart(userId);
    const runStatus = linesAdded > 0 ? "cart_created" : "skipped";
    const nowIso = new Date().toISOString();

    const runInsert = await postgresService.query(
      `INSERT INTO marketplace.product_subscription_runs (
         subscription_id, status, scheduled_for, cart_id, warnings,
         completed_at, failed_at
       ) VALUES ($1::uuid, $2, $3, $4::uuid, $5::jsonb, $6, $7)
       RETURNING id::text, created_at::text`,
      [
        row.id,
        runStatus,
        options.scheduledFor.toISOString(),
        cart.cart.id,
        JSON.stringify(warnings),
        linesAdded > 0 ? nowIso : null,
        linesAdded > 0 ? null : nowIso,
      ],
    );

    if (options.advanceSchedule) {
      const nextRunAt = computeNextRunAt(
        new Date(),
        row.frequency,
        row.interval_count,
      );
      const subscriptionStatus: ProductSubscriptionStatus = linesAdded > 0
        ? "active"
        : options.markFailedWhenEmpty && row.status === "active"
        ? "failed"
        : row.status;

      await postgresService.query(
        `UPDATE marketplace.product_subscriptions
         SET next_run_at = $2,
             status = $3,
             updated_at = now()
         WHERE id = $1::uuid`,
        [row.id, nextRunAt.toISOString(), subscriptionStatus],
      );
    }

    const updatedRow = await loadSubscriptionRow(row.id);
    const updatedItems = await loadSubscriptionItems(row.id);
    if (!updatedRow) {
      throw new MarketplaceProductSubscriptionError(
        "Subscription missing after run.",
        "INTERNAL_ERROR",
      );
    }

    const runRow = runInsert.rows[0] as Record<string, unknown>;
    const run: ProductSubscriptionRunResponse = {
      id: String(runRow.id),
      subscriptionId: row.id,
      status: runStatus,
      scheduledFor: options.scheduledFor.toISOString(),
      cartId: cart.cart.id,
      orderId: null,
      warnings,
      createdAt: String(runRow.created_at),
      completedAt: linesAdded > 0 ? nowIso : null,
      failedAt: linesAdded > 0 ? null : nowIso,
    };

    return {
      subscription: await subscriptionResponseForRow(updatedRow, updatedItems),
      run,
      cart: {
        id: cart.cart.id,
        itemCount: cart.cart.itemCount,
      },
    };
  }

  getBillingConsentPreview(): ProductSubscriptionBillingConsentPreview {
    const consent = resolveBillingConsentVersion(MARKETPLACE_AUTO_BILLING_CONSENT_V1);
    if (!consent) {
      throw new MarketplaceProductSubscriptionError(
        "Billing consent is not configured.",
        "INTERNAL_ERROR",
      );
    }
    return { version: consent.version, text: consent.text };
  }

  async enableAutoBilling(
    userId: string,
    subscriptionId: string,
    body: Record<string, unknown>,
  ): Promise<ProductSubscriptionResponse> {
    const id = parseUuid(subscriptionId, "subscriptionId");
    const profileId = await getProfileIdForUser(userId);
    const { row } = await assertSubscriptionOwnedByUser(userId, id);

    if (row.status === "cancelled") {
      throw new MarketplaceProductSubscriptionError(
        "Cancelled subscriptions cannot enable automatic billing.",
        "SUBSCRIPTION_CANCELLED",
      );
    }
    if (row.status !== "active" && row.status !== "paused") {
      throw new MarketplaceProductSubscriptionError(
        "Only active or paused subscriptions can enable automatic billing.",
        "SUBSCRIPTION_NOT_ELIGIBLE",
      );
    }

    const consentAccepted = body.consentAccepted === true ||
      String(body.consentAccepted ?? "").toLowerCase() === "true";
    if (!consentAccepted) {
      throw new MarketplaceProductSubscriptionError(
        "Consent must be accepted to enable automatic billing.",
        "BILLING_CONSENT_REQUIRED",
      );
    }

    const consentVersion = String(body.consentVersion ?? "").trim();
    const consent = resolveBillingConsentVersion(consentVersion);
    if (!consent) {
      throw new MarketplaceProductSubscriptionError(
        "Unknown billing consent version.",
        "UNKNOWN_CONSENT_VERSION",
      );
    }

    const paymentMethodId = parseUuid(
      String(body.paymentMethodId ?? body.payment_method_id ?? ""),
      "paymentMethodId",
    );
    const paymentMethod = await marketplacePaymentMethodRepository.findActiveByIdForProfile(
      paymentMethodId,
      profileId,
    );
    if (!paymentMethod) {
      throw new MarketplaceProductSubscriptionError(
        "Payment method not found or not active.",
        "PAYMENT_METHOD_NOT_FOUND",
      );
    }

    await postgresService.query(
      `UPDATE marketplace.product_subscriptions
       SET default_payment_method_id = $2::uuid,
           off_session_billing_enabled = true,
           off_session_billing_consented_at = now(),
           off_session_billing_consent_version = $3,
           off_session_billing_consent_text = $4,
           off_session_billing_disabled_at = NULL,
           payment_mode = 'automatic_billing_authorized',
           updated_at = now()
       WHERE id = $1::uuid`,
      [id, paymentMethod.id, consent.version, consent.text],
    );

    return this.getSubscription(userId, id);
  }

  async disableAutoBilling(
    userId: string,
    subscriptionId: string,
  ): Promise<ProductSubscriptionResponse> {
    const id = parseUuid(subscriptionId, "subscriptionId");
    await assertSubscriptionOwnedByUser(userId, id);

    await postgresService.query(
      `UPDATE marketplace.product_subscriptions
       SET off_session_billing_enabled = false,
           off_session_billing_disabled_at = now(),
           payment_mode = 'manual_checkout',
           updated_at = now()
       WHERE id = $1::uuid`,
      [id],
    );

    return this.getSubscription(userId, id);
  }
}

let singleton: MarketplaceProductSubscriptionService | null = null;

export function marketplaceProductSubscriptionService(): MarketplaceProductSubscriptionService {
  if (!singleton) singleton = new MarketplaceProductSubscriptionService();
  return singleton;
}

export function _resetMarketplaceProductSubscriptionServiceForTests(): void {
  singleton = null;
}
