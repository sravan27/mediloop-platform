# E-Commerce module (`apps/website`)

Patient marketplace UX lives here until a future extract to `apps/ecommerce` or `packages/ecommerce-core`.

## Boundaries

- **Pharmacy private inventory** → backend `pharmacy_stock_items` + prescription workflow (not this cart).
- **Public marketplace** → this module’s catalog + cart (future checkout).
- **B2B supplier catalogue** → `b2b/` placeholder.

See `docs/ecommerce/marketplace-architecture.md` and `docs/ecommerce/compliance-boundaries.md`.

**FHIR (HAPI R4):** Clinical medication data maps to Medication / MedicationRequest / MedicationDispense / MedicationStatement / AllergyIntolerance. Marketplace stock and cart stay operational — see `types/fhir.ts`.

## Structure

| Path | Role |
|------|------|
| `types/` | Domain enums + marketplace product shapes |
| `compliance/` | `canProductBeAddedToCart`, prescription flow guards |
| `cart/` | CartContext, ListsContext, cart drawer UI |
| `product-catalog/` | Products list, detail, wishlists |
| `checkout/` | Placeholder — marketplace payment in a later PR |
| `prescription-orders/` | Patient pharmacy order list, status timeline, Stripe payment (not cart) |
| `b2b/` | Placeholder — supplier reorder |
| `seller-portal/` | Placeholder — partner listings |

## Current maturity

- Mock catalog at `/products`
- Cart in `localStorage` + sheet (no `/checkout` route)
- Compliance guards implemented; catalog UI wired (PR #57)
- Prescription order payment/status at `/my-prescription-orders` (uses Mediloop API, not cart)
