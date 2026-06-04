/**
 * Thin Stripe Connect client — no transfers/payouts in PR 2.
 */

import Stripe from "https://esm.sh/stripe@14.21.0";

export type ConnectAccountLinkResult = {
  url: string;
  expiresAt: number;
};

export type ConnectStripeClient = {
  createExpressAccount(input: {
    tenantId: string;
    jurisdiction: string;
  }): Promise<{ id: string }>;
  createAccountLink(input: {
    accountId: string;
    returnUrl: string;
    refreshUrl: string;
  }): Promise<ConnectAccountLinkResult>;
  retrieveAccount(accountId: string): Promise<Record<string, unknown>>;
};

export function createDefaultConnectStripeClient(): ConnectStripeClient {
  const key = Deno.env.get("STRIPE_SECRET_KEY");
  if (!key) {
    throw new Error("STRIPE_SECRET_KEY is not configured");
  }

  const stripe = new Stripe(key, {
    apiVersion: "2023-10-16",
    httpClient: Stripe.createFetchHttpClient(),
  });

  return {
    async createExpressAccount(input) {
      const account = await stripe.accounts.create({
        type: "express",
        country: input.jurisdiction === "FR" ? "FR" : "LU",
        capabilities: {
          card_payments: { requested: true },
          transfers: { requested: true },
        },
        metadata: {
          mediloop_tenant_id: input.tenantId,
        },
      });
      return { id: account.id };
    },

    async createAccountLink(input) {
      const link = await stripe.accountLinks.create({
        account: input.accountId,
        return_url: input.returnUrl,
        refresh_url: input.refreshUrl,
        type: "account_onboarding",
      });
      return {
        url: link.url,
        expiresAt: link.expires_at,
      };
    },

    async retrieveAccount(accountId) {
      const account = await stripe.accounts.retrieve(accountId);
      return account as unknown as Record<string, unknown>;
    },
  };
}
