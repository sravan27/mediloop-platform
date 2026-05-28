# Supplier finder & positioning foundation

## Goals

Give pharmacies a **safe, read-only supplier discovery surface** to browse approved B2B wholesalers, understand categories and fulfilment signals, and see **transparent** Featured / Sponsored / Promoted labels — without enabling procurement, pay-to-win ranking, or exposure of non-approved tenants.

## Surfaces

| Surface | Path |
|---------|------|
| Dashboard | `/pharmacy/find-suppliers` (alias `/suppliers/discover`) |
| API | `GET /api/suppliers/discover`, `POST /api/suppliers/discover/search` |

Pharmacy roles only: `pharmacist`, `pharmacy_owner`, `superadmin`.

## Supplier eligibility

A supplier appears in discovery only when **all** hold:

1. `supplier_tenants.status = 'active'` (not `pending` or `suspended`)
2. `public.tenants.is_active` and `tenant_type = 'supplier'`
3. Latest `supplier_applications` row for the tenant is `tenant_created` or `onboarded` with `created_supplier_tenant_id` set

Excluded: draft applications, rejected intake, suspended suppliers, unprovisioned applications, inactive tenants.

Optional request filters: `category`, `country`, `featuredOnly`, `marketplaceEnabled`, `expressDelivery`, `otcOnly`, `searchQuery`.

## Positioning integration

Supplier finder uses `computePositioningScore()` with entity type **`supplier`** and weights from the positioning foundation (PR #146).

### Environment flags

| Flag | Default | Effect |
|------|---------|--------|
| `MEDILOOP_SUPPLIER_POSITIONING_SHADOW_MODE` | `false` | Compute scores; keep **legacy** sort; log shadow comparison |
| `MEDILOOP_SUPPLIER_POSITIONING_APPLY` | `false` | Reorder visible list by `finalScore` |

Shadow and apply are independent of pharmacy finder flags (`MEDILOOP_POSITIONING_SHADOW_MODE`, `MEDILOOP_POSITIONING_APPLY_PHARMACY_SEARCH`).

### Legacy sort (default visible order)

1. Category relevance (when category filter present)
2. Geography (country match when `country` filter present)
3. Company name ASC

Apply mode overrides ordering only when `MEDILOOP_SUPPLIER_POSITIONING_APPLY=true`.

## Visibility boosts (supplier)

Integrated campaign types (active window, capped multiplier ≤ **1.15**):

- `featured_supplier` → **Featured**
- `seasonal_campaign` (supplier target) → **Sponsored**
- `category_placement` with `metadata.scope = supplier_category` → **Sponsored** / **Promoted** per campaign label
- `sponsored_supplier_product` applies at **product** level (catalog), not supplier directory cards

Rules:

- No boost without an **active** campaign in its date range
- No hidden boosting — labels exposed on cards
- Category / relevance / availability guards run **before** boosts
- Weak boosts cannot beat strong category + relevance (see positioning tests)

## Debug / admin

`?debugPositioning=true` returns `positioningDebug` and `comparisonSummary` only when:

- Supplier shadow or apply flag is enabled, **and**
- `DENO_ENV` / `NODE_ENV` is `development` | `dev` | `test`, **or**
- Caller is `superadmin` with the debug query param

Normal pharmacy users never receive score components or rank diffs.

## Response shape (summary)

Each supplier item includes: ids, names, logo placeholder, categories, country/region, delivery capabilities, fulfilment indicators, marketplace/B2B flags, visibility labels, optional positioning metadata (shadow), `orderingAvailable: false`, and `contactEmail` for the contact CTA.

## Out of scope (this foundation)

- Procurement / purchase orders beyond existing supplier-order track
- Invoices, warehouse routing, delivery orchestration
- Supplier analytics dashboard, AI recommendations, CPC auctions
- Automatic reordering, payment settlement

## Roadmap

1. **Ordering** — pharmacy-initiated B2B cart/checkout from discover cards
2. **Procurement** — approvals, budgets, contract pricing
3. **Warehouse routing** — multi-site fulfilment
4. **Analytics** — supplier performance and campaign ROI
5. **Supplier campaigns** — self-serve boost purchase tied to `boost_products`
6. **Pharmacy–supplier relationships** — link `pharmacy_supplier_relationships` to gated catalog access

## Related docs

- [Positioning algorithm foundation](./positioning-algorithm-foundation.md)
- [Visibility boosts & sponsored placements](./visibility-boosts-sponsored-placements.md)
