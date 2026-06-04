# PR 2 — Professional Stripe Connect onboarding

| Field | Value |
|-------|--------|
| **Status** | Implemented |
| **Related** | [Payment PR plan](./mediloop-payment-reimbursement-compliance-pr-plan.md), [PR 7 reconciliation](./pr-7-stripe-cns-reconciliation.md) |

## Goal

Prepare pharmacies, doctors/cabinets, suppliers, and delivery partners to receive **Rail A (private Stripe) payouts** later — without Mediloop collecting bank details.

## Rail A vs Rail B

| Rail | Purpose | PR 2 scope |
|------|---------|------------|
| **Rail A — Stripe Connect** | Patient co-pay, delivery fees, private services | Onboarding + status sync only |
| **Rail B — CNS reimbursement** | National insurer claims | **Not in PR 2** — use National billing (PR 3) |

Connect onboarding **does not** replace CNS provider linking, **does not** pay CNS-covered amounts, and **does not** implement transfers or payout splitting.

## Feature flag

`STRIPE_CONNECT_ENABLED=false` by default. When disabled:

- `GET /api/billing/connect/status` still works (returns `connectEnabled: false`)
- `POST /api/billing/connect/onboarding-link` and `/sync` return `503 stripe_connect_disabled`

## Storage

Table `stripe_connect_accounts` (migration 134) — one row per professional **tenant**:

- `stripe_connect_account_id`
- `onboarding_status` — `not_started` | `pending_verification` | `action_required` | `ready_for_payouts` | `suspended`
- `charges_enabled`, `payouts_enabled`
- `requirements_currently_due` (JSON array of Stripe requirement keys — **not** bank numbers)
- `last_connect_sync_at`
- `jurisdiction`, `connect_account_type`

Mediloop stores **no IBAN**, account numbers, or payout bank payloads.

## API

| Method | Path | Access |
|--------|------|--------|
| GET | `/api/billing/connect/status` | Professional workspace owner + superadmin |
| POST | `/api/billing/connect/onboarding-link` | Same (creates/reuses Connect account + Account Link) |
| POST | `/api/billing/connect/sync` | Same (poll Stripe account status) |

Webhook (optional): `POST /api/webhooks/stripe/connect` — `account.updated` → sync status.

Secret: `STRIPE_WEBHOOK_SECRET_CONNECT` (separate from subscription/order webhooks).

## UI

Profile → **Payout setup** tab (doctor / pharmacist / pharmacy owner) or **Settings → Payout setup** in supplier and delivery portals:

- Status labels: Not started, Pending verification, Action required, Ready for payouts, Suspended
- Buttons: Start payout setup / Continue setup / Refresh status
- Copy emphasizes Stripe collects verification data; no IBAN form in Mediloop

## Audit events

- `stripe_connect.onboarding_started`
- `stripe_connect.status_synced`
- `stripe_connect.action_required`
- `stripe_connect.ready_for_payouts`
- `stripe_connect.suspended`

## Explicit non-goals (PR 2)

- No Mediloop IBAN form
- No professional bank detail storage
- No Stripe transfers or payout execution
- No marketplace settlement splitting
- No pharmacy order payment split changes
- No CNS/eSanté API calls

## Next

Future PRs can gate marketplace settlement on `ready_for_payouts` and implement transfer logic after finance reconciliation (PR 7) is operational.
