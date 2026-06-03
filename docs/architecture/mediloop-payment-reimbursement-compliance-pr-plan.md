# Mediloop Payment, Reimbursement & Compliance PR Plan — Luxembourg First

| Field | Value |
|-------|--------|
| **Status** | Implementation backlog — **create PRs from this doc** |
| **First production jurisdiction** | Luxembourg (`LU`) |
| **Related** | [Payment & national reimbursement matrix](./payment-and-national-reimbursement-matrix.md), [Payment health-data compliance checklist](../compliance/payment-health-data-checklist.md), [RFC: Luxembourg CNS / DSP](./rfc-luxembourg-cns-dsp-interoperability.md) |

---

## Context

Mediloop has two separate financial rails:

- **Rail A — Stripe / private payments**
  - Mediloop subscriptions
  - Patient co-pay
  - Delivery fees
  - Private consultations
  - Marketplace orders
  - Non-reimbursed products

- **Rail B — CNS / CPAM / mutuelle reimbursement**
  - Eligibility checks
  - Tiers payant
  - Reimbursement rates
  - Claim submission
  - Claim acceptance / rejection
  - Insurer-to-provider settlement

**Do not** mix CNS-covered amounts into Stripe payouts. Stripe should only charge the patient for co-pay, delivery, non-covered products, or private services.

### Agreed principles (review feedback)

| Topic | Decision |
|-------|----------|
| Patient card | Stored at **Stripe**, not in Mediloop. Mediloop may store `stripe_customer_id`, `payment_method_id`, brand, last4, exp — never PAN/CVV. Use Checkout with `setup_future_usage` or SetupIntent. |
| Display last4 | Acceptable for UI if PCI scope stays with Stripe. |
| Professional bank details | **No** custom IBAN form — **Stripe Connect** onboarding for Rail A payouts. |
| CNS / tiers payant | Mediloop implements: adapter, co-pay calc, claim ledger, audit, claim status, reconciliation — **not** Stripe. |
| Who verifies “CNS linked”? | **CNS / eSanté APIs** (or official validation). CSSF covers payment institution aspects, not medical CNS integration. |
| GDPR health data | Special category data — consent, minimization, audit, clean logs, encryption — see [compliance checklist](../compliance/payment-health-data-checklist.md). |

---

## Implementation order

| Order | PR | Title | Blocks live CNS? |
|-------|-----|-------|------------------|
| 1 | PR 1 | Payment Method Profile UI | No |
| 2 | PR 8 | GDPR / Health Data Compliance TODO | Yes (checklist review) |
| 3 | PR 9 | UX Truthfulness Guardrails | No |
| 4 | PR 10 | Legal Review Matrix Update | Yes (legal sign-off) |
| 5 | PR 3 | Luxembourg CNS Provider Linking | No |
| 6 | PR 4 | Reimbursement Eligibility Adapter Skeleton | No |
| 7 | PR 5 | Double-Billing Ledger | No |
| 8 | PR 6 | Refunds, Chargebacks & Claim Correction | No |
| 9 | PR 7 | Stripe vs CNS Reconciliation | No |
| 10 | PR 2 | Professional Stripe Connect Onboarding | No |

**Do not** set `LUXEMBOURG_REIMBURSEMENT_ENABLED=true` until PR 8 + PR 10 reviews are complete and operational runbooks exist.

---

## PR 1 — Payment Method Profile UI

### Goal

Allow patients to see and manage saved payment methods without Mediloop storing raw card data.

### Requirements

Store only:

- `stripe_customer_id`
- `stripe_payment_method_id`
- card brand
- card last4
- expiry month / year
- billing name (if needed)
- `is_default`

Never store:

- full card number
- CVV
- raw Stripe card token
- sensitive payment payloads

UI — Profile → Payment Methods:

- show card brand
- show `**** **** **** 4242` (last4)
- show expiry
- set default card
- remove card if not used by active subscription / payment lock

Integration:

- Stripe Checkout or SetupIntent for saving payment methods (`setup_future_usage` where applicable).

Audit events:

- `payment_method.added`
- `payment_method.removed`
- `payment_method.default_changed`

### Suggested tickets

- [ ] Migration: `patient_payment_methods` (or extend profile table)
- [ ] Backend: create/attach customer, list PMs, set default, detach
- [ ] Dashboard: `PaymentMethodsSection` in patient profile
- [ ] Tests: no PAN in API responses

---

## PR 2 — Professional Stripe Connect Onboarding

### Goal

Prepare pharmacies, doctors, suppliers, and delivery partners to receive private Stripe payouts later.

### Requirements

- Do **not** ask for IBAN directly in Mediloop.
- Settings → **Payout setup** for professional tenants.

Fields (tenant or billing profile):

- `stripe_connect_account_id`
- `stripe_connect_onboarding_status`
- `charges_enabled`
- `payouts_enabled`
- `requirements_currently_due` (JSON)
- `last_connect_sync_at`

Endpoints:

