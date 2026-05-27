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

**Default: off**

```bash
MEDILOOP_POSITIONING_ENGINE_ENABLED=false
```

Placeholders: `positioningIntegrationPlaceholders.ts`

| Surface | Allowed when enabled |
|---------|---------------------|
| `marketplace_products` | Yes (dev only) |
| All others | No (legacy sort preserved) |

`maybeRankDiscoveryResults()` returns `positioning: null` when disabled so existing find-pharmacy / public directory behavior is unchanged.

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
