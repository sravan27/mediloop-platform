# Ticket: Remove legacy unsigned Stripe webhook route

| Field        | Value                                                                                                                                  |
| ------------ | -------------------------------------------------------------------------------------------------------------------------------------- |
| **ID**       | PAY-LEGACY-WH-01                                                                                                                       |
| **Priority** | Low                                                                                                                                    |
| **Status**   | Implemented — legacy Oak route removed                                                                                                 |
| **Backlog**  | [docs/backlog/ticket-remove-legacy-unsigned-stripe-webhook-route.md](../backlog/ticket-remove-legacy-unsigned-stripe-webhook-route.md) |
| **GitHub**   | [#211](https://github.com/sbenou/mediloop-platform/issues/211)                                                                         |
| **Source**   | [PR 11 payment production readiness](../architecture/pr-11-payment-production-readiness.md) pre-merge review                           |
| **Reason**   | Not a production blocker (route unmounted), but dead payment/webhook code increases security risk and confusion                        |

## Context

PR 11 hardened mounted Stripe webhooks and added feature-flag env validation.
Review identified a **legacy** Oak route in
`backend/modules/payments/routes/payments.ts` that still implements an
**unsigned webhook fallback** when `STRIPE_WEBHOOK_SECRET` is unset:

```typescript
// payments.ts ~L271–284
if (webhookSecret) {
  event = stripe.webhooks.constructEvent(body, stripeSignature, webhookSecret);
} else {
  event = JSON.parse(body);
  console.warn("Webhook secret not set, proceeding with unverified event");
}
```

### Current production paths (verified)

These are mounted in `backend/main.ts` and **require** signature verification
(PR 11):

| Endpoint                            | Module                                                       | Secret env var                  |
| ----------------------------------- | ------------------------------------------------------------ | ------------------------------- |
| `POST /api/webhooks/stripe`         | `routes/webhooks.ts` → `stripeService.constructWebhookEvent` | `STRIPE_WEBHOOK_SECRET`         |
| `POST /api/webhooks/stripe/orders`  | `routes/stripeOrderWebhook.ts`                               | `STRIPE_WEBHOOK_SECRET_ORDERS`  |
| `POST /api/webhooks/stripe/connect` | `routes/stripeConnectWebhook.ts`                             | `STRIPE_WEBHOOK_SECRET_CONNECT` |

### Legacy path (not mounted)

| Endpoint                   | File                                          | Mounted in `main.ts`? |
| -------------------------- | --------------------------------------------- | --------------------- |
| `POST /api/stripe-webhook` | `backend/modules/payments/routes/payments.ts` | **No**                |

Repo search (`api/stripe-webhook`) finds **only** the definition in
`payments.ts` — no imports of this router in `main.ts` or other backend
entrypoints.

The default export `router` from `payments.ts` was **not** referenced anywhere
in the backend tree (grep: no `payments/routes/payments` imports), so the file
has been deleted.

### Cleanup verification

This follow-up deletes `backend/modules/payments/routes/payments.ts` and keeps
the mounted backend Stripe webhook surface limited to:

- `POST /api/webhooks/stripe`
- `POST /api/webhooks/stripe/orders`
- `POST /api/webhooks/stripe/connect`

`tests/backend/auth/preAuthRoutes.test.ts` now covers the three mounted
endpoints as pre-auth routes that still fail closed when the Stripe signature is
missing or invalid.

## Related code (out of scope unless expanded)

These are **not** the same file but share the same anti-pattern; consider a
separate ticket or sub-task if still deployed:

| Location                                     | Notes                                                                         |
| -------------------------------------------- | ----------------------------------------------------------------------------- |
| `supabase/functions/stripe-webhook/index.ts` | Same `JSON.parse` fallback when secret missing; legacy Supabase edge function |
| `docs/platform-async-jobs.md`                | Lists `stripe-webhook` under legacy functions                                 |

The Oak `payments.ts` file also defines other unmounted routes
(`/api/create-delivery-payment`, subscription session helpers). Removing the
whole file may be appropriate if the entire router is dead — verify during
implementation.

## Goals

1. **Verify unused** — Confirm `payments.ts` router is not mounted and no
   runtime path registers `/api/stripe-webhook`.
2. **Confirm no dependents** — Grep repo, CI, tests, Stripe Dashboard docs, and
   deployment configs for `api/stripe-webhook` or imports of
   `payments/routes/payments.ts`.
3. **Remove dead code** — Delete the legacy webhook handler and, if the full
   router is unused, remove `backend/modules/payments/routes/payments.ts` (or
   strip to zero and delete file).
4. **Remove unsigned fallback helpers** — Ensure no remaining `JSON.parse(body)`
   webhook paths in the **mounted** backend (subscription handler already
   fail-closed in PR 11).
5. **Regression test** — Add test(s) asserting all **mounted** Stripe webhook
   handlers reject missing/invalid signatures (extend `preAuthRoutes.test.ts`
   and/or per-route handler tests).
6. **Docs** — Update any references to `/api/stripe-webhook` or unsigned dev
   fallback; cross-link
   [PR 11 webhook matrix](../architecture/pr-11-payment-production-readiness.md).

## Suggested implementation checklist

- [x] `rg 'api/stripe-webhook|payments/routes/payments' --type-add 'ts:*' -g '!node_modules'`
- [x] Confirm mounted backend Stripe webhook paths are only
      `/api/webhooks/stripe*`
- [x] Delete `payments.ts`
- [x] Add test: mounted paths `/api/webhooks/stripe`, `/orders`, `/connect` →
      400 without valid signature
- [x] Run
      `deno test tests/backend/auth/preAuthRoutes.test.ts tests/backend/payments/stripeConnectWebhookRoutes.test.ts tests/backend/prescriptions/stripeOrderWebhookRoutes.test.ts`
- [x] Update ticket docs with removal state
- [ ] Optional follow-up: `supabase/functions/stripe-webhook` decommission

## Acceptance criteria

- No backend route accepts Stripe webhooks without signature verification.
- `payments.ts` unsigned fallback removed from repo (or file deleted).
- CI tests document the three mounted webhook endpoints as signature-required.
- No broken references in docs or tests.

## Non-goals

- Marketplace / pharmacy payout splitting
- New Stripe Connect or CNS/Rail B work
- Changing mounted webhook business logic beyond removal of dead paths

## Estimate

Small (0.5–1 day) — mostly verification, deletion, and a focused test/doc pass.
