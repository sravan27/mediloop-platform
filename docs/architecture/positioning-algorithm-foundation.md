# Positioning algorithm foundation

## Purpose

Mediloop discovery (pharmacies, suppliers, marketplace products) needs a **safe, explainable scoring engine** that combines relevance, operational signals, loyalty, subscription tier, and **capped** visibility boosts — without pay-to-win behavior or clinical ranking for doctors.

Implementation: `backend/modules/positioning/`

Entry point: `computePositioningScore(entity, context)`

## Supported entity types

| Type | Scored in this PR |
|------|-------------------|
| `pharmacy` | Yes |
| `supplier` | Yes |
| `marketplace_product` | Yes |
| `doctor` | **No** — policy only (see below) |

## Safety principles

1. **Eligibility first** — geography, active status, category match, availability, marketplace compliance (no Rx/secured/controlled).
2. **Relevance and distance dominate** — paid boost cannot outweigh a poor geographic or relevance match.
3. **Subscription and loyalty are low-weight** — they nudge, they do not own ranking.
4. **Visibility boost overlay** — reuses `applyVisibilityBoosts()`; max multiplier **1.15**; mandatory Sponsored/Featured/Promoted labels.
5. **No doctor paid ranking** — do not add doctor SKUs or clinical recommendation sponsorship.

## Score components (pharmacy example)

| Component | Default weight (pts) |
|-----------|---------------------|
| Relevance / service match | 25 |
| Distance | 25 |
| Availability / open / delivery | 20 |
| Quality / completeness | 10 |
| Engagement / activity | 8 |
| Loyalty / seniority / referrals | 5 |
| Subscription tier | 5 |
| Visibility boost | overlay (≤ +15%) |

Supplier and marketplace product profiles differ — see `positioningWeights.ts`.

## Subscription score

Tier mapped to 0–5 then scaled into the subscription weight bucket:

- Basic / free / starter → ~1
- Pro / growth / plus → ~3
- Max / enterprise / pharma_max → ~5

Optional `subscriptionPriceCents` provides a capped fallback when tier string is unknown.

## Engagement and loyalty

Optional signals (`engagement`, `tenantAgeDays`, `loyaltyLevel`, `referralCount`). Missing data → **neutral 0.5** partial score (never throws).

## Visibility integration

- Loads active `visibility_campaigns` via `PositioningSearchContext.campaignsByEntityId`
- Delegates overlay to `applyVisibilityBoosts()`
- Paused/expired campaigns ignored
- `boost_products` catalog is the commercial SKU layer; campaigns are the runtime layer (activation in a future PR)

## Explainability

`computePositioningScore` returns:

- `finalScore`, `baseScore`, per-component scores
- `sponsoredLabel`, `campaignId`
- `components`, `labels`, `why[]`, `explanation[]` (debug/admin)

Example `why`: "Nearby pharmacy", "Open now", "Featured visibility campaign".

## Integration and rollout

### Feature flags

| Flag | Default | Effect |
|------|---------|--------|
| `MEDILOOP_POSITIONING_SHADOW_MODE` | `false` | Compute scores + debug comparison; **keep visible legacy sort** |
| `MEDILOOP_POSITIONING_APPLY_PHARMACY_SEARCH` | `false` | Sort registered pharmacies by `finalScore` (requires shadow or scoring path) |
| `MEDILOOP_POSITIONING_ENGINE_ENABLED` | `false` | Legacy global flag; marketplace dev only |

Recommended rollout sequence:

1. Pharmacy finder shadow mode
2. Review explanations / rank deltas
3. Enable pharmacy apply flag
4. Marketplace products
5. Supplier finder
6. Doctors — policy only, very careful

### Pharmacy finder shadow mode (first integration)

**Endpoint:** `POST /api/pharmacy-finder/position` (public; debug gated)

**Dashboard:** `usePharmacyFinder` → `applyPharmacyFinderPositioning()` after legacy merge (Neon + Overpass).

**Default visible sort (unchanged):**

1. Mediloop registered pharmacies first
2. Distance ascending
3. Name A→Z

**Shadow mode (`MEDILOOP_POSITIONING_SHADOW_MODE=true`):**

- Computes `positioningScore` per row in parallel
- Does **not** reorder the list
- Attaches `positioning` metadata (labels when campaigns apply)
- Server logs rank comparison (`currentRank` vs `proposedRank`)
- Debug payload when `debugPositioning=true` and user is superadmin or `DENO_ENV=development`

**Apply mode (`MEDILOOP_POSITIONING_APPLY_PHARMACY_SEARCH=true`):**

- Reorders **registered** (`source=database`) pharmacies by `finalScore` desc
- Tie-break: distance asc, name asc
- OpenStreetMap rows stay in legacy tail order
- UI shows Sponsored / Featured / Promoted badges when present

**Compare rankings (staging):**

```bash
MEDILOOP_POSITIONING_SHADOW_MODE=true
# optional: MEDILOOP_POSITIONING_APPLY_PHARMACY_SEARCH=true
```

Inspect server logs for `[pharmacy-finder-positioning] shadow comparison` or call API as superadmin with `?debugPositioning=true`.

**Monitoring checklist before apply:**

- [ ] Near pharmacies beat distant ones despite boosts
- [ ] Inactive / out-of-region pharmacies score 0 / ineligible
- [ ] Boost uplift ≤ 15% vs base
- [ ] Labels only when campaigns active
- [ ] No doctor SKUs involved

### Other surfaces

Placeholders: `positioningIntegrationPlaceholders.ts`

| Surface | Status |
|---------|--------|
| `find_pharmacy_dashboard` | Wired (shadow/apply flags) |
| `marketplace_products` | Placeholder (`MEDILOOP_POSITIONING_ENGINE_ENABLED`) |
| Supplier / doctor | Not wired |

## Doctor caution policy

Doctors may later receive **non-paid** profile signals (verified, teleconsult enabled). Never:

- Pay to rank first in clinical search
- Sponsor treatment or clinical recommendations

## Future activation plan

1. Wire scorer behind feature flag per surface with shadow logging (`explanation` only).
2. Compare ranking deltas in staging (distance vs boost uplift).
3. Enable purchase → `visibility_campaign` activation.
4. Impression/click telemetry and abuse monitoring (referral gaming, boost stacking).
5. Optional admin UI for score breakdown.

## Monitoring and abuse prevention

- Alert on boost multiplier pinned at 1.15 for > X% of impressions
- Cap referral/loyalty contribution (already weight-limited)
- Audit `visibility_campaign_events` when billing goes live
- Reject doctor paid-rank product keys at catalog seed layer

## Out of scope (this PR)

- Full production rollout on all surfaces
- CPC / auctions / AI ranking
- Stripe boost activation
- Public A/B tests
