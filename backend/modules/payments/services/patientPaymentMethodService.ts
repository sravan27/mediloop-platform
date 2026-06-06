import Stripe from "https://esm.sh/stripe@14.21.0";
import { config } from "../../../shared/config/env.ts";
import { patientPaymentMethodRepository } from "../repositories/patientPaymentMethodRepository.ts";
import {
  assertNoSensitivePaymentFields,
  rowToPublicPaymentMethod,
} from "./paymentDataBoundary.ts";
import { auditPaymentMethodEvent } from "./paymentMethodAudit.ts";
import type { PatientPaymentMethodDto } from "../types/patientPaymentMethod.ts";

export class PatientPaymentMethodServiceError extends Error {
  constructor(
    readonly status: number,
    readonly code: string,
    message: string,
  ) {
    super(message);
    this.name = "PatientPaymentMethodServiceError";
  }
}

function stripeClient(): Stripe {
  const key = Deno.env.get("STRIPE_SECRET_KEY");
  if (!key?.trim()) {
    throw new PatientPaymentMethodServiceError(
      503,
      "stripe_not_configured",
      "Stripe is not configured.",
    );
  }
  return new Stripe(key, {
    apiVersion: "2023-10-16",
    httpClient: Stripe.createFetchHttpClient(),
  });
}

function publicDashboardBaseUrl(): string {
  const explicit =
    Deno.env.get("MEDILOOP_PUBLIC_DASHBOARD_BASE") ??
    Deno.env.get("MEDILOOP_PUBLIC_APP_BASE");
  let base = (explicit ?? config.FRONTEND_URL).replace(/\/$/, "");
  // Legacy local dev: dashboard Vite moved 5173 → 3000; stale env/Vault values still appear.
  if (/localhost:5173\b/.test(base)) {
    base = base.replace("localhost:5173", "localhost:3000");
  }
  return base;
}

/** Subscription statuses where the default payment method must not be detached. */
const BLOCKING_SUBSCRIPTION_STATUSES = [
  "active",
  "trialing",
  "past_due",
  "unpaid",
] as const;

function subscriptionDefaultPaymentMethodId(
  sub: Stripe.Subscription,
): string | null {
  const dpm = sub.default_payment_method;
  if (typeof dpm === "string") return dpm;
  return dpm?.id ?? null;
}

/** True when this Stripe PM is the default on a non-terminal subscription. */
export async function paymentMethodUsedByActiveSubscription(
  stripe: Stripe,
  stripeCustomerId: string,
  stripePaymentMethodId: string,
): Promise<boolean> {
  for (const status of BLOCKING_SUBSCRIPTION_STATUSES) {
    const subs = await stripe.subscriptions.list({
      customer: stripeCustomerId,
      status,
      limit: 100,
    });
    for (const sub of subs.data) {
      if (subscriptionDefaultPaymentMethodId(sub) === stripePaymentMethodId) {
        return true;
      }
    }
  }
  return false;
}

export class PatientPaymentMethodService {
  constructor(
    private readonly repo = patientPaymentMethodRepository,
  ) {}

  private wrapPublic(methods: PatientPaymentMethodDto[]): PatientPaymentMethodDto[] {
    const body = { paymentMethods: methods };
    assertNoSensitivePaymentFields(body);
    return methods;
  }

  async list(userId: string): Promise<PatientPaymentMethodDto[]> {
    const rows = await this.repo.listByUser(userId);
    return this.wrapPublic(rows.map(rowToPublicPaymentMethod));
  }

  async ensureStripeCustomer(userId: string): Promise<string> {
    const existing = await this.repo.findStripeCustomerId(userId);
    if (existing) return existing;

    const profile = await this.repo.findUserEmail(userId);
    if (!profile) {
      throw new PatientPaymentMethodServiceError(
        400,
        "missing_email",
        "A verified email is required before saving payment methods.",
      );
    }

    const stripe = stripeClient();
    const customer = await stripe.customers.create({
      email: profile.email,
      name: profile.fullName || undefined,
      metadata: { mediloop_user_id: userId },
    });

    await this.repo.upsertStripeCustomer(userId, customer.id);
    return customer.id;
  }

