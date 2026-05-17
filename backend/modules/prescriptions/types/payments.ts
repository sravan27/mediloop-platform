/**
 * Phase 2 PR 6a — payment request DTOs.
 *
 * Distinct from the SaaS Stripe service in `backend/modules/payments/`
 * (which handles pharmacy subscriptions). The types below model
 * the pharmacy-order checkout flow only.
 *
 *   PaymentProvider:           which third-party processor handled
 *                              this session. Tracked at the row
 *                              level so we can plug Mollie/Adyen
 *                              behind the same adapter later
 *                              (matching migration_075's design
 *                              note about provider-agnostic schema).
 *
 *   PaymentProviderRecordKind: kind of provider artefact this row
 *                              points to. PR 6a only emits
 *                              `checkout_session`; the webhook PR
 *                              will land `payment_intent` /
 *                              `charge` / `refund` rows alongside.
 *
 *   PaymentProviderRecordStatus: lifecycle. We use only a subset
 *                              in PR 6a:
 *                                pending     — checkout session
 *                                              live, waiting on
 *                                              patient
 *                                cancelled   — patient renewed /
 *                                              pharmacist re-locked
 *                              The webhook PR handles `succeeded`,
 *                              `failed`, `refunded`, etc.
 *
 *   PaymentSessionSummary:     wire shape for the patient UI —
 *                              everything needed to render
 *                              "click here to pay" without leaking
 *                              implementation details (no Stripe
 *                              ids beyond what the provider URL
 *                              already encodes).
 */

export type PaymentProvider = "stripe" | "mollie" | "adyen" | "other";

export type PaymentProviderRecordKind =
  | "payment_intent"
  | "checkout_session"
  | "refund"
  | "charge"
  | "other";

export type PaymentProviderRecordStatus =
  | "requires_action"
  | "pending"
  | "authorized"
  | "succeeded"
  | "failed"
  | "cancelled"
  | "refunded"
  | "partially_refunded";

/**
 * A row in `payment_provider_records`. Storage-level shape; the
 * service layer surfaces narrower DTOs (PaymentSessionSummary)
 * for the patient UI.
 */
export interface PaymentProviderRecord {
  id: string;
  orderId: string | null;
  patientId: string | null;
  pharmacyTenantId: string | null;
  provider: PaymentProvider;
  providerRecordId: string;
  providerRecordKind: PaymentProviderRecordKind;
  status: PaymentProviderRecordStatus;
  amount: number;
  refundedAmount: number;
  currencyCode: string;
  /**
   * Slim metadata only. NEVER full webhook bodies — see
   * migration_075 comment. PR 6a writes:
   *   checkoutUrl    — provider-hosted checkout page
   *   expiresAt      — provider-side session expiry (ISO)
   *   idempotencyKey — what we sent to the provider on create
   */
  metadata: Record<string, unknown>;
  authorizedAt: string | null;
  succeededAt: string | null;
  failedAt: string | null;
  cancelledAt: string | null;
  refundedAt: string | null;
  createdAt: string;
  updatedAt: string;
}

// ---------------------------------------------------------------------------
// Service inputs / outputs
// ---------------------------------------------------------------------------

/**
 * Body for `POST /api/pharmacy/prescriptions/:inboxId/lock-for-payment`.
 *
 * All fields optional in PR 6a: the service auto-derives line
 * prices from `pharmacy_stock_items.sale_price` when missing.
 * Pharmacist may override by:
 *   - setting `unitPrice` per line during basket assembly (PR #33), or
 *   - extending PR 6a's body in a follow-up to accept overrides
 *     here. For now this stays empty.
 *
 * Currency code defaults to whatever the order was created with
 * (EUR per `createDraft` default).
 */
export interface LockOrderForPaymentInput {
  /** Patient-facing return URL after successful payment. Optional;
   *  defaults to a configured platform URL. */
  successUrl?: string;
  /** Patient-facing return URL on cancel. Optional. */
  cancelUrl?: string;
}

/**
 * Body for `POST /api/prescriptions/orders/:orderId/request-payment`.
 *
 * Patient action: renew the checkout session for a locked order.
 * Cancels the current open `payment_provider_records` row (if any)
 * and creates a new `pending` one for the same order. Idempotent
 * when the current row is still alive — returns the existing
 * checkout URL rather than churning Stripe sessions.
 */
export interface RequestPaymentSessionInput {
  /** Optional override URLs (same semantics as LockOrderForPaymentInput). */
  successUrl?: string;
  cancelUrl?: string;
  /**
   * Force creation of a new session even if the current row looks
   * alive. The renewal cost is one Stripe API call; we allow this
   * for "patient clicked the old link and got a stale page" UX
   * recovery.
   *
   * Defaults to false.
   */
  force?: boolean;
}

/**
 * Narrow wire shape surfaced to clients. Carries enough for the
 * UI to render a "Pay now" call-to-action and to display the
 * billing breakdown the patient agreed to.
 */
export interface PaymentSessionSummary {
  orderId: string;
  paymentRecordId: string;
  provider: PaymentProvider;
  status: PaymentProviderRecordStatus;
  amount: number;
  currencyCode: string;
  checkoutUrl: string;
  /** ISO string, provider-side session expiry. May be null when the
   *  provider doesn't surface one (we leave the column nullable). */
  expiresAt: string | null;
  createdAt: string;
}