- `POST /api/billing/connect/onboarding-link`
- `GET /api/billing/connect/status`
- Webhook or cron: sync Connect account status from Stripe

UI statuses:

- Not started
- Pending verification
- Action required
- Ready for payouts
- Suspended

Rules:

- Do **not** block registration on Connect.
- Block only flows where the professional must receive **Rail A** payout (e.g. marketplace settlement).

### Suggested tickets

- [ ] Migration: connect fields on `pharmacies` / professional billing table
- [ ] `ConnectOnboardingService` + Stripe Account Links API
- [ ] Dashboard: pharmacy / cabinet payout settings page
- [ ] Feature flag: `STRIPE_CONNECT_ENABLED`

---

## PR 3 — Luxembourg CNS Provider Linking

### Goal

Link existing CNS enrollment without re-enrolling professionals in Mediloop.

### Requirements

Settings → **National billing (Luxembourg)**.

Fields:

- `jurisdiction`: `LU` | `FR` (FR fields stub OK)
- `national_provider_id`
- `national_establishment_id`
- `national_link_status`: `not_linked` | `pending_verification` | `linked` | `suspended`
- `verified_at`
- `last_checked_at`
- `verification_source`
- `verification_notes`

Rules:

- No CNS / eSanté portal passwords.
- No UI copy “Connected to CNS” unless `national_link_status === linked` after API verification.
- Allowed: “CNS profile linked”, “Pending verification”, “Not linked”, “CNS reimbursement unavailable for this order”.
- **LuxTrust / eSanté identity ≠ CNS provider-link verification** — see [PR 3 verification hardening](./pr-3-national-billing-verification.md).
- Manual `POST /api/national-billing/admin/verify` is **sandbox/UAT only**; production `linked` requires `verification_source` ∈ `{ cns_registry_api, esante_registry_api, approved_official_channel }`.

Audit events:

- `national_provider.link_requested`
- `national_provider.verified`
- `national_provider.verification_failed`
- `national_provider.suspended`
- `national_provider.manual_verify_attempted` (allowed/blocked)

### Suggested tickets

- [ ] Migration: `national_provider_links` or columns on pharmacy / professional tenant
- [ ] `POST /api/national-billing/link` + `GET /api/national-billing/status`
- [ ] Disabled verifier adapter until CNS API (manual admin verify in sandbox)
- [ ] Dashboard: National billing settings panel
- [ ] Block Rail B claims when `not_linked` (when PR 4+ enabled)

---

## PR 4 — Reimbursement Eligibility Adapter Skeleton

### Goal

Prepare Rail B without live CNS claims.

### Interface

```ts
export interface ReimbursementEligibilityInput {
  jurisdiction: "LU" | "FR";
  patientId: string;
  pharmacyTenantId: string;
  prescriberId?: string;
  prescriptionId?: string;
  orderId: string;
  lines: Array<{
    medicationId: string;
    quantity: number;
    unitPrice: number;
    reimbursementRate?: number;
    nationalCode?: string;
  }>;
}

export interface ReimbursementEligibilityResult {
  status:
    | "not_configured"
    | "eligible"
    | "partially_eligible"
    | "rejected"
    | "pending";
  totalAmount: number;
  coveredAmount: number;
  patientDueAmount: number;
  claimReference?: string;
  errors?: Array<{ code: string; message: string }>;
}
```

### Requirements

- `DisabledLuxembourgReimbursementAdapter` returns `not_configured`.
- Flag: `LUXEMBOURG_REIMBURSEMENT_ENABLED=false` (default).
- **Current:** full Stripe charge; catalog `reimbursement_rate` informational only (`reimbursementIsInformational()`).
- **When enabled:** Checkout amount = `patientDueAmount + delivery + nonCovered`; CNS-covered amount **not** on Stripe.

Wire into `orderPaymentService.lockForPayment` **after** PR 5 ledger exists.

### Suggested tickets

- [x] `backend/modules/integrations/reimbursement/` adapter port + LU disabled impl — see [pr-4-reimbursement-adapter-skeleton.md](./pr-4-reimbursement-adapter-skeleton.md)
- [x] Unit tests for flag gating
- [x] Hook point in `orderPaymentService` (no-op until enabled)

---

## PR 5 — Double-Billing Ledger

### Goal

Prevent Stripe full charge + full CNS claim for the same line.

### Table: `payment_reimbursement_ledger`

| Column | Notes |
|--------|--------|
| `id` | UUID |
| `order_id` | FK |
| `prescription_id` | FK |
| `stripe_payment_intent_id` | nullable |
| `stripe_checkout_session_id` | nullable |
| `claim_reference` | nullable |
| `total_amount` | |
| `stripe_patient_amount` | |
| `cns_claimed_amount` | |
| `covered_amount` | |
| `patient_due_amount` | |
| `status` | |
| `created_at` / `updated_at` | |

Rule per order line:

`stripe_patient_amount + cns_claimed_amount <= total_line_amount`

