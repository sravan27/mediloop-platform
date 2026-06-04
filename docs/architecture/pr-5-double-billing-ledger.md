# PR 5 — Double-billing ledger

| Field | Value |
|-------|--------|
| **Status** | Implemented |
| **Related** | [Payment PR plan](./mediloop-payment-reimbursement-compliance-pr-plan.md), [PR 4 adapter skeleton](./pr-4-reimbursement-adapter-skeleton.md) |

## Goal

Prevent charging the patient the full order total on Stripe **and** submitting a full CNS claim for the same order.

## Rule

Per order at lock-for-payment:

`stripe_patient_amount + cns_claimed_amount <= total_amount`

Violations reject checkout with `409 double_billing_blocked` and audit `payment.double_billing_blocked`.

## Table

`payment_reimbursement_ledger` (migration 131) — one row per lock-for-payment attempt with split amounts and optional `claim_reference`.

## Wiring

- `orderPaymentService.lockForPayment` calls `assertNoDoubleBilling` after PR4 eligibility/co-pay resolution, **before** Stripe.
- Ledger row inserted in the same DB transaction as `payment_provider_records` (`status: checkout_pending`).

## Default behavior (PR4 flag off)

Full patient Stripe amount, `cns_claimed_amount = 0` — guard passes; ledger still records the split for audit/reconciliation.

## Next

PR 6 — update ledger on refund/chargeback/claim status changes. See [PR 6 doc](./pr-6-refunds-chargebacks-claim-correction.md).

## Payment renew / orphan sessions

Each successful `lockForPayment` inserts a new `checkout_pending` ledger row. Idempotent re-lock (order already `awaiting_payment` with an open session) does **not** create a second row. If the DB transaction fails after Stripe session creation, the session may be orphaned — reconcile via `payment_provider_records` and Stripe dashboard; webhooks will not mark the order paid without a matching open record.
