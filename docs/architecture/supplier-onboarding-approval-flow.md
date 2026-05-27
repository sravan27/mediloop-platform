# Supplier Onboarding Approval Flow

## Purpose

This flow ensures supplier/provider onboarding is controlled by superadmin approval before any operational supplier tenant is provisioned.

## Source of truth split

- **Website/Supabase**: public intake and lead capture only.
- **Neon/backend**: operational supplier onboarding state machine and tenant provisioning.
- **Dashboard**: superadmin review, approval, and explicit tenant creation.

## Workflow

1. Supplier submits intake to `POST /api/supplier-applications`.
2. Backend stores a `supplier_applications` row with status `submitted`.
3. Superadmin reviews in dashboard list/detail pages.
4. Superadmin transitions status (`under_review`, `needs_more_info`, `approved`, `rejected`).
5. Only after `approved`, superadmin can call `create-tenant`.
6. Backend creates supplier tenant (`public.tenants` with `tenant_type = supplier`), tenant schema, and supplier profile.
7. If contact user exists, create `supplier_admin` membership; otherwise store pending invite email.

## Guardrails

- No tenant is created during initial submission.
- Superadmin-only review and tenant creation endpoints.
- Duplicate active applications are blocked for same company/email pair.
- Email and country are validated on intake.
- Review and tenant-creation actions are audited.

## Tenant provisioning conventions (verified)

`create-tenant` follows the same pattern as `backend/scripts/provision-supplier-tenant.ts`:

- `public.tenants`: sets `name`, `schema`, `domain`, `is_active`, `tenant_type = supplier` (no separate `tenants.status` column in Neon migrations).
- `tenant_type = supplier` matches Track A foundation (`migration_088`).
- `supplier_tenants` profile row is created with `status = pending`.
- `user_tenants` membership uses `supplier_admin` with `status = active` when the contact user already exists; `auth.users.role` is synced to `supplier_admin`.
- No `user_tenants_role_check` exists in backend migrations; supplier roles are enforced in application code (see `supplier-track-a-p0-foundation.md`).
- Idempotency: application row stores `created_supplier_tenant_id` before provisioning; retries reuse the same tenant id and skip existing tenant/profile/membership rows.

## Future integration

The website supplier registration form can later post into this backend flow (directly or via Supabase relay), while keeping Neon as operational source of truth.

Future phases (out of scope here):

- Supplier dashboard onboarding UX
- Supplier catalog upload and management
- Pharmacy-to-supplier ordering workflows
- Financial settlement and commission features
