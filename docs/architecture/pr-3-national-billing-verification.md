# PR 3 — National billing verification (hardening)

| Field | Value |
|-------|--------|
| **Status** | Active guards + docs |
| **Related** | [Payment PR plan](./mediloop-payment-reimbursement-compliance-pr-plan.md), [Payment matrix](./payment-and-national-reimbursement-matrix.md) |

## Identity vs provider-link verification

These are **different** checks and must not be conflated in UI, runbooks, or ops procedures.

| Check | What it proves | Examples in Mediloop |
|-------|----------------|----------------------|
| **LuxTrust / eSanté professional identity** | The logged-in user is a qualified Luxembourg professional | Login, prescription attestation OAuth, qualification uploads |
| **CNS provider-link verification** | The tenant’s `national_provider_id` / `national_establishment_id` is valid and active in **CNS / eSanté registry** (or another legally approved official channel) | National billing settings, `national_provider_links` |

LuxTrust proving professional identity does **not** automatically prove CNS provider enrollment or that submitted national IDs are active in the CNS registry.

## Production `linked` status

In production, `national_link_status = linked` is allowed only when `verification_source` is one of:

- `cns_registry_api`
- `esante_registry_api`
- `approved_official_channel`

## Sandbox / UAT only (never production)

- `manual_admin` — superadmin `POST /api/national-billing/admin/verify`
- `fixture` — automated tests
- `disabled_adapter` — placeholder while CNS registry API is not wired (`DisabledLuxembourgNationalVerifier`)

Manual admin verification:

- **Never** permitted when `NODE_ENV` is `production` / `prod` (even if `NATIONAL_BILLING_MANUAL_VERIFY_ALLOWED=1`).
- In non-production, requires `NATIONAL_BILLING_MANUAL_VERIFY_ALLOWED=1`.
- Every attempt is audited as `national_provider.manual_verify_attempted` with `allowed` or `blocked`.

## UI copy

Do not use marketing phrases such as “Connected to CNS” unless registry/API verification has succeeded. Approved labels live in `apps/dashboard/src/lib/nationalBillingCopy.ts` (e.g. “CNS profile linked”, “CNS linking pending”).

## Next integration step

Replace `DisabledLuxembourgNationalVerifier` with a registry adapter that sets `verification_source: cns_registry_api` (or `esante_registry_api`) only after an official API response confirms the provider.
