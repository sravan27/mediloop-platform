# Track A — P1: Provisioning, context, sanitized order reads

| Field | Value |
|-------|--------|
| **Status** | Implemented on `feat/pharmacy/supplier-track-a-p1` |
| **Depends on** | P0 (`migration_088`, supplier module) |

## Delivered

### Provisioning

`deno task provision-supplier-tenant` — idempotent operator script:

- Creates `public.tenants` with `tenant_type = supplier` (or reuses `--tenant-id`)
- Creates `supplier_tenants` profile (no duplicate if exists)
- Creates `user_tenants` membership (`supplier_admin` | `supplier_staff`)
- Optional `--activate` sets profile `status = active`
- Validates email / UUID / role; logs summary only

### Active context

`activeContextMiddleware` blocks non-`active` supplier workspaces when `tenant_type = supplier`.

Supplier routes require `activeContext.tenantRole` ∈ `supplier_admin`, `supplier_staff`.

### API (read-only)

| Method | Route | Capability |
|--------|-------|------------|
| GET | `/api/supplier/orders` | `supplier.orders.read` |
| GET | `/api/supplier/orders/:orderId` | `supplier.orders.read` |

- Scoped to `supplier_id = active supplier tenant`
- Excludes `draft` orders (pharmacy-only until submitted)
- Sanitized DTO — no PHI, notes, or pharmacy internal ids

### Migration 089

- Index on `supplier_orders(supplier_id, status, created_at)`
- FK `supplier_orders.supplier_id` → `supplier_tenants(tenant_id)` **NOT VALID** (safe for NULL/unbackfilled rows)

## Out of scope (P2+)

- Fulfil / ship writes
- Catalog upload
- Frontend portal
