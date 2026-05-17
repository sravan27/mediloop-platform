# Track A — P0: Supplier tenant & role foundation

| Field | Value |
|-------|--------|
| **Status** | Implemented (this branch) |
| **Parent RFC** | [supplier-provider-portal-architecture.md](./supplier-provider-portal-architecture.md) |
| **Scope** | B2B wholesaler foundation only — no marketplace, catalog upload, supplier APIs, or pharmacy flow changes |

---

## 1. Design decisions (locked for P0)

| Question | Decision |
|----------|----------|
| Tenant storage | **Reuse `public.tenants`** with `tenant_type = 'supplier'` |
| Supplier profile | **`supplier_tenants`** extension table (`tenant_id` PK → `tenants.id`) |
| Staff membership | **Reuse `public.user_tenants`** (`role` = `supplier_admin` \| `supplier_staff`) |
| Global login role | Same strings on `auth.users.role` when supplier-only users are added (P2 signup) |
| Capability source | **Membership role** (`user_tenants.role`) preferred; falls back to `auth.users.role` |
| `supplier_orders.supplier_id` | **No FK in P0** — nullable UUID unchanged; FK in P1 after backfill |
| Catalog manage | **Deferred** — not in P0 capability set |
| Supplier HTTP APIs | **Deferred** — P1+ |
| Frontend portal | **None** |

---

## 2. Exact schema (`migration_088`)

### 2.1 `public.tenants`

No new column. Document allowed value:

- `tenant_type`: existing values + **`supplier`**

### 2.2 `supplier_tenants` (1:1 profile)

```sql
CREATE TABLE supplier_tenants (
  tenant_id        UUID PRIMARY KEY REFERENCES public.tenants(id) ON DELETE CASCADE,
  legal_name       TEXT NOT NULL,
  trading_name     TEXT NULL,
  status           TEXT NOT NULL DEFAULT 'pending'
                   CHECK (status IN ('pending', 'active', 'suspended')),
  created_at       TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at       TIMESTAMPTZ NOT NULL DEFAULT now()
);
```

| Column | Purpose |
|--------|---------|
| `tenant_id` | Same id as workspace tenant (not a second tenant row) |
| `legal_name` | Invoicing / B2B display |
| `trading_name` | Optional short name for pharmacy UI |
| `status` | Mediloop onboarding gate before supplier staff can operate |

**Invariant:** Row exists ⇒ `tenants.tenant_type = 'supplier'` (enforced by application on create; optional DB trigger later).

### 2.3 `pharmacy_supplier_relationships`

```sql
CREATE TABLE pharmacy_supplier_relationships (
  pharmacy_tenant_id   UUID NOT NULL REFERENCES public.tenants(id) ON DELETE CASCADE,
  supplier_tenant_id   UUID NOT NULL REFERENCES supplier_tenants(tenant_id) ON DELETE CASCADE,
  status               TEXT NOT NULL DEFAULT 'pending'
                       CHECK (status IN ('pending', 'active', 'suspended')),
  buyer_account_code   TEXT NULL,
  requested_by_user_id UUID NULL REFERENCES auth.users(id) ON DELETE SET NULL,
  approved_by_user_id  UUID NULL REFERENCES auth.users(id) ON DELETE SET NULL,
  requested_at         TIMESTAMPTZ NOT NULL DEFAULT now(),
  approved_at          TIMESTAMPTZ NULL,
  suspended_at         TIMESTAMPTZ NULL,
  created_at           TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at           TIMESTAMPTZ NOT NULL DEFAULT now(),
  PRIMARY KEY (pharmacy_tenant_id, supplier_tenant_id)
);
```

| Status | Meaning |
|--------|---------|
| `pending` | Pharmacy requested link; supplier/Mediloop not yet approved |
| `active` | B2B trading allowed (future catalogue + PO visibility) |
| `suspended` | Block new POs; existing orders handled per policy (TBD) |

### 2.4 Explicitly **not** in P0

- `b2b_supplier_products`
- `supplier_orders` FK on `supplier_id`
- `supplier_order_shipments`
- Commission tables
- Audit purposes for supplier writes (P1 — hooks ready via existing `clinical_audit_logs` pattern)

---

## 3. Role & capability model

