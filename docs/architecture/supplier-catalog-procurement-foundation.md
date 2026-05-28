# Supplier catalog and pharmacy procurement foundation

## Purpose

This document describes the **B2B supplier → pharmacy procurement** layer in Mediloop. This
foundation covers catalogue browse, draft/submit supplier orders, and supplier fulfilment
statuses — not invoicing, payments, or patient marketplace publication.

The ecosystem loop:

```text
Supplier (catalog + fulfilment) → Pharmacy (procurement + stock) → Patient (prescriptions / marketplace)
```

## Who uses which workspace

| Role | Workspace | Primary UI | What they do |
|------|-----------|------------|--------------|
| **Supplier** | Supplier portal (`tenant_type = supplier`) | **Catalog** → `/supplier/products` or `/supplier/catalog` | Create, edit, activate B2B SKUs |
| **Supplier** | Same | **Orders** → `/supplier/orders` | Accept, ship, mark delivered on pharmacy POs |
| **Pharmacy** | Pharmacy operational shell | **Find suppliers** → `/pharmacy/find-suppliers` | Discover wholesalers; **Browse catalogue** per supplier |
| **Pharmacy** | Same | **Supplier orders** → `/pharmacy/supplier-orders` | Build draft PO from B2B lines, submit, receive stock |

**Browse catalogue is a pharmacy action**, not a supplier action. Suppliers **publish** the
catalogue; pharmacies **browse** it after switching to the pharmacy workspace (sidebar:
Find suppliers → Browse catalogue on a card).

If **Browse catalogue** shows an empty list, the supplier likely has no **active** products yet
(status `active` in `b2b_supplier_products`). Empty catalogue is normal until the supplier
publishes SKUs.

## Reused data model (do not duplicate)

| User-facing name | Implemented table | Notes |
|------------------|-------------------|--------|
| `supplier_catalog_items` | `b2b_supplier_products` | Track A P4; `visibility = b2b_supplier_catalogue` only |
| `supplier_orders` | `supplier_orders` | Pharmacy → supplier PO; `supplier_id` → `supplier_tenants.tenant_id` |
| `supplier_order_items` | `supplier_order_items` | Lines; optional `b2b_supplier_product_id` FK |

Supporting tables:

- `supplier_tenants` — approved supplier workspace (`active` / `suspended`)
- `pharmacy_supplier_relationships` — which pharmacies may **place orders** with which supplier
- `supplier_applications` — onboarding before tenant creation

Migration `migration_116_supplier_procurement_foundation.sql` adds optional catalogue metadata
(`category`, `product_type`, `compliance_status`, `ean`, `cip13`, …) and `supplier_orders.delivered_at`.

## Supplier catalog vs public marketplace

| Concern | B2B supplier catalogue | Patient marketplace |
|---------|------------------------|---------------------|
| Table | `b2b_supplier_products` | `pharmacy_marketplace_listings` + stock |
| Visibility | Locked `b2b_supplier_catalogue` | Public / pharmacy-scoped publish flow |
| Audience | Pharmacists (browse / order) | Patients / public catalog |
| Rx / secured SKUs | Allowed as B2B reference (`regulatory_type`) | Blocked unless compliance allows |

**Rule:** Supplier catalogue rows are never auto-published to the patient marketplace.

## Pharmacy procurement lifecycle

```text
draft → submitted → acknowledged → shipped → (delivered_at) → received / partially_received
                  ↘ cancelled (supplier or pharmacy, early stages)
```

| Status | Who | Meaning |
|--------|-----|---------|
| `draft` | Pharmacy | Building lines from B2B catalogue |
| `submitted` | Pharmacy | PO sent to supplier |
| `acknowledged` | Supplier | Accepted (API alias: `accept`) |
| `shipped` | Supplier | Dispatched |
| `delivered_at` set | Supplier | Dock delivery (API alias: `mark-delivered`) |
| `received` | Pharmacy | Stock receipt (see Future phases — automation) |
| `cancelled` | Either party | Early cancel / reject |

