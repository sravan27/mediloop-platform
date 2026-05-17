# E-Commerce Compliance Boundaries

## FHIR vs operational data

Mediloop uses **HAPI FHIR (R4)** for clinical interoperability. Marketplace and stock systems are **operational** and must stay separate.

| Layer | Examples | Must not |
|-------|----------|----------|
| **FHIR (clinical)** | Medication, MedicationRequest, MedicationDispense, MedicationStatement, AllergyIntolerance | Hold stock qty, prices, commissions, cart lines |
| **Operational (commercial)** | Marketplace products, pharmacy stock, B2B catalogue, orders, cart, delivery | Replace prescription or dispense clinical records |

Link operational rows to FHIR ids where needed; do not collapse schemas.

---

## Prescription medicines

Regulation types `prescription_required` and `secured_prescription_required`:

- **Must not** be directly purchasable from the public marketplace (no add-to-cart).
- May appear on the marketplace only as **`reference_only`** display tied to FHIR **Medication** (informational; not a SKU checkout).
- **Must not** bypass: **MedicationRequest** → pharmacy preparation → payment → **MedicationDispense** → packaging → delivery.

Enforced via `requiresPrescriptionFlow()`, `isClinicalReferenceOnly()`, and `canProductBeAddedToCart()` in  
`apps/website/src/modules/ecommerce/compliance/productGuards.ts`.

### FHIR workflow (required path)

1. **Medication** — normalized catalog / mirror (reference).
2. **MedicationRequest** — created when prescription is prescribed/signed (internal prescription item).
3. Pharmacy preparation — uses **private inventory** (operational), not marketplace cart.
4. Payment — operational order (Stripe); not marketplace checkout for Rx.
5. **MedicationDispense** — records fulfilled/paid dispensed items.
6. Packaging / delivery — operational; delivery UI stays minimal (no diagnosis, Rx QR, adherence on scan surfaces).

---

## Pharmacy private inventory

`visibility = private_pharmacy_inventory`:

- Visible only to pharmacy tenant staff.
- Not a public marketplace listing.
- Stock deductions via prescription preparation (operational), not ecommerce cart.
- May reference **Medication** id; stock quantities live only in pharmacy tables.

---

## Public marketplace

Allowed purchasable types (when legal): parapharmacy, wellness, devices, wearables, fitness, OTC, supplements, cosmetics, partner goods.

**Prescription-tied rows:** `marketplaceDisplayMode = reference_only` only — display, never cart.

`pharmacy_only` — not sold via generic patient marketplace cart (future dedicated channel).

---

## B2B supplier catalogue

`visibility = b2b_supplier_catalogue`:

- Buyers: approved pharmacy tenants.
- Sellers: approved suppliers.
- Replenishment / group orders — separate from patient cart and from MedicationRequest fulfilment.

---

## MedicationStatement & adherence (future)

Patient-reported medication and dose-taken history should map to **MedicationStatement**, not marketplace orders. Dose confirmation / adherence features must not write commercial checkout data as if it were a dispense.

---

## AllergyIntolerance (future clinical safety)

Before VIDAL enrichment, interaction checks, dosage engine, or AI medication advice:

- Resolve patient **AllergyIntolerance** (and relevant contraindications).
- Do not rely on marketplace product copy alone for safety.

---

## Delivery & privacy (platform-wide)

Delivery-facing surfaces must **not** expose:

- Medication names beyond minimal operational need in controlled backend scan flows
- Diagnosis or prescription data
- Patient address beyond delivery need
- Adherence data or MedicationStatement detail
- Official prescription QR payloads

Product pages must distinguish:

- Public purchasable product
- Reference-only product (FHIR Medication info, no cart)
- Pharmacy-only product
- B2B supplier product

---

## Official integrations

- No fake CPAM / CNS / DSP status.
- No fake official prescription QR.
- Official integration flags behind feature flags.

---

## GDPR / HDS

- Minimize health data on marketplace surfaces.
- Separate commercial orders from clinical prescription / FHIR resources.
- No prescription or MedicationRequest ids in public marketplace analytics.
- Audit trail for regulated purchases (future backend).
- Tenant/workspace boundaries and role-based visibility.

---

## Analytics

Marketplace events: product reference ids, commercial order ids only — not prescription ids, MedicationRequest ids, diagnosis codes, or full medication lists from clinical records.
