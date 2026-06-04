# PR 7 — Stripe vs CNS reconciliation

| Field | Value |
|-------|--------|
| **Status** | Implemented |
| **Related** | [Payment PR plan](./mediloop-payment-reimbursement-compliance-pr-plan.md), [PR 5 ledger](./pr-5-double-billing-ledger.md), [PR 6 lifecycle](./pr-6-refunds-chargebacks-claim-correction.md) |

## Goal

Finance-ready **read-only** reporting over Stripe payments, reimbursement ledger, refunds, chargebacks, and future CNS claim amounts — before Luxembourg production scale.

**Out of scope:** live CNS/eSanté HTTP, Stripe Connect payouts, mutating payment/order state from reconciliation endpoints.

## Data source

SQL view `payment_reconciliation_report_v` (migration 133) joins:

- Latest `payment_reimbursement_ledger` row per order
- Latest `payment_provider_records` row per order
- `pharmacy_orders` for tenant / patient / order status

No Stripe or CNS API calls — local DB records only.

## API (read-only)

| Method | Path | Access |
|--------|------|--------|
| GET | `/api/admin/reconciliation/report` | Platform or pharmacy tenant |
| GET | `/api/admin/reconciliation/manual-review-queue` | Same (`manual_review_required` rows) |
| GET | `/api/admin/reconciliation/unresolved` | Same (unresolved differences only) |
| GET | `/api/admin/reconciliation/snapshots` | Platform only (daily aggregates) |

### Query filters

- `from` / `to` — ledger `updated_at` range (ISO timestamps)
- `pharmacyTenantId` — tenant filter (platform only; pharmacy users auto-scoped)
- `status` / `ledgerStatus` — exact ledger status
- `manualReviewOnly` / `manual_review_only`
- `unresolvedOnly` / `unresolved_only`
- `limit` (max 500), `offset`

### Access control

| Role | Scope |
|------|--------|
| `superadmin`, `billing_admin` | All tenants |
| `pharmacy_owner`, `pharmacist`, `pharmacy_manager` | Active workspace tenant only |
| `patient` | **Denied** |

## Unresolved differences

Flagged when any of:

- Ledger `manual_review_required`, `chargeback_open`, `claim_rejected`, `claim_partially_accepted`, `claim_cancelled`
- Payment record `succeeded` but ledger not in a paid/claim-pending state
- `stripe_patient_amount + cns_claimed_amount ≠ total_amount` on settlement-complete ledger statuses
- Refund on provider record without matching ledger status, or refund after fulfillment without manual review

Each row includes `differenceCodes[]` for finance triage.

## Daily snapshot

Optional cron at **02:00 UTC** (`RECONCILIATION_SNAPSHOT_DISABLED=1` to disable) writes aggregate counts to `payment_reconciliation_daily_snapshots`. Row-level detail remains in the view.

## Next

PR 2 — Professional Stripe Connect onboarding (payout setup after internal finance visibility exists).
