**Backlog ID:** PAY-LEGACY-WH-01\
**Priority:** Low\
**Source:** PR 11 payment production readiness pre-merge review\
**Docs:**
[`docs/backlog/ticket-remove-legacy-unsigned-stripe-webhook-route.md`](https://github.com/sbenou/mediloop-platform/blob/main/docs/backlog/ticket-remove-legacy-unsigned-stripe-webhook-route.md)

## Summary

Remove dead legacy Stripe webhook code in
`backend/modules/payments/routes/payments.ts` that still allows an **unsigned**
webhook fallback (`JSON.parse(body)` when `STRIPE_WEBHOOK_SECRET` is unset).

**Implementation note:** the cleanup deletes
`backend/modules/payments/routes/payments.ts` after verifying the router is
unmounted and unused. Regression coverage now documents that all mounted backend
Stripe webhooks reject missing or invalid signatures.

**Not a production blocker** — `POST /api/stripe-webhook` is **not mounted** in
`main.ts`. Mounted webhooks already require signature verification:

| Endpoint                            | Secret                          |
| ----------------------------------- | ------------------------------- |
| `POST /api/webhooks/stripe`         | `STRIPE_WEBHOOK_SECRET`         |
| `POST /api/webhooks/stripe/orders`  | `STRIPE_WEBHOOK_SECRET_ORDERS`  |
| `POST /api/webhooks/stripe/connect` | `STRIPE_WEBHOOK_SECRET_CONNECT` |

## Goals

- [x] Verify `payments.ts` router is unused (no imports, not mounted)
- [x] Confirm no tests/integrations depend on `/api/stripe-webhook`
- [x] Remove legacy route and unsigned fallback by deleting `payments.ts`
- [x] Regression test: all **mounted** Stripe webhooks reject missing/invalid
      signatures
- [x] Update payment docs

## Acceptance criteria

- No backend route accepts Stripe webhooks without signature verification
- `payments.ts` unsigned fallback removed (or file deleted)
- Tests document mounted webhook endpoints as signature-required

## Non-goals

- Payout splitting / transfers / CNS Rail B
- Changing mounted webhook business logic

## Related (optional follow-up)

- `supabase/functions/stripe-webhook/index.ts` — same unsigned fallback pattern
  (legacy edge function)

## Estimate

~0.5–1 day