Reject checkout if violation. Audit: `payment.double_billing_blocked`.

### Suggested tickets

- [x] Migration `payment_reimbursement_ledger` — see [pr-5-double-billing-ledger.md](./pr-5-double-billing-ledger.md)
- [x] `DoubleBillingGuard` in lock-for-payment path
- [x] Integration test: enabled adapter + ledger

---

## PR 6 — Refunds, Chargebacks & Claim Correction

### Goal

Safe behavior when payment or claim status changes.

### Scenarios

- Stripe refund
- Stripe chargeback
- Checkout expired
- Payment failed
- Claim rejected / partial / cancelled
- CNS unavailable

### Statuses (order / ledger)

- `payment_pending`
- `payment_paid`
- `payment_refunded`
- `chargeback_open`
- `claim_pending`
- `claim_accepted`
- `claim_rejected`
- `claim_corrected`
- `manual_review_required`

### Rules

- Refund → release stock reservation / resync order per existing payment webhook handlers.
- Claim rejected after co-pay paid → `manual_review_required`; no silent re-charge.
- CNS down → product policy (block vs co-pay-only) — document in matrix §13.

### Suggested tickets

- [ ] Extend `paymentWebhookService` + new claim status handler
- [ ] Admin queue API stub for `manual_review_required`
- [ ] Runbook section in matrix

---

## PR 7 — Stripe vs CNS Reconciliation

### Goal

Finance-ready reporting before LU production scale.

### Report dimensions

- Stripe payments, fees, Connect payouts
- Refunds, chargebacks
- CNS claim refs, accepted / rejected amounts
- Patient due, delivery fee, Mediloop commission

### Outputs

- Daily export / dashboard
- Per pharmacy, per order
- Unresolved differences
- Manual review queue

### Suggested tickets

- [ ] `ReconciliationReportService` (read-only SQL views)
- [ ] Superadmin or finance role route
- [ ] Cron: nightly snapshot

---

## PR 8 — GDPR / Health Data Compliance TODO

### Goal

Mandatory checklist before production Luxembourg.

**Deliverable:** [docs/compliance/payment-health-data-checklist.md](../compliance/payment-health-data-checklist.md)

**Gate:** `LUXEMBOURG_REIMBURSEMENT_ENABLED=true` blocked in code until `PAYMENT_HEALTH_COMPLIANCE_REVIEWED=1` (or manual ops flag) — implement in PR 4/8 follow-up.

---

## PR 9 — UX Truthfulness Guardrails

### Goal

Centralize copy; prevent misleading CNS / payment claims.

### Module (suggested path)

`apps/dashboard/src/lib/nationalBillingCopy.ts`

```ts
export function getNationalBillingLabel(
  status: NationalLinkStatus,
): string;

export function getReimbursementAvailabilityLabel(
  ctx: ReimbursementOrderContext,
): string;

export function getOfficialPrescriptionLabel(
  status: OfficialSubmissionStatus,
): string;
```

### Forbidden unless verified

- “Connected to CNS”
- “Official CNS prescription”
- “Tiers payant active”
- “CNS approved”
- “Automatically reimbursed”

### Allowed

- “CNS linking pending”
- “Reimbursement estimate”
- “Informational reimbursement rate”
- “CNS reimbursement not yet enabled”
- “Patient pays full amount today”
- “CNS claim pending”

### Suggested tickets

- [ ] Copy module + unit tests
- [ ] Replace scattered strings in pharmacy prep / patient payment UI
- [ ] Lint or test: forbidden phrases in `apps/dashboard` (allowlist file)

---

## PR 10 — Legal Review Matrix Update

**Deliverable:** §13 in [payment-and-national-reimbursement-matrix.md](./payment-and-national-reimbursement-matrix.md).

Tracks merchant of record, Connect owner, refund/chargeback responsibility, VAT, double-billing, CNS correction, incident mode, manual review, CSSF, CNS vendor onboarding, GDPR/DPIA — each with owner, status, blocking?, date, evidence.

---

## PR creation notes for Cursor

### Payment data boundary (every payment PR)

Include in the PR description:

> **Payment data boundary:** Mediloop must never store or return PAN, CVV, or raw Stripe card tokens. Only Stripe customer/payment-method IDs plus brand, last4, expiry, and billing name for UI.

Link [payment matrix](./payment-and-national-reimbursement-matrix.md) and [health-data checklist](../compliance/payment-health-data-checklist.md).

---

## PR creation notes for Cursor

When opening a GitHub PR:

1. Reference this doc section (e.g. `PR 3 — CNS Provider Linking`).
2. Link matrix + compliance checklist in PR description.
3. One PR per numbered item above (do not combine 4+5 unless explicitly agreed).
4. Include test plan from each section’s suggested tickets.
5. For LU-only first merge: FR stubs OK behind `jurisdiction` but no FR API calls.

---

## Document history

| Date | Change |
|------|--------|
| 2026-06-01 | Initial PR plan from architecture + external review feedback |
