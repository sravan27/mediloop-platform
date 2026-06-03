# PR 4 — Reimbursement eligibility adapter skeleton

| Field | Value |
|-------|--------|
| **Status** | Implemented (no live CNS) |
| **Related** | [Payment PR plan](./mediloop-payment-reimbursement-compliance-pr-plan.md), [Payment matrix](./payment-and-national-reimbursement-matrix.md), [Compliance checklist](../compliance/payment-health-data-checklist.md) |

## Scope

- Adapter port: `backend/modules/integrations/reimbursement/`
- `DisabledLuxembourgReimbursementAdapter` → `status: not_configured`, `coveredAmount: 0`, `patientDueAmount: totalAmount`
- Feature flag `LUXEMBOURG_REIMBURSEMENT_ENABLED` — **off by default** (unset = false)
- Production gate: `reimbursementComplianceGate.ts` — live LU reimbursement blocked unless `PAYMENT_HEALTH_COMPLIANCE_REVIEWED=1`
- Hook in `orderPaymentService.lockForPayment` — evaluates eligibility; **Stripe amount unchanged** until a live adapter returns `eligible` / `partially_eligible` with flag + gate
- Catalog `reimbursement_rate` remains **informational only** (`reimbursementRateIsInformationalOnly()`)

## Not in PR 4

- Live CNS / eSanté HTTP calls
- Claim submission
- Double-billing ledger (PR 5)
- Stripe Connect payouts (PR 2)

## Next

**PR 5 — Double-Billing Ledger** before enabling co-pay checkout against real CNS responses.
