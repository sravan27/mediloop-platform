# Supplier catalog and pharmacy procurement foundation

## Purpose

This document describes the **B2B supplier → pharmacy procurement** layer in Mediloop. It is
foundation-only: no invoicing, payments, warehouse orchestration, or patient marketplace exposure.

The ecosystem loop:

```text
Supplier (catalog + fulfilment) → Pharmacy (procurement + stock) → Patient (prescriptions / marketplace)
```

## Reused data model (do not duplicate)

| User-facing name | Implemented table | Notes |
|------------------|-------------------|--------|
| `supplier_catalog_items` | `b2b_supplier_products` | Track A P4; `visibility = b2b_supplier_catalogue` only |
| `supplier_orders` | `supplier_orders` | Pharmacy → supplier PO; `supplier_id` → `supplier_tenants.tenant_id` |
| `supplier_order_items` | `supplier_order_items` | Lines; optional `b2b_supplier_product_id` FK |

Supporting tables:

- `supplier_tenants` — approved supplier workspace (`active` / `suspended`)
- `pharmacy_supplier_relationships` — which pharmacies may buy from which supplier
- `supplier_applications` — onboarding before tenant creation

Migration `migration_116_supplier_procurement_foundation.sql` adds optional catalogue metadata
(`category`, `product_type`, `compliance_status`, `ean`, `cip13`, …) and `supplier_orders.delivered_at`.

## Supplier catalog vs public marketplace

| Concern | B2B supplier catalogue | Patient marketplace |
|---------|------------------------|---------------------|
| Table | `b2b_supplier_products` | `pharmacy_marketplace_listings` + stock |
| Visibility | Locked `b2b_supplier_catalogue` | Public / pharmacy-scoped publish flow |
| Audience | Pharmacists with active relationship | Patients / public catalog |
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
| `received` | Pharmacy | Stock receipt (future: “Receive into pharmacy stock”) |
| `cancelled` | Either party | Early cancel / reject |

## API surface

### Canonical (existing)

| Area | Base path |
|------|-----------|
| Supplier catalogue CRUD | `GET/POST /api/supplier/products`, `PATCH …/:productId` |
| Supplier orders | `GET /api/supplier/orders`, fulfilment `acknowledge` / `ship` / `cancel` |
| Pharmacy catalogue search | `GET /api/pharmacy/suppliers/products?supplierTenantId=` |
| Pharmacy orders | `GET/POST /api/pharmacy/supplier-orders`, `submit`, `receive` |

### Procurement aliases (this foundation)

| Alias | Maps to |
|-------|---------|
| `/api/supplier/catalog` | Same handlers as `/api/supplier/products` |
| `POST …/activate` / `deactivate` | Sets product `status` active / suspended |
| `POST …/accept` | `acknowledge` |
| `POST …/reject` | Supplier `cancel` on submitted/acknowledged |
| `POST …/mark-preparing` | `acknowledge` (placeholder) |
| `POST …/mark-shipped` | `ship` |
| `POST …/mark-delivered` | Sets `delivered_at` on shipped orders |
| `GET /api/pharmacy/suppliers/:supplierTenantId/catalog` | Relationship-scoped active SKUs |
| `POST /api/pharmacy/supplier-orders/:id/cancel` | Pharmacy cancel draft/submitted |

## Tenant scoping

- Supplier catalog writes: active `supplier_tenant` + `supplier_admin` / `supplier_staff`
- Supplier orders: `supplier_id` must match active workspace tenant
- Pharmacy catalog read: `pharmacy_supplier_relationships.status = active` + supplier `active`
- Pharmacy orders: `pharmacy_tenant_id` from active workspace
- Suspended / unapproved suppliers: excluded from pharmacy catalogue and order submit

## Dashboard routes

| Role | Routes |
|------|--------|
| Supplier | `/supplier/products` (catalogue), `/supplier/orders` |
| Supplier aliases | `/supplier/catalog` → products, `/supplier/orders` |
| Pharmacy | `/pharmacy/find-suppliers`, `/pharmacy/supplier-catalog/:supplierId`, `/pharmacy/supplier-orders` |

## Outbox events

| Event | When |
|-------|------|
| `stock.supplier_order_submitted` | Pharmacy submits |
| `stock.supplier_order_acknowledged` | Supplier accepts |
| `stock.supplier_order_shipped` | Supplier ships |
| `stock.supplier_order_delivered` | Supplier marks delivered |
| `stock.supplier_order_cancelled` | Cancel / reject |
| `stock.supplier_order_received` | Pharmacy receives into stock |

## Future work (explicitly out of scope)

- Invoicing and Stripe settlement
- Warehouse / pick-pack orchestration
- External supplier ERP integrations
- Auto-reorder AI and procurement analytics
- Automatic stock row creation on receive (placeholder UX only)
- Commission and delivery routing

## Stock receiving (placeholder)

When a supplier order is `received`, pharmacists confirm quantities per line; stock movements use
`movement_type = supplier_order_received`. A dedicated **“Receive into pharmacy stock”** action from
the procurement UI may be added later without changing the B2B catalogue schema.
