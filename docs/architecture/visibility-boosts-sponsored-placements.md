# Visibility boosts and sponsored placements

## Business rationale

Mediloop needs a **generic, reusable visibility system** so pharmacies, suppliers, and marketplace products can be highlighted without compromising healthcare safety or user trust. Boosts support discovery and commercial partnerships while keeping clinical search integrity.

## Healthcare safety policy

Visibility boosts are **ranking overlays only** within an already eligible result set. They must **never**:

- Bypass geographic filters
- Override specialty or category relevance
- Ignore availability requirements
- Override prescription, secured, or controlled-substance compliance
- Skip pharmacy or supplier operational status checks
- Hide sponsorship (every boosted surface shows **Sponsored**, **Featured**, or **Promoted**)

**Maximum boost multiplier:** `1.15` (15% uplift). Payment alone cannot force rank #1.

## Data model

- `visibility_campaigns` — campaign definition, targeting, schedule, label, capped `boost_weight`
- `visibility_campaign_events` — impression / click / conversion telemetry (foundation for future billing)
- `boost_products` — monetized SKU catalog (price, billing period, `visibility_template_key`); see [boost products runbook](../operations/boost-products-pricing-runbook.md)

Public catalog API: `GET /api/boost-products` (active products only).

Superadmin API (foundation):

- `GET /api/superadmin/visibility-campaigns`
- `POST /api/superadmin/visibility-campaigns`
- `PATCH /api/superadmin/visibility-campaigns/:id`
- `POST /api/superadmin/visibility-campaigns/:id/activate`
- `POST /api/superadmin/visibility-campaigns/:id/pause`

Ranking helper: `applyVisibilityBoosts(baseResults, context)` in `backend/modules/visibility/services/visibilityBoostRankingService.ts`.

## Pharmacy boost types (seeded templates)

| Template | Label | Purpose |
|----------|-------|---------|
| `featured_pharmacy_profile` | Featured | Highlighted local pharmacy profile |
| `express_delivery_highlight` | Featured | Express delivery under 4h |
| `extended_hours_highlight` | Featured | Nights/weekends/holidays |
| `pharmacy_service_highlight` | Featured | Vaccination, tests, telepharmacy, chronic follow-up |
| `marketplace_featured_seller` | Sponsored | Pharmacies with eligible marketplace products |

## Supplier boost types (seeded templates)

| Template | Label | Purpose |
|----------|-------|---------|
| `featured_supplier` | Featured | Supplier directory / ordering portal |
| `sponsored_supplier_product` | Sponsored | Sponsored catalog placement |
| `seasonal_supplier_campaign` | Sponsored | Seasonal campaigns |
| `category_placement` | Sponsored | Category preferred placement |

## Marketplace product boost types (seeded templates)

| Template | Label | Guards |
|----------|-------|--------|
| `sponsored_marketplace_product` | Sponsored | `compliance_status = eligible`, no Rx/secured/controlled |
| `featured_marketplace_product` | Featured | Same public-safe guards |
| `category_featured_product` | Featured/Sponsored | Configurable label; public-safe only |

## Doctor boost caution

**Not seeded in this release.** Future doctor features may include subtle profile signals only:

- Verified profile
- Teleconsult enabled
- Enhanced profile
- Featured availability

**Never:**

- Pay to rank first in clinical search
- Sponsor clinical recommendations or treatment suggestions

## Sponsored label requirement

Any boosted public result must expose `sponsoredLabel` (`sponsored` | `featured` | `promoted`) plus `campaignId` and `boostWeight` for auditability. Silent boosting is forbidden.

## Seed and operations

```bash
# Apply migrations 114 + 115 (via your normal migration runner)
# Then:
cd backend && deno task seed-visibility-boosts
cd backend && deno task seed-boost-products
```

Seeds are idempotent (`metadata.template_key` on campaigns; `key` on boost products).

## Supabase boost decommission

Legacy Supabase `boost_prices`, `boosts`, `get_active_boost`, and checkout via `create-delivery-payment` for boost cart lines are **deprecated**. The dashboard Upgrade → Boosts tab reads Neon `boost_products` instead. See the runbook for details.

## Positioning algorithm

Discovery ranking uses `computePositioningScore()` in `backend/modules/positioning/` (see [positioning-algorithm-foundation.md](./positioning-algorithm-foundation.md)). Visibility boosts apply as a **capped overlay** on an eligibility-filtered base score. The engine is **off by default** (`MEDILOOP_POSITIONING_ENGINE_ENABLED=false`).

## Integration surfaces (placeholders)

Ranking integration is **disabled by default** in UAT (`visibilityIntegrationPlaceholders.ts`):

- Public pharmacy search
- Public doctor/pharmacy discovery
- Marketplace `/products`
- Supplier ordering portal
- Pharmacy marketplace listings
- Supplier product catalog

Enable per surface only after campaign targeting and compliance hooks are validated.

## Future roadmap

- Campaign budgets and spend caps (fields exist: `budget_cents`, `max_impressions`, `max_clicks`)
- Impression/click billing and reporting
- Promoted listing self-service for pharmacies/suppliers
- Assisted discovery campaigns
- **No** clinical recommendation sponsorship
- **No** external ad network integration in core search

## Out of scope (this PR)

- Full ad billing / Stripe usage-based charging
- Real-time campaign auctions
- AI ranking
- Doctor aggressive paid ranking
- Automatic clinical recommendations
