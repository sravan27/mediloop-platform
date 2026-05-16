# E-Commerce Compliance Boundaries

## Prescription medicines

Products with regulation type `prescription_required` or `secured_prescription_required`:

- **Must not** be directly purchasable from the public marketplace.
- **Must not** expose “Add to cart” on patient-facing public catalog.
- **Only** flow: prescription → pharmacy preparation → payment → packaging → delivery.

Enforced in code via `requiresPrescriptionFlow()` and `canProductBeAddedToCart()` in  
`apps/website/src/modules/ecommerce/compliance/productGuards.ts`.

## Pharmacy private inventory

`visibility = private_pharmacy_inventory`:

- Visible only to pharmacy tenant staff.
- Not listed on public marketplace.
- Stock deductions tied to prescription preparation (backend), not marketplace cart.

## Public marketplace

Allowed product types (when legally permitted): parapharmacy, wellness, devices, wearables, fitness, OTC, supplements, cosmetics, partner goods.

`pharmacy_only` items require pharmacy buyer context; they must not appear as generic patient checkout SKUs without role checks.

## B2B supplier catalogue

`visibility = b2b_supplier_catalogue`:

- Buyers: approved pharmacy tenants only.
- Sellers: approved provider/partner tenants.
- Used for replenishment and group orders — separate from patient cart.

## Delivery & privacy (platform-wide)

Delivery-facing surfaces must **not** expose:

- Medication names (beyond minimal operational need in backend scan flows)
- Diagnosis or prescription data
- Patient address beyond delivery system requirements
- Adherence data
- Official prescription QR payloads

Product pages must distinguish:

- Public product
- Pharmacy-only product
- Prescription-only reference (not for direct sale)
- B2B supplier product

## Official integrations

- No fake CPAM / CNS / DSP status.
- No fake official prescription QR.
- Future official integration flags stay behind feature flags.

## GDPR / HDS

- Minimize health data on marketplace surfaces.
- Separate commercial order data from clinical prescription records.
- Do not leak prescription identifiers into public marketplace analytics.
- Audit trail for regulated product purchases (future backend).
- Respect tenant/workspace boundaries and role-based visibility.

## Analytics

Marketplace events must not include prescription ids, diagnosis codes, or full medication lists from clinical records. Use product reference ids and commercial order ids only.
