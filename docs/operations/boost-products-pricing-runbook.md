# Boost products pricing runbook

## Prerequisites

1. Apply `migration_114_visibility_campaigns.sql`
2. Apply `migration_115_boost_products.sql`
3. Seed visibility templates: `cd backend && deno task seed-visibility-boosts`
4. Seed boost catalog: `cd backend && deno task seed-boost-products`

Both seeds are idempotent.

## Phase 1 product list (EUR)

| Key | Name | Price | Period |
|-----|------|-------|--------|
| `featured_pharmacy_profile` | Featured Pharmacy | €49 | month |
| `express_delivery_highlight` | Express Delivery Highlight | €29 | month |
| `extended_hours_highlight` | Extended Hours Highlight | €19 | month |
| `pharmacy_service_highlight` | Pharmacy Service Highlight | €19 | month (per category) |
| `marketplace_featured_seller` | Marketplace Featured Seller | €79 | month |
| `featured_supplier` | Featured Supplier | €199 | month |
| `sponsored_supplier_product` | Sponsored Supplier Product | €49 | week |
| `seasonal_supplier_campaign` | Seasonal Supplier Campaign | €299 | campaign (30d) |
| `supplier_category_placement` | Supplier Category Placement | €149 | month |
| `sponsored_marketplace_product` | Sponsored Marketplace Product | €19 | week |
| `featured_marketplace_product` | Featured Marketplace Product | €29 | week |
| `category_featured_product` | Category Featured Product | €79 | month |

## Doctors excluded

No doctor pay-to-rank SKUs are seeded. Doctor profile visibility remains policy-only until a compliant product definition is approved.

## Safe copy rules

Use: Featured Pharmacy, Sponsored Marketplace Product, Express Delivery Highlight.

Avoid: “Best doctor”, “Medically recommended”, “Guaranteed first position”, “Rank #1”, “Preferred clinical choice”.

Every description must state that boosts only apply within eligible results and never override compliance, geography, availability, or safety rules.

## Mapping to visibility campaigns

Each `boost_products.key` maps to `visibility_template_key` → platform `visibility_campaigns.metadata.template_key`.

Future activation flow:

1. Purchase (Stripe / Neon billing — not in this PR)
2. Create `visibility_campaign` instance from template + tenant/product target
3. Enforce `duration_days`, budgets, caps
4. Track `visibility_campaign_events`
5. Apply `applyVisibilityBoosts()` on discovery surfaces (with labels)

Helper: `visibilityTemplateKeyForBoostProduct()` in `backend/modules/visibility/services/boostProductCampaignMapping.ts`.

## Decommissioned Supabase boost paths

**Deprecated (do not use for new work):**

- Table `boost_prices` (Supabase)
- Table `boosts` + RPCs `get_active_boost`, `extend_boost`
- Edge function `create-delivery-payment` for `type: 'boost'` cart lines
- Route `/manage-boosts` (archived page; link removed from Subscription tab)

**Current dashboard behavior:**

- Upgrade → Boosts loads `GET /api/boost-products` (Neon)
- CTAs: “Activation coming soon” / Contact Mediloop
- Cart checkout blocks legacy boost line items

Archived reference: `archive/legacy-supabase-domain/pages/ManageBoostsPage.tsx`

## APIs

- `GET /api/boost-products?ownerType=pharmacy|supplier&targetEntityType=...`
- `GET /api/superadmin/boost-products`
- `PATCH /api/superadmin/boost-products/:id` (price, active flag, metadata)

## Verify

```bash
cd backend && deno test --allow-env ../tests/backend/visibility/boostProductCatalog.test.ts
cd backend && deno test --allow-env ../tests/backend/visibility/boostProductService.test.ts
```
