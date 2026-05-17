# Supplier / Provider Portal — Architecture RFC

| Field | Value |
|-------|--------|
| **Status** | RFC — planning only (no implementation in this PR) |
| **Audience** | Product, backend, frontend, compliance |
| **Related** | [marketplace-architecture.md](./marketplace-architecture.md), [compliance-boundaries.md](./compliance-boundaries.md), [supplier-provider-compliance-boundaries.md](./supplier-provider-compliance-boundaries.md) |
| **Out of scope for this RFC** | Migrations, backend tables, API implementation, UI implementation |

---

## 1. Executive summary

Mediloop needs a **Supplier / Provider Portal** so wholesalers, brand partners, and marketplace sellers can operate **B2B** and **public marketplace** commercial flows without mixing them with **pharmacy prescription fulfilment** or **patient clinical data**.

Today the platform has:

- A mature **pharmacy-side B2B restock loop** (`supplier_orders`, reorder proposals, stock receive) with **no supplier login** and **no `suppliers` master entity**.
- A **website ecommerce module** with compliance guards and types, but **mock catalog**, **client-only cart**, and **placeholder** `seller-portal/` and `b2b/` folders.
- A **clinical medication catalog** (`medication_catalog`) and **FHIR MedicationRequest / MedicationDispense** mirrors, but **no FHIR Medication** mirror yet.

This RFC proposes **two portal tracks** under one governance model:

| Track | Primary users | Commercial model | Builds on |
|-------|---------------|------------------|-----------|
| **A — B2B wholesaler portal** | Approved suppliers + pharmacy buyers | `wholesale_resale_margin` (15–30%) | Existing `supplier_orders` pharmacy API |
| **B — Marketplace seller portal** | Partners, pharmacies-as-sellers, Mediloop resale | `marketplace_commission` (8–15%) | Website types + `marketplace_*` (greenfield) |

