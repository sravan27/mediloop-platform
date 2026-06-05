/**
 * PR-19 — Marketplace subscription due-run sweep feature flag.
 *
 * Default: enabled in production/development API processes.
 * Disabled when:
 *   - MARKETPLACE_SUBSCRIPTION_SWEEP_DISABLED=1
 *   - DENO_ENV=test (TestServer / test harness)
 *   - NODE_ENV or ENVIRONMENT is test | preview | staging
 *
 * Set MARKETPLACE_SUBSCRIPTION_SWEEP_DISABLED=1 on preview/staging deployments
 * unless you explicitly want due subscriptions to populate carts there.
 */

function normalizedEnv(name: string): string {
  return (Deno.env.get(name) ?? "").trim().toLowerCase();
}

export function isMarketplaceSubscriptionSweepEnabled(): boolean {
  if (Deno.env.get("MARKETPLACE_SUBSCRIPTION_SWEEP_DISABLED") === "1") {
    return false;
  }

  if (normalizedEnv("DENO_ENV") === "test") {
    return false;
  }

  const runtime = normalizedEnv("NODE_ENV") || normalizedEnv("ENVIRONMENT");
  if (runtime === "test" || runtime === "preview" || runtime === "staging") {
    return false;
  }

  return true;
}
