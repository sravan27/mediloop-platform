# Supplier product import API (B2B catalogue)

## Purpose

Approved **supplier tenants** can load, update, and manage their **B2B wholesaler catalogue**
(`b2b_supplier_products`) via the supplier dashboard or machine API keys. Pharmacists browse
**active** rows through **Find suppliers** and **Browse catalogue** — not the public patient
marketplace.

```text
Supplier (import API / dashboard) → b2b_supplier_products (active)
  → Pharmacy find-suppliers / supplier-catalog browse
```

**Out of scope for this module:** public marketplace publication, payments, invoices, ERP sync,
AI procurement, automatic pharmacy stock receiving.

## API keys

| Item | Detail |
|------|--------|
| Storage | SHA-256 hex hash only (`supplier_api_keys.api_key_hash`) |
| Prefix | Raw keys: `mlsup_…` (shown once on create) |
| Scopes | `supplier.catalog.read`, `supplier.catalog.write`, `supplier.catalog.import` |
| Auth header | `Authorization: Bearer mlsup_…` or `X-Supplier-Api-Key` |
| Lifecycle | `active` / `revoked`, `last_used_at` stamped on verify |
| Dashboard | Supplier admin: `GET/POST /api/supplier/api-keys`, `POST …/:keyId/revoke` |

Import requires scope **`supplier.catalog.import`** (API key) or membership capability
**`supplier.catalog.import`** (supplier_admin session).

### Self-service key management

- Supplier dashboard route: `/supplier/settings/api-keys` (alias: `/supplier/integrations/api-keys`)
- Supplier admins can create/revoke keys for their own supplier tenant.
- Supplier staff can view key metadata but cannot create/revoke.
- Raw key is shown once at creation, never returned by list/revoke responses.
- List shows masked key representation (`key_prefix + "****"`), scopes, status,
  created/revoked timestamps, `last_used_at`, and creator user id when available.
- Rotation model: create a new key, switch integrations, then revoke the old key.
- Audit purposes:
  - `supplier_api_key.created`
  - `supplier_api_key.revoked`

## Batch import

**`POST /api/supplier/catalog/import`**

```json
{
  "items": [
    {
      "supplierSku": "WH-001",
      "title": "Product name",
      "category": "OTC",
      "productType": "otc",
      "unitPriceCents": 1299,
      "currency": "EUR",
      "status": "active"
    }
  ]
}
```

### Field mapping

| Payload | Table / behaviour |
|---------|-------------------|
| `supplierSku` | `supplier_sku` (unique per supplier tenant) |
| `title` | `display_name` |
| `unitPriceCents` | `unit_price` (cents → numeric) |
| `productType` | `product_type` + default `regulatory_type` |
| `status` | `draft` / `active` / … |
| `images` | `images_json` |
| `visibility` | Always `b2b_supplier_catalogue` (forced) |

Optional: `brand`, `subcategory`, `ean`, `cip13`, `medicationCatalogId`, `availableQuantity`,
`leadTimeDays`, `minimumOrderQuantity`, `packSize`.

### Behaviour

- **Idempotent upsert** on `(supplier_tenant_id, supplier_sku)`
- **Skip unchanged** when `content_fingerprint` matches normalized payload
- **Per-row errors** do not fail the whole batch; response includes `inserted`, `updated`,
  `skipped`, `rejected`, `errors[]`
- Max **500** items per request
- **EUR only** for `currency` in this release
- **No public marketplace** flags accepted

### Validation

- Required: `supplierSku`, `title`, `category`, `productType`, `unitPriceCents` > 0
- `productType` ∈ migration 116 enum
- Rx/compliance: optional `medicationCatalogId` / `cip13`; `compliance_status` remains B2B metadata
- Rejects `marketplaceVisible` / non-B2B visibility

## Events

| Event | When |
|-------|------|
| `supplier_catalog.imported` | After batch completes (stats in payload) |
| Audit `supplier_catalog.item_upserted` | Per inserted/updated row |

## Pharmacy visibility

Only products with **`status = active`** appear in:

- `/pharmacy/find-suppliers` (marketplace participation badge)
- `GET /api/pharmacy/suppliers/:id/catalog`
- `/pharmacy/supplier-catalog/:supplierId`

Draft/suspended rows remain supplier-visible only.

## Dashboard

- **Import JSON:** `/supplier/catalog/import`
- **Catalog list:** `/supplier/products` (link: Import JSON)

## Future phases

- CSV / Excel upload
- External ERP/WMS connectors
- Supplier marketplace **public** publication (separate entitlement PR)
- Automated stock sync on pharmacy receive
