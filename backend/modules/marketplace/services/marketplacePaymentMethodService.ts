/**
 * PR-22 — Marketplace saved payment methods (Setup Intent flow; no off-session charges).
 */

import { isStripeSecretKeyConfigured } from "../../payments/services/stripeSdkClient.ts";
import { marketplacePaymentMethodRepository } from "../repositories/marketplacePaymentMethodRepository.ts";
import type { MarketplacePaymentMethodDto } from "../types/marketplacePaymentMethod.ts";
import {
  assertProfileAllowsMarketplaceAuth,
  ensureMarketplaceCustomerRecords,
  getCustomerProfile,
} from "./marketplaceCustomerProfileService.ts";
import {
  assertNoSensitiveMarketplacePaymentFields,
  rowToPublicMarketplacePaymentMethod,
} from "./marketplacePaymentMethodBoundary.ts";
import {
  marketplacePaymentMethodStripeClient,
  type MarketplacePaymentMethodStripeClient,
} from "./marketplacePaymentMethodStripeClient.ts";

export class MarketplacePaymentMethodError extends Error {
  constructor(
    readonly status: number,
    readonly code: string,
    message: string,
  ) {
    super(message);
    this.name = "MarketplacePaymentMethodError";
  }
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

export class MarketplacePaymentMethodService {
  constructor(
    private readonly repo = marketplacePaymentMethodRepository,
    private readonly stripe?: MarketplacePaymentMethodStripeClient,
  ) {}

  private stripeClient(): MarketplacePaymentMethodStripeClient {
    return this.stripe ?? marketplacePaymentMethodStripeClient();
  }

  private wrapPublic(methods: MarketplacePaymentMethodDto[]): MarketplacePaymentMethodDto[] {
    const body = { paymentMethods: methods };
    assertNoSensitiveMarketplacePaymentFields(body);
    return methods;
  }

  private assertStripeConfigured(): void {
    if (!isStripeSecretKeyConfigured()) {
      throw new MarketplacePaymentMethodError(
        503,
        "stripe_not_configured",
        "Stripe is not configured.",
      );
    }
  }

  async list(userId: string): Promise<MarketplacePaymentMethodDto[]> {
    const profileId = await getProfileIdForUser(userId);
    const rows = await this.repo.listActiveByProfile(profileId);
    return this.wrapPublic(rows.map(rowToPublicMarketplacePaymentMethod));
  }

  async ensureStripeCustomer(
    userId: string,
    customerProfileId: string,
  ): Promise<string> {
    const existing = await this.repo.findStripeCustomerId(customerProfileId);
    if (existing) return existing;

    const profile = await this.repo.findUserEmail(userId);
    if (!profile) {
      throw new MarketplacePaymentMethodError(
        400,
        "missing_email",
        "A verified email is required before saving payment methods.",
      );
    }

    this.assertStripeConfigured();
    const customer = await this.stripeClient().createCustomer({
      email: profile.email,
      name: profile.fullName || undefined,
      metadata: {
        mediloop_user_id: userId,
        mediloop_customer_profile_id: customerProfileId,
        mediloop_context: "marketplace",
      },
    });

    await this.repo.setStripeCustomerId(customerProfileId, customer.id);
    return customer.id;
  }

  async createSetupIntent(
    userId: string,
  ): Promise<{ clientSecret: string; stripeCustomerId: string }> {
    this.assertStripeConfigured();
    const profileId = await getProfileIdForUser(userId);
    const stripeCustomerId = await this.ensureStripeCustomer(userId, profileId);
    const intent = await this.stripeClient().createSetupIntent(stripeCustomerId);

    if (!intent.clientSecret) {
      throw new MarketplacePaymentMethodError(
        502,
        "stripe_setup_intent_error",
        "Stripe did not return a client secret.",
      );
    }

    return { clientSecret: intent.clientSecret, stripeCustomerId };
  }

  async confirmSetupIntent(
    userId: string,
    setupIntentId: string,
  ): Promise<MarketplacePaymentMethodDto[]> {
    this.assertStripeConfigured();
    const profileId = await getProfileIdForUser(userId);
    const stripeCustomerId = await this.ensureStripeCustomer(userId, profileId);

    const intent = await this.stripeClient().retrieveSetupIntent(setupIntentId.trim());
    if (intent.customerId !== stripeCustomerId) {
      throw new MarketplacePaymentMethodError(
        403,
        "setup_intent_not_owned",
        "Setup intent does not belong to this marketplace customer.",
      );
    }
    if (intent.status !== "succeeded") {
      throw new MarketplacePaymentMethodError(
        400,
        "setup_incomplete",
        "Setup intent has not succeeded yet.",
      );
    }
    if (!intent.paymentMethodId) {
      throw new MarketplacePaymentMethodError(
        400,
        "no_payment_method",
        "No payment method was saved in this setup intent.",
      );
    }

    await this.upsertFromStripePaymentMethod({
      userId,
      profileId,
      stripeCustomerId,
      stripePaymentMethodId: intent.paymentMethodId,
      makeDefaultIfFirst: true,
    });

    return this.list(userId);
  }

