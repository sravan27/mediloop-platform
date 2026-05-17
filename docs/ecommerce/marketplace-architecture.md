# Marketplace & E-Commerce Architecture

## Purpose

Prepare patient e-commerce and marketplace flows inside `apps/website` without mixing **pharmacy prescription stock** with **public marketplace stock**. Clinical medication data aligns with **FHIR R4** via **HAPI FHIR**; commercial/operational data stays in Mediloop tables.

## FHIR R4 alignment (HAPI FHIR)

Mediloop uses HAPI FHIR as the **interoperability and clinical mapping layer**. FHIR resources describe clinical facts; they **do not** replace operational tables.

### Core resources

| FHIR R4 resource | Mediloop domain |
|------------------|-----------------|
| **Medication** | Internal normalized medication catalog (BDPM / EMA / CNS / optional VIDAL enrichment) |
| **MedicationRequest** | Prescription item / prescribed medication |
| **MedicationDispense** | Pharmacy fulfilment / paid dispensed line |
| **MedicationStatement** | Patient-reported current medication, adherence, dose-taken history (future) |
| **AllergyIntolerance** | Patient allergies / contraindications — input to future interaction, dosage, AI checks |

### Layered architecture

```
External datasets (BDPM / EMA / CNS / optional VIDAL)
        ↓
Mediloop Medication Service
        ↓
Internal normalized medication catalog  ──mirror──►  FHIR Medication
        ↓
Operational domains (Mediloop tables, NOT FHIR):
  • prescription workflow        → MedicationRequest (+ internal prescription rows)
  • pharmacy private inventory   → stock / movements (links to catalog + Rx prep)
  • marketplace enrichment       → marketplace_products (may reference Medication id)
  • B2B supplier catalogue       → b2b_supplier_products
  • pricing, commissions, cart, packaging, delivery
```

**Guiding principle:** `FHIR Medication` is **clinical reference / interoperability**. Marketplace product rows, pharmacy stock, B2B lines, cart, and checkout are **commercial / operational**.

### What FHIR must not replace

- `pharmacy_stock_items` / private pharmacy inventory
- Marketplace product and seller tables
- B2B supplier catalogue and MOQ
- Pricing, commissions, stock movements
- Packaging, delivery tokens, ecommerce cart / checkout

Optional `fhirMedicationId` (or link table) on operational rows points at the HAPI mirror — it does not merge clinical and commercial schemas.

### Prescription fulfilment path (clinical)

```
Medication (catalog reference)
    ↓
MedicationRequest (prescription signed / routed)
    ↓
Pharmacy preparation (operational inbox + private stock)
    ↓
Payment (Stripe order — operational)
    ↓
MedicationDispense (fulfilment recorded; mirrors dispensed line)
    ↓
Packaging / delivery (operational; minimal clinical surface)
```

Marketplace **must not** shortcut this with add-to-cart for prescription medicines.

### Future clinical inputs

- **MedicationStatement** — patient-reported meds and adherence (dose confirmation can feed here later).
- **AllergyIntolerance** — required context before VIDAL, interaction engine, dosage engine, or AI checks.

TypeScript: `apps/website/src/modules/ecommerce/types/fhir.ts`, guards in `compliance/productGuards.ts`.

---

## Three stock/catalogue domains

| Domain | Visibility | Buy flow | Stock owner | FHIR touchpoint |
|--------|------------|----------|-------------|-----------------|
| **Pharmacy private inventory** | Pharmacy staff only | MedicationRequest → prep → payment → MedicationDispense | Pharmacy (`pharmacy_stock_items`) | Medication ref; not marketplace SKU |
| **Public marketplace** | Eligible buyers / reference display | Cart → checkout (future) OR reference-only for Rx | Seller / Mediloop resale | Medication enrichment; Rx = `reference_only` |
| **B2B supplier catalogue** | Approved pharmacy + supplier | Reorder / group orders (future) | Provider / wholesaler | Usually non-patient Medication or device refs |

**Rule:** Normalized catalog = **reference data** (→ FHIR Medication). It is not stock.

---

## Website module layout

```
apps/website/src/modules/ecommerce/
  types/           # domain, fhir.ts, marketplace, cart
  compliance/      # canProductBeAddedToCart, isClinicalReferenceOnly, …
  cart/
  product-catalog/
  checkout/        # placeholder
  b2b/             # placeholder
  seller-portal/   # placeholder
```

Legacy paths under `apps/website/src/app/` re-export from this module during migration.

## Current implementation (reconciliation)

| Area | Status |
|------|--------|
| `/products`, `/products/:id`, `/my-lists` | UI with mock catalog |
| Cart | `localStorage`, sheet drawer (no `/checkout` route) |
| Checkout / Stripe | Stub toast in `CartFooter`; no SDK |
| Rx products in catalog | Badge only; guards ready; UI wiring next |
| HAPI FHIR mirrors | Backend FHIR module; website types document linkage |
| Backend `products.ts` (Supabase fn) | Exists; **not** wired to router |
| Prescription orders | `apps/dashboard` + backend prescriptions module |

## Commercial models

- **marketplace_commission:** Partner lists product; Mediloop **8–15%** per sale.
- **wholesale_resale_margin:** Mediloop resale **15–30%** margin.

## Proposed backend schema (approval required)

Keep clinical and commercial tables separate. Draft:

- `medication_catalog` + FHIR `Medication` mirror/link table
- `marketplace_products` — includes `marketplace_display_mode` (`purchasable` | `reference_only`)
- `marketplace_sellers`, `b2b_supplier_products`, `marketplace_orders`
- Prescription / dispense remain in prescriptions module (→ MedicationRequest / MedicationDispense)

**No** merge with `pharmacy_stock_items` or prescription clinical payloads into marketplace order lines.

## PR roadmap (suggested)

1. Modularize `apps/website`, types, compliance guards, docs (**#55**).
2. FHIR alignment in docs + `reference_only` guards (**this follow-up**).
3. Wire catalog UI to guards + `medicationCatalogId` / FHIR Medication links.
4. Patient prescription **payment status** UX (dashboard / API Stripe flow).
5. Marketplace seller onboarding + commissions.
6. B2B reorder; BDPM/EMA/CNS import pipelines.

## Supplier / Provider Portal

- [supplier-provider-portal-architecture.md](./supplier-provider-portal-architecture.md) — planning RFC
- [supplier-provider-compliance-boundaries.md](./supplier-provider-compliance-boundaries.md)
- [supplier-track-a-p0-foundation.md](./supplier-track-a-p0-foundation.md) — Track A P0 schema + capabilities

## Related code

- FHIR backend: `backend/modules/fhir/`, `tests/backend/fhir/`
- Prescription lifecycle: `tests/utils/prescriptionPlatformStore.ts`
- Pharmacy stock: `backend/modules/prescriptions/`
- Website module: `apps/website/src/modules/ecommerce/`