  async createSetupSession(
    userId: string,
    opts?: { returnView?: "payments" | "profile" },
  ): Promise<{ url: string; sessionId: string }> {
    const customerId = await this.ensureStripeCustomer(userId);
    const stripe = stripeClient();
    const base = publicDashboardBaseUrl();
    const returnToPayments = opts?.returnView === "payments";
    const successQuery = returnToPayments
      ? "view=payments&setup=success&session_id={CHECKOUT_SESSION_ID}"
      : "view=profile&profileTab=payment&setup=success&session_id={CHECKOUT_SESSION_ID}";
    const cancelQuery = returnToPayments
      ? "view=payments&setup=cancelled"
      : "view=profile&profileTab=payment&setup=cancelled";
    const session = await stripe.checkout.sessions.create({
      mode: "setup",
      customer: customerId,
      payment_method_types: ["card"],
      success_url: `${base}/dashboard?${successQuery}`,
      cancel_url: `${base}/dashboard?${cancelQuery}`,
    });

    if (!session.url) {
      throw new PatientPaymentMethodServiceError(
        502,
        "stripe_session_error",
        "Stripe did not return a checkout URL.",
      );
    }

    return { url: session.url, sessionId: session.id };
  }

  async syncFromCheckoutSession(
    userId: string,
    sessionId: string,
    audit?: { ipAddress?: string; userAgent?: string },
  ): Promise<PatientPaymentMethodDto[]> {
    const stripe = stripeClient();
    const session = await stripe.checkout.sessions.retrieve(sessionId, {
      expand: ["setup_intent"],
    });

    const customerId = await this.ensureStripeCustomer(userId);
    if (session.customer !== customerId) {
      throw new PatientPaymentMethodServiceError(
        403,
        "session_customer_mismatch",
        "Checkout session does not belong to this user.",
      );
    }

    const setupIntent = session.setup_intent;
    const setupIntentId = typeof setupIntent === "string"
      ? setupIntent
      : setupIntent?.id;
    if (!setupIntentId) {
      throw new PatientPaymentMethodServiceError(
        400,
        "setup_incomplete",
        "Checkout session has no setup intent.",
      );
    }

    const intent = await stripe.setupIntents.retrieve(setupIntentId);
    const pmId = typeof intent.payment_method === "string"
      ? intent.payment_method
      : intent.payment_method?.id;
    if (!pmId) {
      throw new PatientPaymentMethodServiceError(
        400,
        "no_payment_method",
        "No payment method was saved in this session.",
      );
    }

    await this.upsertFromStripePaymentMethod(userId, pmId, {
      makeDefault: true,
      audit,
    });

    return this.list(userId);
  }

  private async upsertFromStripePaymentMethod(
    userId: string,
    stripePaymentMethodId: string,
    opts: {
      makeDefault: boolean;
      audit?: { ipAddress?: string; userAgent?: string };
    },
  ): Promise<void> {
    const stripe = stripeClient();
    const pm = await stripe.paymentMethods.retrieve(stripePaymentMethodId);
    if (pm.type !== "card" || !pm.card) {
      throw new PatientPaymentMethodServiceError(
        400,
        "unsupported_payment_method",
        "Only card payment methods are supported.",
      );
    }

    const customerId = await this.ensureStripeCustomer(userId);
    if (pm.customer && pm.customer !== customerId) {
      throw new PatientPaymentMethodServiceError(
        403,
        "payment_method_not_owned",
        "Payment method is not attached to this customer.",
      );
    }

    if (!pm.customer) {
      await stripe.paymentMethods.attach(stripePaymentMethodId, {
        customer: customerId,
      });
    }

    const existing = await this.repo.listByUser(userId);
    const isFirst = existing.length === 0;
    const makeDefault = opts.makeDefault || isFirst;

    const row = await this.repo.upsertPaymentMethod({
      userId,
      stripePaymentMethodId,
      brand: pm.card.brand ?? null,
      last4: pm.card.last4 ?? null,
      expMonth: pm.card.exp_month ?? null,
      expYear: pm.card.exp_year ?? null,
      billingName: pm.billing_details?.name ?? null,
      isDefault: makeDefault,
    });

    if (makeDefault) {
      await stripe.customers.update(customerId, {
        invoice_settings: {
          default_payment_method: stripePaymentMethodId,
        },
      });
    }

    const wasNew = !existing.some(
      (e) => e.stripe_payment_method_id === stripePaymentMethodId,
    );
    if (wasNew) {
      await auditPaymentMethodEvent({
        actorUserId: userId,
        patientUserId: userId,
        event: "payment_method.added",
        paymentMethodId: row.id,
        stripePaymentMethodId,
        ipAddress: opts.audit?.ipAddress,
        userAgent: opts.audit?.userAgent,
      });
    }
  }