### 3.1 Membership roles (`user_tenants.role`)

| Role | Description |
|------|-------------|
| `supplier_admin` | Full P0 supplier capabilities for tenant |
| `supplier_staff` | Operational read/fulfil; no future pricing/catalog manage |

### 3.2 P0 capabilities

| Capability | supplier_admin | supplier_staff | Notes |
|------------|:--------------:|:--------------:|-------|
| `supplier.orders.read` | ✓ | ✓ | Sanitized B2B PO view (P1 API) |
| `supplier.orders.fulfil` | ✓ | ✓ | Ack/ship (P1 API) |
| `supplier.catalog.read` | ✓ | ✓ | Placeholder until catalogue exists |
| `supplier.catalog.manage` | — | — | **P4** |

**Out of scope:** `pharmacy.*`, `mediloop.*`, `provider.*` on supplier actors.

### 3.3 Authorization module

- `backend/modules/supplier/authorization/supplierCapabilities.ts`
- `backend/modules/supplier/authorization/supplierAuthorization.ts`

`requireSupplierCapability(actor, cap)`:

1. Active workspace (`tenantId`, `membershipId`)
2. Role is `supplier_admin` or `supplier_staff` (membership or global)
3. Tenant has `supplier_tenants` row with `status = 'active'` (for mutating ops in future; read may allow `pending` in P1 — P0 tests matrix only)
4. Capability granted

**P0:** No HTTP routes call this yet; pharmacy supplier routes unchanged.

### 3.4 Data exposure rules (for P1 DTOs)

Supplier order views **must not** include: `patient_id`, `prescription_id`, diagnosis, adherence, Rx/delivery QR, `pharmacy_order` ids.

**May** include: PO id, line SKU/qty, pharmacy **legal name** or `buyer_account_code`, ship-to pharmacy depot (not patient address).

---

## 4. Code layout (P0)

```
backend/modules/supplier/
  authorization/
    supplierCapabilities.ts
    supplierAuthorization.ts
  types/
    supplier.ts
    supplierActor.ts
  repositories/
    supplierTenantRepository.ts
    pharmacySupplierRelationshipRepository.ts
backend/migrations/migration_088_supplier_tenant_foundation.sql
tests/backend/supplier/
  supplierCapabilities.test.ts
  supplierTenantRepository.test.ts   # optional if DB-less mocks only
```

---

## 5. Minimal test plan

| Test | Type | Asserts |
|------|------|---------|
| `supplierCapabilities.test.ts` | Unit | Role → capability matrix |
| `supplierAuthorization.test.ts` | Unit | `requireSupplierCapability` allow/deny; pharmacy role blocked |
| `supplierTenantRepository.test.ts` | Unit + optional DB | CRUD mapping (mock querier) |
| `pharmacySupplierRelationshipRepository.test.ts` | Unit | Status filters |
| Regression | Existing | `pharmacySupplierSubmitReceive.test.ts` unchanged |
| Future P1 | Integration | Supplier API returns no forbidden PHI keys |

---

## 6. PR sequence after P0

| PR | Content |
|----|---------|
| **P0** | Schema + types + capabilities + repositories |
| **P1** | [supplier-track-a-p1.md](./supplier-track-a-p1.md) — provisioning, context, sanitized read API |
| **P2** | Supplier auth signup / invite + active context for `tenant_type=supplier` |
| **P3** | `GET /api/supplier/orders` (sanitized) |
| **P4** | `b2b_supplier_products` + `supplier.catalog.manage` |

---

## 7. Provisioning (manual until P1)

```sql
-- Illustrative operator script (not automated in P0)
INSERT INTO tenants (id, name, ..., tenant_type) VALUES (..., 'supplier');
INSERT INTO supplier_tenants (tenant_id, legal_name, status) VALUES (..., 'Acme Wholesale', 'active');
INSERT INTO user_tenants (user_id, tenant_id, role, status, ...) VALUES (..., 'supplier_admin', 'active', ...);
```

---

## 8. Open questions (unchanged from RFC)

1. Show pharmacy legal name vs opaque `buyer_account_code` to supplier?
2. Block `supplier.orders.fulfil` until relationship is `active`?
3. Single user in both pharmacy and supplier tenants — context switch only?