**Browse** from Find suppliers uses active supplier tenants + active SKUs only.
**Ordering** may still require an active `pharmacy_supplier_relationships` row.

## API surface

### Canonical (existing)

| Area | Base path |
|------|-----------|
| Supplier catalogue CRUD | `GET/POST /api/supplier/products`, `PATCH …/:productId` |
| Supplier orders | `GET /api/supplier/orders`, fulfilment `acknowledge` / `ship` / `cancel` |
| Pharmacy catalogue search | `GET /api/pharmacy/suppliers/products?supplierTenantId=` |
| Pharmacy browse (Find suppliers) | `GET /api/pharmacy/suppliers/:supplierTenantId/catalog` |
| Pharmacy orders | `GET/POST /api/pharmacy/supplier-orders`, `submit`, `receive`, `cancel` |

### Procurement aliases

| Alias | Maps to |
|-------|---------|
| `/api/supplier/catalog` | Same handlers as `/api/supplier/products` |
| `POST …/activate` / `deactivate` | Sets product `status` active / suspended |
| `POST …/accept` | `acknowledge` |
| `POST …/reject` | Supplier `cancel` on submitted/acknowledged |
| `POST …/mark-preparing` | `acknowledge` (placeholder) |
| `POST …/mark-shipped` | `ship` |
| `POST …/mark-delivered` | Sets `delivered_at` on shipped orders |

## Tenant scoping

- Supplier catalog writes: active `supplier_tenant` + `supplier_admin` / `supplier_staff`
- Supplier orders: `supplier_id` must match active workspace tenant
- Pharmacy browse: active supplier + active B2B products
- Pharmacy order lines: active `pharmacy_supplier_relationships` + supplier `active`
- Suspended / unapproved suppliers: excluded from discover and catalogue

## Dashboard routes

| Role | Routes |
|------|--------|
| Supplier | `/supplier/products` or `/supplier/catalog` (catalogue), `/supplier/orders` |
| Pharmacy | `/pharmacy/find-suppliers` → `/pharmacy/supplier-catalog/:supplierId`, `/pharmacy/supplier-orders` |

## Outbox events

| Event | When |
|-------|------|
| `stock.supplier_order_submitted` | Pharmacy submits |
| `stock.supplier_order_acknowledged` | Supplier accepts |
| `stock.supplier_order_shipped` | Supplier ships |
| `stock.supplier_order_delivered` | Supplier marks delivered |
| `stock.supplier_order_cancelled` | Cancel / reject |
| `stock.supplier_order_received` | Pharmacy receives into stock |

## Future phases (planned roadmap — not rejected)

The following were **out of scope for the foundation PR** but remain on the product roadmap.
They should be implemented as separate phases after UAT/stability on browse → order → fulfil
→ receive.

### Phase P2 — Commercial settlement

- **Invoices** — supplier and pharmacy invoice records tied to supplier orders
- **Payments** — payment capture and reconciliation for B2B orders
- **Stripe** (or equivalent) — card/SEPA flows where applicable
- **Commission settlement** — platform fees on supplier–pharmacy trade

### Phase P3 — Operations and integrations

- **Warehouse management** — pick, pack, bin locations, partial shipments
- **External supplier API integrations** — ERP/WMS webhooks and catalog sync
- **Advanced delivery routing** — tie supplier ship events to delivery workspace / carriers

### Phase P4 — Intelligence and automation

- **Automatic reordering** — rules from stock thresholds and consumption
- **AI procurement recommendations** — suggested lines and supplier choice (advisory)
- **Stock receiving automation** — on `received`, auto-create/update `pharmacy_stock_items` with guards
- **Public marketplace publication** — optional bridge from B2B SKU to pharmacy marketplace listing
  (always explicit, never default-on)

### Stock receiving (current placeholder)

When a supplier order is `received`, pharmacists confirm quantities per line; stock movements use
`movement_type = supplier_order_received`. Full **“Receive into pharmacy stock”** UX and automation
belong in Phase P4 above.
