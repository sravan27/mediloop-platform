# PR 6 — Refunds, chargebacks & claim correction

| Field | Value |
|-------|--------|
| **Status** | Implemented |
| **Related** | [Payment PR plan](./mediloop-payment-reimbursement-compliance-pr-plan.md), [PR 5 double-billing ledger](./pr-5-double-billing-ledger.md) |

## Goal

Safe payment + reimbursement lifecycle after checkout, without silently double-charging patients or corrupting stock/payment state.

**Out of scope for PR 6:** live CNS/eSanté HTTP calls, real CNS claim submission, Stripe Connect payouts. Luxembourg reimbursement remains disabled by default (`LUXEMBOURG_REIMBURSEMENT_ENABLED=false`).

## Ledger statuses

`payment_reimbursement_ledger.status` (migration 132):

| Status | Meaning |
|--------|---------|
| `checkout_pending` | Lock-for-payment row created; Stripe session open |
| `payment_paid` | Patient co-pay captured |
| `payment_failed` | Card / PI failure while awaiting payment |
| `payment_expired` | Checkout session expired |
| `payment_refunded` | Refund recorded before fulfillment progressed |
| `chargeback_open` | Stripe dispute opened |
| `claim_pending` | CNS claim submitted (future) |
| `claim_accepted` | CNS accepted full claim (future) |
| `claim_rejected` | CNS rejected (stub → manual review) |
| `claim_partially_accepted` | Partial CNS acceptance (stub → manual review) |
| `claim_cancelled` | Claim withdrawn |
| `claim_corrected` | Corrected claim resubmitted (future) |
| `manual_review_required` | Operator must decide next step |

PR 5 values `checkout_paid` / `claim_submitted` / `cancelled` are migrated to `payment_paid` / `claim_pending` / `claim_cancelled`.

## Lifecycle state diagram

```mermaid
stateDiagram-v2
  [*] --> checkout_pending: lockForPayment
  checkout_pending --> payment_paid: checkout.session.completed
  checkout_pending --> payment_expired: checkout.session.expired
  checkout_pending --> payment_failed: payment_intent.payment_failed
  payment_paid --> payment_refunded: charge.refunded (pre-fulfillment)
  payment_paid --> manual_review_required: refund after preparing+
  payment_paid --> chargeback_open: charge.dispute.created
  payment_paid --> claim_pending: markClaimPending (future)
  claim_pending --> claim_accepted: markClaimAccepted (future)
  claim_pending --> manual_review_required: claim rejected / partial / CNS down
  chargeback_open --> manual_review_required: always (audit)
  manual_review_required --> [*]: operator resolution (future PR)
```

## Automated vs manual review

| Event | Automated | Manual review |
|-------|-----------|---------------|
| Checkout paid | Stock finalize, order → paid, ledger `payment_paid` | — |
| Checkout expired / payment failed | Release reservation, ledger `payment_expired` / `payment_failed` | — |
| Refund before fulfillment | Ledger `payment_refunded`, payment record → refunded | — |
| Refund after preparing/delivery started | Ledger `manual_review_required` | Restock, patient contact, CNS correction |
| Chargeback | Ledger `chargeback_open` + manual review audit | Clinical/dispense state unchanged |
| CNS claim rejected (co-pay already paid) | Ledger `manual_review_required` | **No automatic Stripe re-charge** for CNS portion |
| CNS partial acceptance | Ledger `claim_partially_accepted` → `manual_review_required` | Finance + ops |
| CNS unavailable | `claim_pending` or `manual_review_required` (context) | Retry / co-pay-only policy |

## Refund & chargeback rules

1. Webhook handlers remain idempotent via `stripe_webhook_events` + guarded payment record updates.
2. Refunds do **not** automatically restock when the order has moved past `paid`.
3. Chargebacks do **not** silently reverse dispense or delivery state.
4. No Stripe Connect payout logic in this PR.

## Future CNS claim correction (stubs only)

`PaymentReimbursementLifecycleService` exposes internal methods for future workers:

- `markClaimPending`, `markClaimAccepted`, `markClaimRejected`
- `markClaimPartiallyAccepted`, `markClaimCancelled`
- `markCnsUnavailable`, `markManualReviewRequired`

**Hard rule:** failed or partial CNS outcomes route to `manual_review_required` first. The platform must not automatically charge the patient for the previously CNS-covered portion.

## Stripe webhook wiring

| Stripe event | Ledger transition |
|--------------|-------------------|
| `checkout.session.completed` | `payment_paid` |
| `checkout.session.expired` | `payment_expired` |
| `payment_intent.payment_failed` | `payment_failed` |
| `payment_intent.canceled` | `payment_failed` (awaiting payment) or refund path (post-paid) |
| `charge.refunded` | `payment_refunded` or `manual_review_required` |
| `charge.dispute.created` | `chargeback_open` |

## Audit events

- `payment.lifecycle.updated`
- `payment.refund.recorded`
- `payment.chargeback.opened`
- `reimbursement.claim.pending`
- `reimbursement.claim.accepted`
- `reimbursement.claim.rejected`
- `reimbursement.claim.partially_accepted`
- `reimbursement.claim.cancelled`
- `reimbursement.manual_review_required`

## Payment renew / orphan Stripe session (PR 5 follow-up)

When `lockForPayment` is retried after expiry, a **new** ledger row is created (`checkout_pending`) for the new session. Prior rows remain for audit. Orphan Stripe sessions (tx failed after session creation) are logged at lock time; operators reconcile via `payment_provider_records` + `stripe_webhook_events` — no automatic patient charge on orphan sessions.

## Next

PR 7 — Stripe vs CNS reconciliation reports and manual review queue UI.
