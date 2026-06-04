/**
 * PR 11 — Stripe payment feature flags and env validation.
 *
 * Webhook secrets and STRIPE_SECRET_KEY are required only when the matching
 * feature flag is enabled. Disabled features must not block app startup.
 */

export function envTruthy(name: string): boolean {
  const v = (Deno.env.get(name) ?? "").trim().toLowerCase();
  return v === "1" || v === "true" || v === "yes";
}

export function isStripeOrderPaymentsEnabled(): boolean {
  return envTruthy("STRIPE_ORDER_PAYMENTS_ENABLED");
}

export function isStripeSubscriptionBillingEnabled(): boolean {
  return envTruthy("STRIPE_SUBSCRIPTION_BILLING_ENABLED");
}

export function isStripeConnectEnabled(): boolean {
  return envTruthy("STRIPE_CONNECT_ENABLED");
}

export function isProductionEnvironment(): boolean {
  return (Deno.env.get("NODE_ENV") ?? "").trim().toLowerCase() === "production";
}

export type StripeEnvValidationIssue = {
  code: string;
  message: string;
  severity: "error" | "warning";
};

function envPresent(name: string): boolean {
  return Boolean((Deno.env.get(name) ?? "").trim());
}

export function collectStripePaymentEnvIssues(): StripeEnvValidationIssue[] {
  const issues: StripeEnvValidationIssue[] = [];
  const hasSecret = envPresent("STRIPE_SECRET_KEY");

  if (isStripeOrderPaymentsEnabled()) {
    if (!hasSecret) {
      issues.push({
        code: "stripe_secret_required_for_orders",
        message:
          "STRIPE_ORDER_PAYMENTS_ENABLED is set but STRIPE_SECRET_KEY is missing.",
        severity: "error",
      });
    }
    if (!envPresent("STRIPE_WEBHOOK_SECRET_ORDERS")) {
      issues.push({
        code: "orders_webhook_secret_required",
        message:
          "STRIPE_ORDER_PAYMENTS_ENABLED is set but STRIPE_WEBHOOK_SECRET_ORDERS is missing.",
        severity: "error",
      });
    }
  }

  if (isStripeSubscriptionBillingEnabled()) {
    if (!hasSecret) {
      issues.push({
        code: "stripe_secret_required_for_subscriptions",
        message:
          "STRIPE_SUBSCRIPTION_BILLING_ENABLED is set but STRIPE_SECRET_KEY is missing.",
        severity: "error",
      });
    }
    if (!envPresent("STRIPE_WEBHOOK_SECRET")) {
      issues.push({
        code: "subscription_webhook_secret_required",
        message:
          "STRIPE_SUBSCRIPTION_BILLING_ENABLED is set but STRIPE_WEBHOOK_SECRET is missing.",
        severity: "error",
      });
    }
  }

  if (isStripeConnectEnabled()) {
    if (!hasSecret) {
      issues.push({
        code: "stripe_secret_required_for_connect",
        message:
          "STRIPE_CONNECT_ENABLED is set but STRIPE_SECRET_KEY is missing.",
        severity: "error",
      });
    }
    if (!envPresent("STRIPE_WEBHOOK_SECRET_CONNECT")) {
      issues.push({
        code: "connect_webhook_secret_required",
        message:
          "STRIPE_CONNECT_ENABLED is set but STRIPE_WEBHOOK_SECRET_CONNECT is missing.",
        severity: "error",
      });
    }
  }

  return issues;
}

/**
 * Logs validation results. In production, throws when any error-severity issue
 * is present so misconfigured deploys fail fast.
 */
export function logStripePaymentEnvValidation(): void {
  const issues = collectStripePaymentEnvIssues();
  if (issues.length === 0) {
    console.log("[StripeEnv] Payment feature env validation passed (no enabled features missing secrets).");
    return;
  }

  for (const issue of issues) {
    const line = `[StripeEnv] ${issue.code}: ${issue.message}`;
    if (issue.severity === "error") console.error(line);
    else console.warn(line);
  }

  if (isProductionEnvironment()) {
    const errors = issues.filter((i) => i.severity === "error");
    if (errors.length > 0) {
      throw new Error(
        `Stripe payment env validation failed: ${errors.map((e) => e.code).join(", ")}`,
      );
    }
  }
}
