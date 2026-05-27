# Subscription catalog — migrations, seeds, verification

## Migrations (schema)

Apply on Neon in this order:

| Order | File | Purpose |
|------:|------|---------|
| 0 (if needed) | `migration_015a_rename_legacy_catalog_tables.sql` | Rename legacy `features` / `plans` without `key` column |
| 1 | `migration_015_subscription_catalog.sql` | `features`, `services`, `plans`, `plan_features`, `plan_services`, `subscriptions` |
| 2 (if needed) | `migration_016_plan_junctions_repoint.sql` | Fix FKs after 015a |
| 3 | `migration_031_plan_marketing_items.sql` | Per-plan marketing bullets (`plan_marketing_items`) |

**Not** subscription pricing: `migration_014_role_categories_table.sql` (RBAC), `migration_032_role_dashboard_access.sql` (dashboard routes).

## Seed data (per-role plans)

Migrations do **not** insert tier rows. Run:

```bash
# Baseline features + generic starter/pro/enterprise
deno task seed-subscription-system

# Patient / doctor / pharmacist / clinic tiers from workbook (requires Python + openpyxl)
deno task seed-subscription-plans-xlsx

# Pharmacy marketplace publishing on Pharma Max (idempotent; safe after xlsx reseed)
deno task seed-pharmacy-marketplace-publishing
```

After seeding, the **doctor** role should list **4** plans (Solo, Cabinet Pro, Cabinet AI, Cabinet Max). One card named "Doctor" means tiers were collapsed — re-run the xlsx seed (parser must use the **Plan** column, not **Role**).

Workbook: `backend/mediloop_exact_plans_en.xlsx`  
Analysis: `docs/subscription-plans-xlsx-seed-analysis.md`

## Verify database + API

```bash
# DB counts + per-role plan breakdown (5s API smoke if backend is up)
deno task -c backend/deno.json verify-subscription-catalog

# DB only — skip HTTP check (faster when API is not running)
SKIP_API_SMOKE=1 deno task -c backend/deno.json verify-subscription-catalog
```

The script calls `postgresService.close()` on exit. If an older copy hung forever, it was usually an open DB pool or `fetch` waiting on a stopped API — both are fixed in current `verifySubscriptionCatalog.ts`.

Manual SQL (Neon console):

```sql
SELECT metadata->>'target_role' AS role, COUNT(*) AS plans
FROM plans
WHERE status = 'active' AND is_public = true
GROUP BY 1 ORDER BY 1;

SELECT COUNT(*) FROM plan_marketing_items;
```

Public API (no auth):

```http
GET /api/subscriptions/plans?role=doctor
GET /api/subscriptions/plans?role=patient
```

## Pharmacy marketplace publishing

| Item | Detail |
|------|--------|
| Feature | `pharmacy_marketplace_publishing` (boolean) |
| Default plan | **Pharma Max** (`pharmacist_pharma_max`) |
| Seed | `deno task seed-pharmacy-marketplace-publishing` |
| Migration | `migration_113_pharmacy_marketplace_listing_lifecycle.sql` |
| Architecture | `docs/architecture/pharmacy-marketplace-publishing.md` |

**Prerequisite:** subscription catalog migrations (`015` / `015a` + `031`) must be applied first. If the seed fails with `column "key" of relation "features" does not exist`, run the subscription catalog migrations and `seed-subscription-plans-xlsx`, then re-run the marketplace seed.

Pharma Stock may receive marketplace publishing later via manual `plan_features` — not seeded by default.

## Frontend

- **Upgrade → Plans** (`PlansTab`) loads `GET /api/subscriptions/plans?role=…` from the signed-in user’s role.
- **Pharmacy marketplace** (`/pharmacy/marketplace`) shows entitlement + upgrade CTA when the feature is missing.
- Checkout / Stripe wiring is separate (`Billing`, pharmacy subscription routes).

## Troubleshooting

| Symptom | Fix |
|---------|-----|
| `features exists but has no "key" column` | Run `015a`, then `015` |
| `plan_features_plan_id_fkey` errors on seed | Run `016` |
| Plans exist but cards have no bullets | Run `031` + `seed-subscription-plans-xlsx` |
| Empty list for a role | Re-run xlsx seed; check `metadata.target_role` |
| Upgrade page empty, API works | Hard refresh; confirm `VITE_API_URL` / Vite proxy to `:8000` |
