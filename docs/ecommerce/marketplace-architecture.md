# Marketplace & E-Commerce Architecture

## Purpose

Prepare patient e-commerce and marketplace flows inside `apps/website` without mixing **pharmacy prescription stock** with **public marketplace stock**. This document is the reconciliation baseline after PR #54 (prescription platform stabilization).

## Three stock/catalogue domains

| Domain | Visibility | Buy flow | Stock owner |
|--------|------------|----------|-------------|
| **Pharmacy private inventory** | Pharmacy tenant staff only | Prescription → preparation → payment → delivery | Pharmacy (`pharmacy_stock_items`) |
| **Public marketplace** | Eligible buyers per product rules | Marketplace cart → checkout (future) | Seller or Mediloop resale inventory |
| **B2B supplier catalogue** | Approved pharmacies + approved suppliers | Group / reorder orders (future) | Provider / wholesaler |

**Rule:** The normalized medication catalog (BDPM / EMA / CNS → Mediloop Medication Service) is **reference data only**. It enriches product metadata; it is not stock.

```
BDPM / EMA / CNS
       ↓
Mediloop Medication Service
       ↓
Internal normalized catalog
       ↓
Optional: VIDAL, AI checks, interactions, dosage engine
       ↓
├── Prescription engine
├── Pharmacy private inventory (stock)
└── Marketplace product enrichment (no Rx direct sale)
```

## Website module layout

```
apps/website/src/modules/ecommerce/
  types/           # ProductVisibility, regulation, commission models
  compliance/      # canProductBeAddedToCart, requiresPrescriptionFlow, …
  cart/            # CartContext, ListsContext, cart UI
  product-catalog/ # ProductsPage, ProductDetailPage, wishlists
  checkout/        # (placeholder) payment UX — not in scope yet
  b2b/             # (placeholder) supplier reorder
  seller-portal/   # (placeholder) partner listing
  routes.tsx       # Route lazy imports for App.tsx
  index.ts         # Public module API
```

Legacy paths under `apps/website/src/app/` re-export from this module during migration.

## Current implementation (reconciliation)

| Area | Status |
|------|--------|
| `/products`, `/products/:id`, `/my-lists` | UI with mock catalog |
| Cart | `localStorage`, sheet drawer (no `/checkout` route) |
| Checkout / Stripe | Stub toast in `CartFooter`; no SDK |
| Rx products in catalog | Badge only; **not** enforced via compliance guards in UI yet |
| Backend `products.ts` (Supabase fn) | Exists; **not** wired to router |
| Prescription orders | `apps/dashboard` + backend prescriptions module |

## Commercial models

- **marketplace_commission:** Partner lists product; Mediloop takes **8–15%** per sale.
- **wholesale_resale_margin:** Mediloop buys/agrees supply; **15–30%** resale margin.

## Proposed backend schema (approval required — not in this PR)

Future tables should keep domains separate. Draft for review:

- `marketplace_products` — public listings (`visibility = public_marketplace`)
- `marketplace_sellers` — partner/pharmacy seller profiles
- `b2b_supplier_products` — supplier catalogue lines + MOQ
- `marketplace_orders` / `marketplace_order_lines` — commercial orders (GDPR-minimal health fields)
- **No** merge with `pharmacy_stock_items` or `prescription_orders`

Pharmacy stock remains in the prescriptions/pharmacy module. Marketplace orders must not duplicate prescription clinical payloads.

## PR roadmap (suggested)

1. **This PR** — modularize `apps/website`, types, compliance guards, docs.
2. Wire catalog UI to compliance guards + medication reference ids.
3. Patient prescription **payment status** UX (link to existing Stripe order flow in dashboard/API).
4. Public marketplace seller onboarding + commission engine.
5. B2B supplier reorder + low-stock proposals.
6. Medication catalog import pipelines (BDPM/EMA/CNS).

## Related code

- Prescription lifecycle harness: `tests/utils/prescriptionPlatformStore.ts`
- Pharmacy stock: `backend/modules/prescriptions/` (stock repositories)
- Website entry: `apps/website/src/app/App.tsx` → `@/modules/ecommerce` routes
