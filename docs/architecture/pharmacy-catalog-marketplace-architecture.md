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

Phase C (`pharmacy_marketplace_listings`) stores **public listing metadata** (title, price, visibility) keyed by `stock_item_id`. Eligibility is derived from catalog compliance flags and stock status today; it should converge on explicit catalog fields over time.

## Public visibility (compliance-driven)

| Class | Pharmacist databank | Public marketplace |
|-------|---------------------|--------------------|
| Rx / secured / controlled | Yes (operations) | **Never** (clinical workflow only) |
| OTC / parapharmacy / wellness / eligible devices | Yes | **Potentially** (when published) |

## Suggested future catalog fields (not required for Phase C)

On `medication_catalog` (or a thin profile extension):

- `is_otc`
- `is_parapharmacy`
- `is_marketplace_eligible`
- `marketplace_block_reason`

These would centralize eligibility instead of inferring only from `prescription_required`, `requires_secure_flow`, and `is_controlled`.

## Boundaries to preserve

- Do **not** merge `medication_catalog` browse with marketplace management UI (different jobs).
- Do **not** use platform `catalog_products` (Neon storefront seed) as per-pharmacy sellable inventory.
- Do **not** expose Rx/secured/controlled rows in marketplace management or public listing APIs.
