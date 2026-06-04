# PR 11 — Payment production readiness

| Field | Value |
|-------|--------|
| **Status** | Implemented |
| **Related** | [PR 2 Connect onboarding](./pr-2-stripe-connect-onboarding.md), [Payment PR plan](./mediloop-payment-reimbursement-compliance-pr-plan.md) |

## Goal

Harden Stripe/payment production setup **before** marketplace transfers, pharmacy payout splitting, or doctor consultation payouts.

## What changed

### Lazy Stripe initialization

Stripe SDK clients are no longer constructed at module import time:

- `stripeSdkClient.ts` — shared lazy `getStripeSdk()`
- `stripeService.ts` — subscription billing uses lazy SDK
- `connectOnboardingServiceFactory.ts` — lazy Connect service singleton
- `stripeConnectClient.ts` — lazy Connect API wrapper

**Result:** With all payment feature flags off and no `STRIPE_SECRET_KEY`, the API process can start normally.

### Feature-specific env validation

Flags (all default **off**):

| Flag | When enabled, requires |
|------|------------------------|
| `STRIPE_ORDER_PAYMENTS_ENABLED` | `STRIPE_SECRET_KEY`, `STRIPE_WEBHOOK_SECRET_ORDERS` |
| `STRIPE_SUBSCRIPTION_BILLING_ENABLED` | `STRIPE_SECRET_KEY`, `STRIPE_WEBHOOK_SECRET` |
| `STRIPE_CONNECT_ENABLED` | `STRIPE_SECRET_KEY`, `STRIPE_WEBHOOK_SECRET_CONNECT` |

Validation runs at startup via `logStripePaymentEnvValidation()` in `main.ts`:

- **Development / staging:** logs errors, does not exit
- **Production (`NODE_ENV=production`):** throws if any enabled feature is missing required secrets

### Subscription webhook hardening

`stripeService.constructWebhookEvent` no longer skips signature verification when `STRIPE_WEBHOOK_SECRET` is unset — it fails closed.

## Stripe webhook endpoint matrix

| Endpoint | Purpose | Stripe Dashboard event source | Signing secret env var |
|----------|---------|------------------------------|------------------------|
| `POST /api/webhooks/stripe/orders` | Prescription order checkout (`checkout.session.completed`, refunds, disputes) | Order payments webhook | `STRIPE_WEBHOOK_SECRET_ORDERS` |
| `POST /api/webhooks/stripe` | Pharmacy subscription lifecycle (queued to BullMQ worker) | Subscription billing webhook | `STRIPE_WEBHOOK_SECRET` |
| `POST /api/webhooks/stripe/connect` | Connect account onboarding sync (`account.updated`) | Connect webhook | `STRIPE_WEBHOOK_SECRET_CONNECT` |

All three paths are **pre-auth** (no JWT). Each verifies its own Stripe signing secret.

**Important:** Use **separate** webhook endpoints and secrets in Stripe Dashboard (ST-03). Do not reuse one secret across endpoints.

## Secrets mapping

| Env var | Used by |
|---------|---------|
| `STRIPE_SECRET_KEY` | All Stripe API calls when a feature is enabled |
| `STRIPE_WEBHOOK_SECRET_ORDERS` | Order payment webhook verification |
| `STRIPE_WEBHOOK_SECRET` | Subscription webhook verification |
| `STRIPE_WEBHOOK_SECRET_CONNECT` | Connect webhook verification |
| `STRIPE_PUBLISHABLE_KEY` | Dashboard checkout (frontend) |
| `STRIPE_PHARMACY_PRICE_ID` | Pharmacy subscription checkout SKU |

## Local Stripe CLI commands

Forward webhooks to local backend (run each in a separate terminal with matching secret from `stripe listen` output):

```bash
# Order payments
stripe listen --forward-to localhost:8000/api/webhooks/stripe/orders

# Subscription billing
stripe listen --forward-to localhost:8000/api/webhooks/stripe

# Connect onboarding
stripe listen --events account.updated --forward-to localhost:8000/api/webhooks/stripe/connect
```

Set the printed `whsec_…` values in `.env.development`:

```env
STRIPE_SECRET_KEY=sk_test_…
STRIPE_WEBHOOK_SECRET_ORDERS=whsec_…
STRIPE_WEBHOOK_SECRET=whsec_…
STRIPE_WEBHOOK_SECRET_CONNECT=whsec_…
```

Enable only the features you are testing:

```env
STRIPE_ORDER_PAYMENTS_ENABLED=1
STRIPE_SUBSCRIPTION_BILLING_ENABLED=0
STRIPE_CONNECT_ENABLED=1
```

## Staging smoke-test runbook

1. **Apply migrations** through 134 (`stripe_connect_accounts`) if Connect is in scope.
2. **Set env** on staging:
   - `STRIPE_SECRET_KEY` (test or live key per environment policy)
   - Feature flags for rails under test
   - Matching webhook secrets registered in Stripe Dashboard pointing to staging URLs
3. **Start API** — confirm log line `[StripeEnv] Payment feature env validation passed` or fix reported `*_required` errors.
4. **Order payments** (if enabled):
   - Create prescription order checkout as patient
   - Confirm `POST /api/webhooks/stripe/orders` receives signed event
   - Verify ledger / order status transition
5. **Connect** (if enabled):
   - Professional opens Profile → Payout setup
   - `POST /api/billing/connect/onboarding-link` returns Stripe URL
   - Complete Express onboarding in Stripe test mode
   - `POST /api/billing/connect/sync` or webhook updates status to `ready_for_payouts`
   - Confirm audit events `stripe_connect.*` in `audit_events`
6. **Negative checks:**
   - Patient cannot access `/api/billing/connect/*`
   - With `STRIPE_CONNECT_ENABLED=false`, `/sync` returns 503 `stripe_connect_disabled`
   - No IBAN/bank fields in API responses or DB
7. **Reconciliation** (optional): run admin reconciliation report (PR 7) — read-only sanity check.

## Explicit non-goals (PR 11)

- No Stripe transfers, payouts, application fees, or destination charges
- No marketplace or pharmacy order payment split changes
- No CNS / Rail B reimbursement changes

## Next

After PR 11 is merged and staging smoke tests pass, choose the next settlement PR:

- Marketplace payout splitting
- Pharmacy payout splitting
- Doctor consultation payouts

Each should gate on `ready_for_payouts` Connect status and PR 7 reconciliation visibility.