/**
 * Patient-facing slim view of a locked `pharmacy_orders` row.
 *
 * Deliberately omits operational details the patient should never
 * see on the payment endpoint:
 *   - createdByMembershipId / assembledByMembershipId /
 *     lockedByMembershipId — pharmacist identities. The patient
 *     UI does not need to know which specific employee assembled
 *     their order.
 *   - assembledAt / updatedAt — internal workflow timestamps.
 *   - partialOrderReason — operational note for the pharmacy.
 *   - refillRequestId / paymentId — internal FK pointers.
 *
 * Kept fields are exactly what the payment UI needs for the "you
 * owe X" header, the receipt timestamps, and the next-step
 * cancellation hint.
 */
/**
 * Slim row for `GET /api/prescriptions/orders` (patient list).
 * No line items, payment ids, or internal membership fields.
 */
export interface PatientOrderListItem {
  id: string;
  prescriptionId: string;
  pharmacyTenantId: string;
  pharmacyDisplayName: string | null;
  status: import("./statuses.ts").PharmacyOrderStatus;
  patientDueAmount: number | null;
  currencyCode: string;
  refillRequestId: string | null;
  createdAt: string;
  lockedForPaymentAt: string | null;
  paidAt: string | null;
}

export interface PatientOrderView {
  id: string;
  prescriptionId: string;
  pharmacyTenantId: string;
  status: import("./statuses.ts").PharmacyOrderStatus;
  totalAmount: number | null;
  reimbursedAmount: number | null;
  patientDueAmount: number | null;
  currencyCode: string;
  lockedForPaymentAt: string | null;
  paidAt: string | null;
  cancelledAt: string | null;
  cancellationReason: string | null;
  createdAt: string;
}

/**
 * Patient-facing slim view of a `pharmacy_order_items` row.
 *
 * Deliberately omits:
 *   - stockItemId         — internal SKU pointer (operational).
 *   - dispensedMedicationCode — clinical/billing code the patient
 *                          doesn't need; medication NAME is what
 *                          they see on the label.
 *   - reimbursementRate   — per-line bookkeeping; the order-level
 *                          `reimbursedAmount` is sufficient.
 *   - createdAt           — internal workflow timestamp.
 *
 * Kept fields are exactly what an itemised invoice needs.
 */
export interface PatientOrderItemView {
  id: string;
  prescriptionItemId: string;
  dispensedMedicationName: string;
  isGenericSubstitution: boolean;
  quantity: number;
  unitPrice: number | null;
  status: import("./statuses.ts").PharmacyOrderItemStatus;
  unavailableReason: string | null;
  patientChoice: import("./pharmacy.ts").PatientChoice | null;
}

/**
 * Returned by `GET /api/prescriptions/orders/:orderId/payment-info`
 * and by both action endpoints. Bundles the locked order, its
 * items, and the current active session (null when no open session
 * exists — patient should call request-payment to refresh).
 *
 * The order + item shapes are deliberately slim patient-facing
 * views; see PatientOrderView / PatientOrderItemView for the
 * exclusions and the rationale behind each.
 */
export interface OrderPaymentInfo {
  /** Patient-facing slim view of `pharmacy_orders`. */
  order: PatientOrderView;
  /** Patient-facing slim view of `pharmacy_order_items`. */
  items: PatientOrderItemView[];
  /** Current active session, or null if none. */
  paymentSession: PaymentSessionSummary | null;
}

// ---------------------------------------------------------------------------
// Provider adapter interface — talks to Stripe / Mollie / etc.
// ---------------------------------------------------------------------------

/**
 * Provider-agnostic input for "create a hosted checkout session
 * for a Mediloop order". The adapter implementation maps to its
 * provider's specific SDK (e.g. `stripe.checkout.sessions.create`).
 */
export interface CreateCheckoutSessionInput {
  orderId: string;
  patientId: string;
  pharmacyTenantId: string;
  amount: number;
  currencyCode: string;
  description: string;
  /** Stable per-attempt key. Same key returns the same session id
   *  from the provider — see Stripe's `Idempotency-Key` header. */
  idempotencyKey: string;
  successUrl: string;
  cancelUrl: string;
  /** Free-form metadata stamped on the provider session. We use it
   *  to round-trip identifiers through the webhook in PR 6b. */
  metadata: Record<string, string>;
}

/**
 * Provider-agnostic result of `createCheckoutSession`. The adapter
 * normalises whatever the SDK returns into this shape.
 */
export interface ProviderCheckoutSession {
  provider: PaymentProvider;
  providerRecordId: string;
  checkoutUrl: string;
  expiresAt: string | null;
}

/**
 * Provider adapter. Minimal surface — PR 6a only needs the
 * "create" half. PR 6b will add `cancelSession`/`retrieveEvent`.
 */
export interface PaymentProviderAdapter {
  readonly provider: PaymentProvider;
  createCheckoutSession(
    input: CreateCheckoutSessionInput,
  ): Promise<ProviderCheckoutSession>;
}
