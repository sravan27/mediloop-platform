# Supplier marketplace publishing

## Distinction: B2B catalogue vs public marketplace

| Layer | Purpose | Visibility |
|-------|---------|------------|
| `b2b_supplier_products` | Pharmacy procurement catalogue | B2B only (`visibility = b2b_supplier_catalogue`) |
| `supplier_marketplace_listings` | Public patient-facing marketplace overlay | Published + public + compliance eligible |

**Import does not publish.** `POST /api/supplier/catalog/import` never creates public listings.

## Entitlement

Feature key: `supplier_marketplace_publishing` (boolean).

Target: supplier tenant (`subscriptions.organization_id` = supplier tenant id).

Fallback while supplier billing plans mature:

- `supplier_marketplace_entitlement_grants` manual grant rows (superadmin/ops)
- documented future Stripe/subscription integration

Disabled reasons:

- `supplier_not_active`
- `subscription_missing`
- `plan_missing_feature`
- `subscription_inactive`
- `limit_reached`

Optional limit feature: `supplier_marketplace_listing_limit` (integer).

## Compliance guard

`canPublishSupplierCatalogItemToMarketplace(catalogItemId)` runs on create/publish even when entitlement is enabled.

Blocks:

- Rx / secured / controlled / restricted regulatory classes
- `product_type = medication`
- inactive/discontinued/out-of-stock catalogue rows
- B2B-only compliance markers (`b2b_only`, `requires_review`, `restricted`)
- missing title/category/positive public price

Allows (when complete public data):

- OTC, parapharmacy, cosmetics, wearables, wellness, eligible medical devices

## Publication lifecycle

`supplier_marketplace_listings.status`:

- `draft` → `published` / `unpublished` / `rejected` / `pending_review`

Publish sets:

- `status = published`
- `visibility = public`
- `compliance_status = eligible`

## APIs

Supplier dashboard session:

- `GET /api/supplier/marketplace/entitlement`
- `GET /api/supplier/marketplace/listings`
- `POST /api/supplier/marketplace/listings/from-catalog`
- `PATCH /api/supplier/marketplace/listings/:listingId`
- `POST /api/supplier/marketplace/listings/:listingId/publish`
- `POST /api/supplier/marketplace/listings/:listingId/unpublish`
- `GET /api/supplier/marketplace/catalog/:catalogItemId/publish-guard`

Capabilities:

- `supplier_admin`: `supplier.marketplace.manage`
- `supplier_staff`: `supplier.marketplace.read` only

Prepared API key scopes (not default on existing keys):

- `supplier.marketplace.read`
- `supplier.marketplace.write`
- `supplier.marketplace.publish`

## Public website integration

`GET /api/public/marketplace/listings` merges:

- pharmacy `pharmacy_marketplace_listings`
- supplier `supplier_marketplace_listings`

Public responses exclude B2B procurement fields (MOQ, unit B2B price, pack size, lead time).

## Future phases

- payment settlement / commission payout
- Stripe marketplace checkout ownership
- CPC/boost activation for supplier listings
- external marketplace syndication
- full developer docs: `/developers/supplier-api/marketplace-publishing`
- automatic publication during import (explicitly rejected)