  private async upsertFromStripePaymentMethod(input: {
    userId: string;
    profileId: string;
    stripeCustomerId: string;
    stripePaymentMethodId: string;
    makeDefaultIfFirst: boolean;
  }): Promise<void> {
    const pm = await this.stripeClient().retrievePaymentMethod(input.stripePaymentMethodId);
    if (pm.type !== "card" || !pm.card) {
      throw new MarketplacePaymentMethodError(
        400,
        "unsupported_payment_method",
        "Only card payment methods are supported.",
      );
    }
    if (pm.customerId && pm.customerId !== input.stripeCustomerId) {
      throw new MarketplacePaymentMethodError(
        403,
        "payment_method_not_owned",
        "Payment method is not attached to this customer.",
      );
    }
    if (!pm.customerId) {
      await this.stripeClient().attachPaymentMethod(
        input.stripePaymentMethodId,
        input.stripeCustomerId,
      );
    }

    const existing = await this.repo.listActiveByProfile(input.profileId);
    const isFirst = existing.length === 0;
    const makeDefault = input.makeDefaultIfFirst && isFirst;

    await this.repo.upsertPaymentMethod({
      customerProfileId: input.profileId,
      buyerUserId: input.userId,
      stripeCustomerId: input.stripeCustomerId,
      stripePaymentMethodId: input.stripePaymentMethodId,
      brand: pm.card.brand,
      last4: pm.card.last4,
      expMonth: pm.card.expMonth,
      expYear: pm.card.expYear,
      isDefault: makeDefault,
    });

    if (makeDefault) {
      await this.stripeClient().setCustomerDefaultPaymentMethod(
        input.stripeCustomerId,
        input.stripePaymentMethodId,
      );
    }
  }

  async setDefault(
    userId: string,
    paymentMethodId: string,
  ): Promise<MarketplacePaymentMethodDto> {
    this.assertStripeConfigured();
    const profileId = await getProfileIdForUser(userId);
    const row = await this.repo.findActiveByIdForProfile(paymentMethodId, profileId);
    if (!row) {
      throw new MarketplacePaymentMethodError(
        404,
        "not_found",
        "Payment method not found.",
      );
    }

    const stripeCustomerId = await this.ensureStripeCustomer(userId, profileId);
    await this.stripeClient().setCustomerDefaultPaymentMethod(
      stripeCustomerId,
      row.stripe_payment_method_id,
    );
    await this.repo.setDefault(profileId, paymentMethodId);

    const updated = await this.repo.findActiveByIdForProfile(paymentMethodId, profileId);
    return rowToPublicMarketplacePaymentMethod(updated!);
  }

  async remove(userId: string, paymentMethodId: string): Promise<void> {
    this.assertStripeConfigured();
    const profileId = await getProfileIdForUser(userId);
    const row = await this.repo.findActiveByIdForProfile(paymentMethodId, profileId);
    if (!row) {
      throw new MarketplacePaymentMethodError(
        404,
        "not_found",
        "Payment method not found.",
      );
    }

    if (await this.repo.hasAwaitingPaymentOrder(profileId)) {
      throw new MarketplacePaymentMethodError(
        409,
        "payment_in_progress",
        "Cannot remove a card while a marketplace order is awaiting payment.",
      );
    }

    try {
      await this.stripeClient().detachPaymentMethod(row.stripe_payment_method_id);
    } catch (err) {
      const msg = err instanceof Error ? err.message : String(err);
      if (!msg.includes("No such PaymentMethod")) throw err;
    }

    const removed = await this.repo.markRemoved(profileId, paymentMethodId);
    if (!removed) return;

    const remaining = await this.repo.listActiveByProfile(profileId);
    if (remaining.length > 0 && removed.is_default) {
      await this.setDefault(userId, remaining[0].id);
    }
  }
}

let singleton: MarketplacePaymentMethodService | null = null;

export function marketplacePaymentMethodService(): MarketplacePaymentMethodService {
  if (!singleton) singleton = new MarketplacePaymentMethodService();
  return singleton;
}

export function _resetMarketplacePaymentMethodServiceForTests(): void {
  singleton = null;
}