  async setDefault(
    userId: string,
    paymentMethodId: string,
    audit?: { ipAddress?: string; userAgent?: string },
  ): Promise<PatientPaymentMethodDto> {
    const row = await this.repo.findByIdForUser(paymentMethodId, userId);
    if (!row) {
      throw new PatientPaymentMethodServiceError(
        404,
        "not_found",
        "Payment method not found.",
      );
    }

    const customerId = await this.ensureStripeCustomer(userId);
    const stripe = stripeClient();
    await stripe.customers.update(customerId, {
      invoice_settings: {
        default_payment_method: row.stripe_payment_method_id,
      },
    });

    await this.repo.setDefault(userId, paymentMethodId);

    await auditPaymentMethodEvent({
      actorUserId: userId,
      patientUserId: userId,
      event: "payment_method.default_changed",
      paymentMethodId: row.id,
      stripePaymentMethodId: row.stripe_payment_method_id,
      ipAddress: audit?.ipAddress,
      userAgent: audit?.userAgent,
    });

    const updated = await this.repo.findByIdForUser(paymentMethodId, userId);
    return rowToPublicPaymentMethod(updated!);
  }

  async updateDisplayPreferences(
    userId: string,
    paymentMethodId: string,
    input: { nickname?: string | null; cardTheme?: "dark" | "light" },
  ): Promise<PatientPaymentMethodDto> {
    const row = await this.repo.findByIdForUser(paymentMethodId, userId);
    if (!row) {
      throw new PatientPaymentMethodServiceError(
        404,
        "not_found",
        "Payment method not found.",
      );
    }

    if (input.cardTheme != null && input.cardTheme !== "dark" && input.cardTheme !== "light") {
      throw new PatientPaymentMethodServiceError(
        400,
        "invalid_card_theme",
        "cardTheme must be dark or light.",
      );
    }

    const updated = await this.repo.updateDisplayPreferences(userId, paymentMethodId, {
      nickname: input.nickname,
      cardTheme: input.cardTheme,
    });
    if (!updated) {
      throw new PatientPaymentMethodServiceError(
        404,
        "not_found",
        "Payment method not found.",
      );
    }
    return rowToPublicPaymentMethod(updated);
  }

  /**
   * Detach card from Stripe and remove local row.
   * Compliance: blocked while pharmacy order is awaiting_payment or when this PM
   * is the default on a non-terminal Stripe subscription (see payment-health-data-checklist M-04a/b).
   */
  async remove(
    userId: string,
    paymentMethodId: string,
    audit?: { ipAddress?: string; userAgent?: string },
  ): Promise<void> {
    const row = await this.repo.findByIdForUser(paymentMethodId, userId);
    if (!row) {
      throw new PatientPaymentMethodServiceError(
        404,
        "not_found",
        "Payment method not found.",
      );
    }

    if (await this.repo.hasAwaitingPaymentOrder(userId)) {
      throw new PatientPaymentMethodServiceError(
        409,
        "payment_in_progress",
        "Cannot remove a card while a pharmacy order is awaiting payment.",
      );
    }

    const stripe = stripeClient();
    const customerId = await this.ensureStripeCustomer(userId);
    if (
      await paymentMethodUsedByActiveSubscription(
        stripe,
        customerId,
        row.stripe_payment_method_id,
      )
    ) {
      throw new PatientPaymentMethodServiceError(
        409,
        "active_subscription",
        "Cannot remove a card used by an active subscription.",
      );
    }
    try {
      await stripe.paymentMethods.detach(row.stripe_payment_method_id);
    } catch (err) {
      const msg = err instanceof Error ? err.message : String(err);
      if (!msg.includes("No such PaymentMethod")) {
        throw err;
      }
    }

    await this.repo.deleteById(userId, paymentMethodId);

    await auditPaymentMethodEvent({
      actorUserId: userId,
      patientUserId: userId,
      event: "payment_method.removed",
      paymentMethodId: row.id,
      stripePaymentMethodId: row.stripe_payment_method_id,
      ipAddress: audit?.ipAddress,
      userAgent: audit?.userAgent,
    });

    const remaining = await this.repo.listByUser(userId);
    if (remaining.length > 0 && row.is_default) {
      await this.setDefault(userId, remaining[0].id, audit);
    }
  }
}

export const patientPaymentMethodService = new PatientPaymentMethodService();
