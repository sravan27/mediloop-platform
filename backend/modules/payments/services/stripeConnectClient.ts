/**
 * Thin Stripe Connect client — no transfers/payouts in PR 2.
 * PR 11 — lazy SDK via getStripeSdk().
 */

import { getStripeSdk } from "./stripeSdkClient.ts";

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

let cachedClient: ConnectStripeClient | null = null;

export function createDefaultConnectStripeClient(): ConnectStripeClient {
  const stripe = getStripeSdk();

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

/** Lazy singleton Connect client — first use requires STRIPE_SECRET_KEY. */
export function getDefaultConnectStripeClient(): ConnectStripeClient {
  if (!cachedClient) {
    cachedClient = createDefaultConnectStripeClient();
  }
  return cachedClient;
}

/** Test-only */
export function _resetConnectStripeClientForTests(): void {
  cachedClient = null;
}
