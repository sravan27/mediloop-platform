# Pharmacy marketplace publishing

Pharmacies with the correct **subscription feature** may publish eligible OTC, wellness, and parapharmacy stock to the Mediloop public marketplace (`/products`). Billing entitlement and clinical/compliance rules are intentionally separate.

**Shared public catalog:** `GET /api/public/marketplace/listings` merges pharmacy listings with supplier marketplace listings (see `docs/architecture/supplier-marketplace-publishing.md`). Each seller type uses its own publication overlay table; compliance and entitlement remain separate per seller type.

## Commercial model

- No standalone “Marketplace Plan”.
- Feature key: `pharmacy_marketplace_publishing` (boolean).
- **Pharma Max** (`pharmacist_pharma_max`) includes publishing by default via `deno task seed-pharmacy-marketplace-publishing`.
- **Pharma Stock** may receive the feature later via `plan_features` — not enabled by default.
- Entry/basic pharmacy tiers do not include publishing unless explicitly configured.

Optional plan limits (Pharma Max seed):

| Feature key | Purpose |
|-------------|---------|
| `marketplace_listing_limit` | Max concurrently published listings |
| `marketplace_feature_enabled` | Master switch (mirrors publishing) |
| `marketplace_api_access` | Future programmatic feeds |
| `marketplace_commission_rate` | Future commission override |

## Separation of concerns

| Layer | Responsibility |
|-------|------------------|
| **Subscription entitlement** | `getPharmacyMarketplaceEntitlements(pharmacyTenantId)` — active subscription, plan feature, listing cap |
| **Compliance guard** | `canPublishStockItemToMarketplace(stockItemId)` — Rx, secured, controlled, stock, expiry, merchandising fields |
| **Publication lifecycle** | `pharmacy_marketplace_listings` status / visibility / compliance_status |

**Pharma Max does not override compliance.** A entitled pharmacy still cannot publish prescription, secured, or controlled products.

## Data model

Table: `pharmacy_marketplace_listings` (migration 101 + lifecycle columns migration 113).

Publication overlay on `pharmacy_stock_items` — not a separate product universe.

Lifecycle:

- **status:** `draft` → `pending_review` → `published` / `unpublished` / `rejected`
- **visibility:** `public` | `hidden`
- **compliance_status:** `eligible` | `blocked_rx` | `blocked_secured` | `blocked_controlled` | `blocked_missing_data` | `manual_review_required`

Legacy `is_publicly_visible` is kept in sync for existing APIs.

## Stock → listing flow

1. Pharmacist opens **Marketplace products** (`/pharmacy/marketplace` or `/pharmacy/marketplace-products`).
2. Entitlement banner reflects subscription (`GET /api/pharmacy/marketplace/entitlement`).
3. From inventory, eligible stock: **Publish** → draft listing (`POST /api/pharmacy/marketplace/listings/from-stock`).
4. Edit public title, price, category (`PATCH /api/pharmacy/marketplace/listings/:id`).
5. **Publish** (`POST .../publish`) runs full compliance guard + entitlement check.
6. Public site reads `GET /api/public/marketplace/listings` (published + public + eligible only).

## What is blocked

- `prescription_required` / secured flow / controlled substances
- Inactive `medication_catalog` rows
- Expired stock batches, zero quantity
- Missing public title, price, or category at publish time
- Cross-tenant stock access (tenant-scoped queries)

## APIs

Pharmacy (pharmacist / pharmacy_owner):

- `GET /api/pharmacy/marketplace/entitlement`
- `GET /api/pharmacy/marketplace/listings`
- `POST /api/pharmacy/marketplace/listings/from-stock`
- `PATCH /api/pharmacy/marketplace/listings/:listingId`
- `POST /api/pharmacy/marketplace/listings/:listingId/publish`
- `POST /api/pharmacy/marketplace/listings/:listingId/unpublish`

Legacy browse/edit routes remain under `/api/pharmacy/marketplace-products/*`.

Public:

- `GET /api/public/marketplace/listings` — all pharmacies
- `GET /api/public/pharmacy/:pharmacyTenantId/marketplace-listings` — per pharmacy

## Auditing

Create, publish, unpublish, and patch operations log to `clinical_audit_logs` via `logFhirAuditEvent` (`resourceType: PharmacyMarketplaceListing`).

## Future add-ons (out of scope)

- Promoted listings / advertising
- Marketplace API syndication feeds
- Listing analytics
- Commission settlement

## Operations

```bash
# After subscription catalog migrations + xlsx seed
deno task seed-pharmacy-marketplace-publishing

# Apply listing lifecycle migration
# migration_113_pharmacy_marketplace_listing_lifecycle.sql
```

See also: `docs/operations/subscription-catalog-runbook.md`, `docs/architecture/pharmacy-catalog-marketplace-architecture.md`.