**Recommendation:** Implement **Track A** first (extends PR #66–#67 pharmacy buyer UX). **Track B** is a separate phase with distinct checkout, settlement, and listing approval.

---

## 2. Current state survey

### 2.1 Pharmacy B2B supplier orders (implemented)

| Artifact | Location | Notes |
|----------|----------|--------|
| Schema | `backend/migrations/migration_067_supplier_orders.sql` | `supplier_orders`, `supplier_order_items` |
| Reorder | `migration_068_reorder_proposals.sql`, `migration_087_stock_low_stock_alerts.sql` | Low stock → proposal → draft order |
| Status lifecycle | `backend/modules/prescriptions/types/statuses.ts` | `draft` → `submitted` → `partially_received` \| `received` \| `cancelled` |
| Service / routes | `pharmacySupplierService.ts`, `routes/pharmacySupplier.ts` | 8 endpoints under `/api/pharmacy/…` |
| Capabilities | `pharmacyCapabilities.ts` | `pharmacy.supplier_order.*`, `pharmacy.reorder_proposal.*` |
| Stock impact | `stock_movements` (`supplier_order_received`) | Receive bumps `pharmacy_stock_items` |
| Audit | `clinical_audit_logs` | Purposes: created, submitted, received |
| Dashboard | `PharmacySupplierOrdersPage`, `SupplierOrderDetailPanel` | Buyer-only UX |

**Gaps relevant to portal:**

- `supplier_orders.supplier_id` is optional UUID with **no FK** and no `suppliers` table.
- **No supplier auth**, tenant, or inverse APIs (supplier sees inbound POs).
- **No B2B catalogue** (`b2b_supplier_products` proposed in marketplace doc, not migrated).
- `cancelled` status exists in DB but **no cancel API**.
- `reorder_proposals.status = 'approved'` in CHECK is **unused** (approve → `ordered`).

### 2.2 Pharmacy private inventory (implemented)

| Artifact | Location |
|----------|----------|
| Stock | `migration_062_pharmacy_stock_items.sql`, `pharmacyStockService.ts` |
| Movements | `migration_063_stock_movements.sql` |
| Availability | `availabilityComputer.ts` (`under_order` from open supplier orders) |
| Dashboard | `PharmacyInventoryListPage` |

Links to `medication_catalog` codes (CIP13, etc.), not marketplace SKUs.

### 2.3 Ecommerce / marketplace module (partial)

| Artifact | Status |
|----------|--------|
| `docs/ecommerce/marketplace-architecture.md` | Three-domain model documented |
| `apps/website/src/modules/ecommerce/types/` | `ProductVisibility`, `CommissionModel`, `SellerType` |
| `apps/website/.../compliance/productGuards.ts` | Rx / B2B / private guards (frontend) |
| `migration_029_marketplace_catalog.sql` | Thin `catalog_products` (no regulation/visibility columns) |
| `GET /api/catalog/tree` | Public tree for dashboard; website still on **mock** catalog |
| Cart / checkout | `localStorage` cart; checkout **stub** |
| `seller-portal/`, `b2b/` READMEs | **Placeholders only** |

### 2.4 Medication catalog & FHIR (partial)

| Layer | Status |
|-------|--------|
| `medication_catalog` | Implemented (`migration_058`) |
| Prescription lookup | `internalCatalogAdapter.ts` |
| FHIR MedicationRequest / MedicationDispense | Implemented |
| FHIR Medication mirror | **Not implemented** (documented target) |
| BDPM / EMA / CNS import | **Planned** (comments in migration) |

### 2.5 Roles & tenants (no supplier role today)

| Concept | Reality |
|---------|---------|
| Login roles | `pharmacist`, `pharmacy_owner`, `doctor`, `patient`, `superadmin`, … |
| Tenant types | `pharmacy`, `doctor_cabinet`, `clinic`, `personal_health` |
| **Supplier** | Domain term on orders, **not** `auth.users.role` |
| **Partner** | Marketing page for pharmacists (`/become-partner`), not a portal role |
| Capabilities | Only **pharmacy.*** matrix exists (`pharmacyCapabilities.ts`) |

### 2.6 Patient prescription orders (separate vertical)

`pharmacy_orders` / preparation / Stripe payment / delivery QR — **must not** be conflated with B2B `supplier_orders` or marketplace checkout. Supplier portal RFC treats patient orders as **out of scope** except where a wholesaler fulfils **stock** that later supports dispense.

---

## 3. Problem statement

Pharmacies need to:

1. **Restock** from wholesalers with traceability (already started).
2. **Discover and buy** B2B catalogue lines (MOQ, packs, contracted pricing) — not built.
3. **Optionally** sell OTC/para-pharma on the public marketplace — mostly designed, not built.

Suppliers/providers need to:

1. Onboard as a **tenant** with staff.
2. Publish and maintain a **catalogue** (with Mediloop review for regulated lines).
3. See and **fulfil B2B orders** without patient PHI.
4. (Later) Manage **marketplace listings**, commissions, and payouts.

Mediloop operators need to:

1. Approve sellers and regulated products.
2. Enforce **domain separation** and audit.
3. Configure **commission / margin** rules per seller or SKU.

---

## 4. Proposed role model

Roles are **global** (`auth.users.role`) plus **tenant membership** (`user_tenants.role` on a supplier tenant). Portal access requires **both** the portal role and membership on the correct `tenant_type`.

### 4.1 Actor types

| Actor | Suggested `auth.users.role` | Tenant | Primary portal |
|-------|----------------------------|--------|----------------|
| **Pharmacy buyer** | `pharmacist`, `pharmacy_owner` | `pharmacy` | Dashboard pharmacy (existing) + B2B buyer views |
| **Supplier org** | `supplier_admin`, `supplier_staff` | `supplier` (new) | Supplier portal (Track A) |
| **Marketplace seller** | `provider_admin`, `provider_staff` | `marketplace_seller` or reuse `supplier` with seller profile | Seller portal (Track B) |
| **Mediloop operator** | `superadmin`, future `mediloop_compliance` | platform | Admin review / approve / audit |
| **Patient / public** | `patient` or anonymous | `personal_health` / none | Website marketplace (buyer) |

**Naming note:** Use **supplier** for B2B wholesaler tenants and **provider** / **seller** for marketplace partners when UX copy requires distinction. Internally prefer **`supplier_tenant`** vs **`seller_tenant`** to avoid overloading one table.

### 4.2 Membership roles (per supplier/seller tenant)

| Membership role | Capabilities (subset) |
|-----------------|------------------------|
| `supplier_admin` | All `supplier.*` for that tenant + user invites |
| `supplier_staff` | `supplier.catalog.read`, `supplier.orders.read`, `supplier.orders.fulfil` (configurable) |
| `provider_admin` | All `provider.*` / marketplace seller caps |
| `provider_staff` | Listing read, order fulfil, no pricing |

Pharmacy side keeps existing `pharmacist` / `pharmacy_owner` — **no new pharmacy role** required for MVP B2B buyer flows.

### 4.3 Mediloop internal operator

| Role | Purpose |
|------|---------|
| `superadmin` | Full platform (existing) |
| `mediloop_marketplace_reviewer` (future) | `mediloop.marketplace.review_product`, approve sellers |
| `mediloop_supplier_onboarding` (future) | KYC / contract / tenant provisioning |

Can be implemented initially as **superadmin + capability flags** before new roles are seeded.

---

## 5. Proposed capability model

Capabilities follow the existing `pharmacy.*` dot-notation pattern. Enforcement: route guard → `requireCapability(actor, cap)` → audit on regulated writes.

### 5.1 Supplier (B2B wholesaler) capabilities

| Capability | supplier_admin | supplier_staff | Description |
|------------|:--------------:|:--------------:|-------------|
| `supplier.catalog.read` | ✓ | ✓ | View own B2B catalogue |
| `supplier.catalog.manage` | ✓ | — | CRUD drafts, submit for review |
| `supplier.products.submit_for_review` | ✓ | ✓ | Push SKU to Mediloop review queue |
| `supplier.pricing.manage` | ✓ | — | Wholesale price, MOQ, pack size |
| `supplier.orders.read` | ✓ | ✓ | Inbound POs from pharmacies (sanitized) |
| `supplier.orders.fulfil` | ✓ | ✓ | Acknowledge, ship, partial ship |
| `supplier.commission.view` | ✓ | — | Read contracted margin / statements |
| `supplier.relationship.read` | ✓ | ✓ | Approved pharmacy buyers list |

### 5.2 Pharmacy buyer capabilities (extend existing)

| Capability | pharmacist | pharmacy_owner | Notes |
|------------|:----------:|:--------------:|-------|
| `pharmacy.supplier_order.read` | ✓ | ✓ | **Exists** |
| `pharmacy.supplier_order.create` | — | ✓ | **Exists** |
| `pharmacy.supplier_order.submit` | — | ✓ | **Exists** |
| `pharmacy.supplier_order.receive` | ✓ | ✓ | **Exists** |
| `pharmacy.b2b_catalog.read` | ✓ | ✓ | **New** — browse approved supplier catalogues |
| `pharmacy.supplier_relationship.request` | — | ✓ | **New** — request link to supplier |
| `pharmacy.marketplace.buy` | ✓ | ✓ | **New** — patient-facing cart (future) |

### 5.3 Mediloop platform capabilities

| Capability | Operator |
|------------|----------|
| `mediloop.marketplace.review_product` | Review regulated listing changes |
| `mediloop.marketplace.approve_seller` | Onboard seller tenant |
| `mediloop.supplier.approve_catalog` | Approve B2B SKU for pharmacy visibility |
| `mediloop.supplier.approve_pharmacy_link` | Approve pharmacy ↔ supplier relationship |
| `mediloop.commission.configure` | Override rates per seller/SKU |

### 5.4 Capability namespaces (summary)

```
pharmacy.*          → pharmacy tenant staff (existing + extensions)
supplier.*          → supplier tenant staff (new)
provider.*          → optional alias for marketplace seller if split from supplier.*
mediloop.*          → platform operators
```

**Rule:** Never grant `supplier.*` to pharmacy users or `pharmacy.*` stock/prescription caps to supplier users.

---

## 6. Three product domains (separation)

```mermaid
flowchart TB
  subgraph clinical [Clinical reference]
    MC[medication_catalog]
    FM[FHIR Medication mirror]
    MC --> FM
  end

  subgraph private [Pharmacy private inventory]
    PSI[pharmacy_stock_items]
    SO[supplier_orders B2B]
    PSI --> SO
  end

  subgraph b2b [B2B supplier catalogue]
    BSP[b2b_supplier_products]
    ST[supplier_tenant]
    BSP --> ST
    SO -.->|lines reference catalog SKU| BSP
  end

  subgraph public [Public marketplace]
    MP[marketplace_products]
    MS[marketplace_sellers]
    MO[marketplace_orders]
    MP --> MS
    MO --> MP
  end

  MC -.->|medication_catalog_id optional| BSP
  MC -.->|reference_only for Rx| MP
  PSI x---x MP
  BSP x---x MP
```

| Domain | `ProductVisibility` | Stock owner | Buyer | Checkout |
|--------|---------------------|-------------|-------|----------|
| Pharmacy private inventory | `private_pharmacy_inventory` | Pharmacy tenant | Staff only | Via Rx prep → dispense |
| B2B supplier catalogue | `b2b_supplier_catalogue` | Supplier / contracted | Approved pharmacy tenants | B2B PO → `supplier_orders` |
| Public marketplace | `public_marketplace` | Seller / Mediloop resale | Eligible patients/public | Cart → Stripe (future) |

**Hard rules:**

1. B2B catalogue rows **must not** appear in public catalog API without explicit `public_marketplace` listing + review.
2. Rx products on marketplace: **`reference_only`** only (see compliance doc).
3. `pharmacy_stock_items` quantities are updated only via **adjust**, **dispense**, or **supplier receive** — never marketplace cart directly.
4. `catalog_products` (legacy Neon tree) must be **migrated or wrapped** into `marketplace_products` with regulation columns — do not dual-write indefinitely.

---

## 7. B2B order lifecycle (target — extends today)

### 7.1 Current pharmacy-only flow

```
reorder_proposal (optional) → supplier_order [draft]
  → submit → submitted
  → receive → partially_received | received
  → stock_movements (supplier_order_received)
```

### 7.2 Target bilateral flow

```mermaid
sequenceDiagram
  participant Ph as Pharmacy buyer
  participant ML as Mediloop
  participant Sup as Supplier portal

  Ph->>ML: Create/submit supplier_order (buyer side)
  ML->>Sup: Notify inbound PO (sanitized)
  Sup->>ML: Acknowledge / pick / ship
  ML->>Ph: Shipment status updates
  Ph->>ML: Receive (partial/full)
  ML->>ML: stock_movements + invoice hook (future)
```

**Mapping to existing tables:**

- Keep **`supplier_orders`** as the **buyer-tenant authoritative** PO record.
- Add **`supplier_order_events`** or status extensions for supplier fulfilment (see §9) rather than a second order table.
- **`supplier_id`** becomes FK → **`supplier_tenants`** (or `suppliers`).

### 7.3 Future artefacts (not in MVP)

- Invoices (`supplier_invoices`)
- ASN / advanced shipping notice
- Returns / credit notes
- Group buying / pooled orders

---

## 8. Commission & pricing architecture

### 8.1 Models (from `types/domain.ts`)

| Model | Who sets list price | Mediloop take | Typical use |
|-------|---------------------|--------------|-------------|
| `marketplace_commission` | Seller | **8–15%** of sale | Partner lists on public marketplace |
| `wholesale_resale_margin` | Supplier wholesale | **15–30%** markup to pharmacy | B2B catalogue / Mediloop as distributor |

### 8.2 Proposed configuration hierarchy

```
platform_defaults (commission_model + min/max %)
  → seller_contract (supplier_tenant_id or marketplace_seller_id)
    → category_override (optional)
      → sku_override (optional, effective_at)
```

Store **rates as basis points** (e.g. `1200` = 12.00%) for auditability.

### 8.3 Settlement (future)

- **Marketplace:** Stripe Connect or invoice to seller; Mediloop commission line item.
- **B2B:** Pharmacy pays supplier per contract; Mediloop may take platform fee on GMV — separate ledger.

**MVP:** Persist **contract rate** on relationship; **no automated payout** in phase 1.

---

## 9. Proposed schema additions (design only — no migrations in this PR)

### 9.1 Core identity

```sql
-- Illustrative only — not applied

CREATE TABLE supplier_tenants (
  id UUID PRIMARY KEY,
  legal_name TEXT NOT NULL,
  status TEXT NOT NULL, -- pending | active | suspended
  supplier_type TEXT NOT NULL, -- wholesaler | brand | marketplace_seller | hybrid
  default_commission_model TEXT,
  created_at TIMESTAMPTZ NOT NULL
);

-- Link auth tenant row: tenants.tenant_type = 'supplier' (new enum value)
```

```sql
CREATE TABLE pharmacy_supplier_relationships (
  pharmacy_tenant_id UUID NOT NULL,
  supplier_tenant_id UUID NOT NULL,
  status TEXT NOT NULL, -- requested | approved | suspended
  buyer_account_code TEXT,
  approved_at TIMESTAMPTZ,
  PRIMARY KEY (pharmacy_tenant_id, supplier_tenant_id)
);
```

**Alter (future):** `supplier_orders.supplier_id` → FK `supplier_tenants(id)`.

### 9.2 B2B catalogue

```sql
CREATE TABLE b2b_supplier_products (
  id UUID PRIMARY KEY,
  supplier_tenant_id UUID NOT NULL,
  medication_catalog_id UUID, -- optional clinical link
  sku TEXT NOT NULL,
  name TEXT NOT NULL,
  regulation_type TEXT NOT NULL,
  visibility TEXT NOT NULL DEFAULT 'b2b_supplier_catalogue',
  unit_of_sale TEXT NOT NULL, -- box, bottle, ...
  pack_size INT NOT NULL,
  moq INT NOT NULL DEFAULT 1,
  wholesale_price_cents INT NOT NULL,
  currency CHAR(3) NOT NULL DEFAULT 'EUR',
  status TEXT NOT NULL, -- draft | pending_review | approved | rejected | retired
  UNIQUE (supplier_tenant_id, sku)
);
```

### 9.3 Marketplace (Track B — greenfield)

```sql
CREATE TABLE marketplace_sellers (
  id UUID PRIMARY KEY,
  tenant_id UUID NOT NULL,
  seller_type TEXT NOT NULL, -- pharmacy | partner_provider | mediloop_resale | ...
  status TEXT NOT NULL,
  default_commission_model TEXT NOT NULL
);

CREATE TABLE marketplace_products (
  id UUID PRIMARY KEY,
  seller_id UUID NOT NULL,
  medication_catalog_id UUID,
  regulation_type TEXT NOT NULL,
  marketplace_display_mode TEXT NOT NULL, -- purchasable | reference_only
  visibility TEXT NOT NULL DEFAULT 'public_marketplace',
  price_cents INT,
  status TEXT NOT NULL
);

CREATE TABLE marketplace_orders ( ... ); -- separate from pharmacy_orders
```

### 9.4 Fulfilment extensions (B2B)

```sql
CREATE TABLE supplier_order_shipments (
  id UUID PRIMARY KEY,
  supplier_order_id UUID NOT NULL,
  carrier TEXT,
  tracking_number TEXT,
  shipped_at TIMESTAMPTZ,
  created_by_user_id UUID NOT NULL
);

-- Optional: supplier_order_events (event sourcing for timeline)
```

### 9.5 Commission config

```sql
CREATE TABLE commercial_rate_agreements (
  id UUID PRIMARY KEY,
  subject_type TEXT NOT NULL, -- supplier_tenant | marketplace_seller | product
  subject_id UUID NOT NULL,
  commission_model TEXT NOT NULL,
  rate_bps INT NOT NULL,
  effective_from DATE NOT NULL,
  effective_to DATE
);
```

### 9.6 Audit

Reuse **`clinical_audit_logs`** for regulated product changes with purposes such as:

- `supplier.catalog_product_submitted`
- `mediloop.supplier_catalog_approved`
- `supplier.order_acknowledged`

Add **`commercial_audit_logs`** only if clinical table semantics become too stretched (open question).

---

## 10. Proposed API surface

Prefix conventions:

- `/api/pharmacy/…` — buyer tenant context (existing)
- `/api/supplier/…` — supplier tenant context (**new**)
- `/api/marketplace/…` — public + seller (**new**)
- `/api/mediloop/admin/…` — operator review (**new**)

### 10.1 Supplier portal (Track A)

| Method | Route | Capability |
|--------|-------|------------|
| GET | `/api/supplier/me` | auth |
| GET | `/api/supplier/catalog/products` | `supplier.catalog.read` |
| POST | `/api/supplier/catalog/products` | `supplier.catalog.manage` |
| POST | `/api/supplier/catalog/products/:id/submit-review` | `supplier.products.submit_for_review` |
| PATCH | `/api/supplier/catalog/products/:id/pricing` | `supplier.pricing.manage` |
| GET | `/api/supplier/orders` | `supplier.orders.read` |
| GET | `/api/supplier/orders/:id` | `supplier.orders.read` (sanitized DTO) |
| POST | `/api/supplier/orders/:id/acknowledge` | `supplier.orders.fulfil` |
| POST | `/api/supplier/orders/:id/ship` | `supplier.orders.fulfil` |
| GET | `/api/supplier/relationships/pharmacies` | `supplier.relationship.read` |
| GET | `/api/supplier/commission/summary` | `supplier.commission.view` |

### 10.2 Pharmacy buyer extensions

| Method | Route | Capability |
|--------|-------|------------|
| GET | `/api/pharmacy/suppliers` | `pharmacy.b2b_catalog.read` |
| POST | `/api/pharmacy/suppliers/:supplierId/link-request` | `pharmacy.supplier_relationship.request` |
| GET | `/api/pharmacy/suppliers/:supplierId/catalog` | `pharmacy.b2b_catalog.read` |
| POST | `/api/pharmacy/supplier-orders` | **existing** — extend body to reference `b2b_product_id` |
| … | existing submit/receive | **unchanged behavior** |

### 10.3 Mediloop operator

| Method | Route | Capability |
|--------|-------|------------|
| GET | `/api/mediloop/admin/supplier-tenants/pending` | `mediloop.supplier.approve_*` |
| POST | `/api/mediloop/admin/catalog/review/:id/approve` | `mediloop.marketplace.review_product` |
| POST | `/api/mediloop/admin/sellers/:id/approve` | `mediloop.marketplace.approve_seller` |

### 10.4 Marketplace public (Track B)

| Method | Route | Notes |
|--------|-------|-------|
| GET | `/api/marketplace/catalog` | Enforce guards server-side |
| POST | `/api/marketplace/cart` | Server cart |
| POST | `/api/marketplace/checkout` | Stripe |

### 10.5 Supplier order DTO (sanitized — supplier view)

**Include:** order id, pharmacy **display name** (or opaque buyer code), line SKU/qty, delivery address **region** or ship-to id, status, timestamps.

**Exclude:** patient id, prescription id, diagnosis, adherence, Rx QR, delivery QR, `pharmacy_order` ids, inbox notes.

---

## 11. Proposed frontend routes

### 11.1 New app shell: `apps/supplier-portal` (recommended)

Separate Vite app or dashboard mode — avoids mixing supplier nav with pharmacy Rx UI.

| Route | Screen |
|-------|--------|
| `/login` | Supplier auth (reuse auth-v2) |
| `/orders` | Inbound PO inbox |
| `/orders/:id` | PO detail + ship |
| `/catalog` | Product list |
| `/catalog/:id/edit` | SKU editor |
| `/catalog/import` | CSV upload wizard |
| `/relationships` | Approved pharmacies |
| `/commission` | Statements (read-only MVP) |
| `/settings/team` | Staff invites |

### 11.2 Dashboard extensions (`apps/dashboard`)

| Route | Screen |
|-------|--------|
| `/pharmacy/suppliers` | Browse suppliers + link request |
| `/pharmacy/suppliers/:id/catalog` | B2B catalogue browser |
| `/pharmacy/supplier-orders` | **Exists** — add "order from catalogue" |
| `/superadmin/suppliers` | Onboarding queue |
| `/superadmin/catalog-review` | Regulated SKU review |

### 11.3 Website (`apps/website`)

| Route | Screen |
|-------|--------|
| `/products` | Public marketplace (wire to API + guards) |
| `/seller` | Track B seller portal (or link to `apps/supplier-portal` with seller mode) |
| `/b2b` | Redirect to dashboard for pharmacy buyers |

---

## 12. Medication catalog & FHIR alignment

### 12.1 Pipeline (target)

```
BDPM / EMA / CNS / (VIDAL) imports
        ↓
Mediloop Medication Service (normalize, validate)
        ↓
medication_catalog (operational reference)
        ↓ mirror
FHIR Medication (HAPI) + fhir_resource_links
        ↓ optional enrichment id
b2b_supplier_products / marketplace_products
```

### 12.2 Rules

| Concern | Rule |
|---------|------|
| Prescription flow | Stays **MedicationRequest → MedicationDispense**; marketplace cart never creates Request |
| Marketplace SKU | May store `medication_catalog_id`; **must not** replace FHIR Medication |
| B2B line on `supplier_order_items` | Keep `medication_code` + `medication_code_system`; add optional `b2b_product_id` + `medication_catalog_id` |
| Stock tables | Remain operational; quantities not in FHIR |
| Regulated listing change | Audit + Mediloop review before `approved` |

### 12.3 Import phases

| Phase | Source | Priority |
|-------|--------|----------|
| P0 | Internal catalog + manual supplier SKU entry | MVP |
| P1 | CNS / national codes for FR pharmacies | High |
| P2 | BDPM | High |
| P3 | EMA central | Medium |
| P4 | VIDAL enrichment | Optional licensed |

---

## 13. Catalog upload / import (supplier)

| Channel | MVP | Later |
|---------|-----|-------|
| UI form (single SKU) | ✓ | |
| CSV import | ✓ | Template validation, dry-run |
| API (EDI / REST) | | Enterprise suppliers |
| FHIR Bundle | | Only if interoperating with wholesaler systems |

Validation on import:

- `regulation_type` required
- Rx lines → **cannot** set `public_marketplace` visibility
- `medication_catalog_id` resolved or flagged for manual review

---

## 14. Integration with existing `supplier_orders` (no breaking changes in phase 1)

| Phase | Change |
|-------|--------|
| **Planning (this PR)** | Docs only |
| **Phase A1** | `supplier_tenants` + relationships; populate `supplier_id` |
| **Phase A2** | Supplier read-only order API (mirror pharmacy submit) |
| **Phase A3** | Supplier ship + pharmacy tracking UI |
| **Phase A4** | `b2b_supplier_products` + catalogue-driven order lines |
| **Phase B*** | Marketplace tables + seller portal |

**Do not modify** submit/receive semantics (#66) until supplier ack/shipment is designed to compose (e.g. receive only after `shipped` optional business rule — open question).

---

## 15. Suggested PR breakdown

| PR | Title | Type | Depends |
|----|-------|------|---------|
| **P0** | Supplier tenant foundation (schema + capabilities) | Backend | [supplier-track-a-p0-foundation.md](./supplier-track-a-p0-foundation.md) |
| **P0-doc** | Supplier/Provider Portal RFC | Docs | — |
| **P1** | `supplier_orders.supplier_id` FK + provisioning script | Backend | P0 |
| **P2** | Supplier auth: tenant type + roles + capabilities module | Backend | P1 |
| **P3** | Supplier order read API (sanitized) + tests | Backend | P2 |
| **P4** | `b2b_supplier_products` schema + supplier catalog CRUD | Backend | P2 |
| **P5** | Mediloop admin catalog review API | Backend | P4 |
| **P6** | `apps/supplier-portal` scaffold + orders inbox | Frontend | P3 |
| **P7** | Pharmacy: supplier directory + catalogue browser | Frontend | P4, P1 |
| **P8** | Extend `supplier_order` lines with `b2b_product_id` | Backend + FE | P4, P7 |
| **P9** | Supplier ship / tracking + pharmacy timeline | Full stack | P3, P6 |
| **P10** | Commission agreement storage (read-only) | Backend | P1 |
| **P11** | Marketplace schema + public catalog API guards | Backend | P0 |
| **P12** | Seller onboarding + `marketplace_products` | Track B | P11 |
| **P13** | Website catalog wire-up + server cart | Website | P11 |
| **P14** | FHIR Medication mirror + catalog link table | Backend | medication_catalog |
| **P15** | BDPM/CNS import pipeline | Backend | P14 |

Each PR should stay **reviewable** (< ~800 LOC ideally) and include compliance checklist from [supplier-provider-compliance-boundaries.md](./supplier-provider-compliance-boundaries.md).

---

## 16. Risks & open questions

### 16.1 Risks

| Risk | Mitigation |
|------|------------|
| Conflating B2B `supplier_orders` with patient `pharmacy_orders` | Separate tables, APIs, and UI; explicit naming in code reviews |
| B2B catalogue leaking to public website | Server-side visibility filter on every catalog endpoint |
| Supplier sees PHI | Sanitized DTO + automated contract tests on forbidden fields |
| Dual catalog (`catalog_products` vs `marketplace_products`) | Migration plan in P11; deprecate thin schema |
| Scope creep (invoices, EDI, payouts) | Phase gates; MVP = acknowledge + ship + receive |
| Regulatory liability on marketplace Rx display | `reference_only` + operator review + audit |

### 16.2 Open questions

1. **Single portal app vs two apps** for B2B supplier vs marketplace seller?
2. **When must receive be blocked** until supplier marks shipped?
3. **Pharmacy identity** shown to supplier: legal name, GLN, or opaque buyer code only?
4. **Who owns delivery** for B2B — supplier ships to pharmacy address vs central depot?
5. **Invoice/tax**: Mediloop as merchant of record or pass-through?
6. **Hybrid tenants** (wholesaler + marketplace seller): one tenant or two profiles?
7. **`cancelled` supplier orders**: pharmacy-initiated, supplier-initiated, or both?
8. **Reorder proposals**: auto-create draft PO on supplier when approved?
9. **Commission on B2B**: charge supplier, pharmacy, or both?
10. **FHIR Medication**: mandatory link for all Rx B2B SKUs or optional?

---

## 17. Success criteria (for implementation phases)

- Supplier staff can log in, see **only** their tenant's data.
- Pharmacy can browse **approved** B2B catalogues and create `supplier_orders` without exposing patient data to supplier.
- Public marketplace API returns **zero** B2B-only rows.
- Rx products never appear as purchasable cart lines.
- Regulated catalog changes produce **audit** rows.
- Existing pharmacy submit/receive tests (#66) remain green until explicitly extended.

---

## 18. References (codebase)

| Topic | Path |
|-------|------|
| Supplier orders migration | `backend/migrations/migration_067_supplier_orders.sql` |
| Pharmacy supplier service | `backend/modules/prescriptions/services/pharmacySupplierService.ts` |
| Capabilities | `backend/modules/prescriptions/authorization/pharmacyCapabilities.ts` |
| Ecommerce types | `apps/website/src/modules/ecommerce/types/domain.ts` |
| Product guards | `apps/website/src/modules/ecommerce/compliance/productGuards.ts` |
| Medication catalog | `backend/migrations/migration_058_medication_catalog.sql` |
| Marketplace architecture | `docs/ecommerce/marketplace-architecture.md` |
