# Pharmacy catalog → inventory → marketplace publication

Architecture clarification for pharmacist-facing catalog, stock, and public sellable listings.

## Master professional catalog (`medication_catalog`)

The **medication databank** is the pharmacist’s master reference catalog. It will eventually include:

- Regulated pharmacy products / medications (Rx, secured, controlled)
- Parapharmacy, OTC, wellness, cosmetics, wearables, and public medical devices

It is **not** prescription-only. It is the unified professional catalog for lookup, stock matching, preparation, and substitution.

## Operational inventory (`pharmacy_stock_items`)

Per-pharmacy stock rows link to `medication_catalog` when possible. Inventory is private and operational (quantities, batches, reorder, movements).

## Marketplace publication layer (`pharmacy_marketplace_listings`)

Sellable / public listings are **not** a separate product universe. They are a **compliant publication layer** on top of:

1. `medication_catalog` (master identity + regulatory profile)
2. `pharmacy_stock_items` (tenant stock + pricing)
3. Future partner catalog sources (e.g. supplier B2B) where applicable

Flow:

```
master professional catalog
  → inventory linkage (stock_item ↔ medication_catalog)
  → optional marketplace publication (listing overlay + visibility)
```

Phase C (`pharmacy_marketplace_listings`) stores **public listing metadata** (title, price, visibility) keyed by `stock_item_id`. Eligibility uses explicit catalog profile columns when stock is linked to `medication_catalog`.

## Public visibility (compliance-driven)

| Class | Pharmacist databank | Public marketplace |
|-------|---------------------|--------------------|
| Rx / secured / controlled | Yes (operations) | **Never** (clinical workflow only) |
| OTC / parapharmacy / wellness / eligible devices | Yes | **Potentially** (when published) |

## Catalog marketplace profile (`migration_102`)

On `medication_catalog`:

- `is_otc` — non-prescription pharmacy medicine
- `is_parapharmacy` — parapharmacy / wellness-style product
- `is_marketplace_eligible` — may be managed in pharmacy marketplace when linked to stock
- `marketplace_block_reason` — `prescription_required` | `secured_prescription` | `controlled_substance`

Derived on import/backfill via `medicationCatalogMarketplaceProfile.ts`. Marketplace SQL and compliance prefer these columns when `medication_catalog_id` is set on stock.

### Dev database (after pull)

Apply both marketplace migrations on your dev DB (idempotent):

```bash
cd backend
deno run -A scripts/apply-pharmacy-catalog-marketplace-migrations.ts
```

Without migration 102, medication-catalog and facet APIs fail with `column "is_otc" does not exist`.

## Boundaries to preserve

- Do **not** merge `medication_catalog` browse with marketplace management UI (different jobs).
- Do **not** use platform `catalog_products` (Neon storefront seed) as per-pharmacy sellable inventory.
- Do **not** expose Rx/secured/controlled rows in marketplace management or public listing APIs.
