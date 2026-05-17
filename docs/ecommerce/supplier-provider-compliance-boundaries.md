# Supplier / Provider Portal — Compliance & Data Boundaries

| Field | Value |
|-------|--------|
| **Status** | RFC — planning only |
| **Companion** | [supplier-provider-portal-architecture.md](./supplier-provider-portal-architecture.md) |
| **Extends** | [compliance-boundaries.md](./compliance-boundaries.md) |

This document defines **non-negotiable boundaries** for supplier/provider portals. Implementation PRs must include tests that enforce these rules at the **API layer** (not only frontend guards).

---

## 1. Scope of regulated activity

| Activity | Regulated? | Portal surface |
|----------|------------|----------------|
| B2B wholesale to pharmacies | Yes (traceability, product classification) | Supplier portal Track A |
| Public marketplace (OTC, para-pharma, devices) | Yes (consumer sales rules) | Seller portal Track B |
| Prescription fulfilment to patients | **Clinical workflow** | Pharmacy dashboard — **not** supplier portal |
| Patient marketplace checkout for Rx | **Prohibited** | Reference-only display |

---

## 2. Pharmaceutical vs para-pharma classification

Use `ProductRegulationType` (`apps/website/src/modules/ecommerce/types/domain.ts`) on **every** commercial SKU (B2B and marketplace).

### 2.1 Prescription classes

| Type | Public marketplace | B2B catalogue | Patient cart |
|------|-------------------|---------------|--------------|
| `prescription_required` | **reference_only** only | Allowed if pharmacy buyer + approved relationship | **Blocked** |
| `secured_prescription_required` | **reference_only** only | Stricter review; may require contract | **Blocked** |
| `pharmacy_only` | **Not listed** | Allowed B2B with review | **Blocked** |

Enforcement functions (extend server-side from):

- `requiresPrescriptionFlow()`
- `isClinicalReferenceOnly()`
- `canProductBeAddedToCart()`
- `canProductBePubliclyListed()`

Path: `apps/website/src/modules/ecommerce/compliance/productGuards.ts`

### 2.2 Para-pharma / OTC / wellness

| Type | Public marketplace | B2B catalogue |
|------|-------------------|---------------|
| `otc`, `parapharmacy`, `wellness`, `supplement`, `cosmetic`, `medical_device`, … | Purchasable when legally allowed + review | Allowed with standard review |

### 2.3 Devices & non-drug goods

May lack `medication_catalog_id`. Still require:

- `regulation_type`
- `visibility`
- Audit on create/update

---

## 3. Three-domain isolation (enforcement matrix)

| Data / action | Pharmacy private stock | B2B supplier catalogue | Public marketplace |
|---------------|:---------------------:|:----------------------:|:------------------:|
| Visible to pharmacy staff | ✓ | ✓ (if relationship) | ✓ (public SKUs) |
| Visible to supplier staff | — | ✓ (own SKUs only) | ✓ (own listings only) |
| Visible to anonymous public | — | **✗** | ✓ (non-Rx purchasable) |
| Visible to patient | — | **✗** | ✓ (eligible SKUs) |
| Deduct stock qty | ✓ (adjust/dispense/receive) | — | ✓ (marketplace order) |
| Create MedicationRequest | ✓ | **✗** | **✗** |
| Appears in `GET /api/catalog/tree` (legacy) | **✗** without migration | **✗** | ✓ |

**Leak prevention checklist (per API PR):**

- [ ] Query filters include `visibility = …` and tenant id
- [ ] Integration test: B2B SKU id returns 404 on public marketplace route
- [ ] Integration test: `private_pharmacy_inventory` never returned to supplier APIs

---

## 4. Supplier must not see patient or clinical data

### 4.1 Forbidden fields on supplier-facing APIs

Suppliers **must never** receive (even read-only):

| Category | Examples |
|----------|----------|
| Patient identity | `patient_id`, name, DOB, national id, contact |
| Prescription clinical | `prescription_id`, diagnosis, posology, prescriber notes, MedicationRequest payload |
| Fulfilment clinical | MedicationDispense clinical details tied to a patient |
| Adherence | Dose confirmations, MedicationStatement, adherence scores |
| Security tokens | Prescription QR, delivery QR payloads, payment session secrets |
| Pharmacy patient orders | `pharmacy_orders` lines tied to patient checkout |

### 4.2 Allowed fields on supplier-facing order APIs

| Field | Notes |
|-------|-------|
| `supplier_order.id` | PO identifier |
| Buyer reference | Pharmacy **legal name** or opaque `buyer_account_code` (configurable) |
| Ship-to | Pharmacy depot address for delivery — **not** patient address |
| Line items | SKU, description, qty ordered/received, unit of sale |
| Status / timestamps | Operational only |
| Internal notes | Pharmacy → supplier notes field only if explicitly shared |

### 4.3 Automated enforcement

- **DTO layer:** separate `SupplierOrderView` type from `PharmacySupplierOrderDetail` — no shared “full” type.
- **Contract tests:** snapshot forbidden keys (`patientId`, `prescriptionId`, `diagnosis`, …).
- **Logging:** redact PHI in supplier portal request logs.

---

## 5. Pharmacy buyer boundaries

Pharmacy staff **must not**:

- Use B2B portal credentials on supplier tenant (separate login).
- Expose patient orders when creating `supplier_orders` (restock is stock-driven, not patient-order-driven).

Pharmacy staff **may**:

- Create/submit/receive `supplier_orders` per existing capabilities (#66).
- Browse B2B catalogues only for **approved** `pharmacy_supplier_relationships`.

---

## 6. Marketplace vs B2B supplier catalogue

| Rule | Rationale |
|------|-----------|
| B2B rows use `visibility = b2b_supplier_catalogue` | Prevents public listing |
| Marketplace rows use `visibility = public_marketplace` | Separate index |
| Same physical product **may** exist in both with **two SKUs** and linked `medication_catalog_id` | Different pricing/MOQ/compliance |
| Rx SKU **cannot** have `marketplace_display_mode = purchasable` | Legal + workflow |
| Supplier portal Track A **must not** call marketplace cart APIs | Domain separation |

---

## 7. Commission & commercial data

| Data | Supplier sees | Pharmacy sees | Patient sees |
|------|:-------------:|:---------------:|:------------:|
| Wholesale list price | ✓ (own SKUs) | ✓ (contract catalog) | — |
| Mediloop margin % | ✓ (own contract) | — | — |
| Marketplace retail price | ✓ (own listing) | — | ✓ |
| Commission settlement detail | ✓ (own) | — | — |
| Other suppliers' pricing | **✗** | **✗** | — |

Store rate changes in **`commercial_rate_agreements`** (proposed) with effective dates; audit every change.

---

## 8. Tenant & workspace isolation

| Principle | Implementation expectation |
|-----------|-------------------------|
| Every supplier API scopes by `supplier_tenant_id` from active context | Same pattern as pharmacy `actor.tenantId` |
| Cross-tenant id in URL returns **404** (not 403) | Prevents enumeration |
| Staff invites limited to supplier tenant | `user_tenants` membership |
| Platform operators use break-glass audit | `mediloop.*` capabilities logged |

**New tenant type:** `supplier` (and optionally `marketplace_seller`) on `tenants.tenant_type` — registration/onboarding flow must not reuse pharmacy signup.

---

## 9. Audit requirements

### 9.1 Events requiring audit log

| Event | Suggested purpose |
|-------|-------------------|
| B2B SKU created/updated | `supplier.catalog_product_updated` |
| SKU submitted for review | `supplier.catalog_product_submitted` |
| Mediloop approve/reject SKU | `mediloop.supplier_catalog_approved` / `_rejected` |
| Pharmacy–supplier link approved | `mediloop.pharmacy_supplier_link_approved` |
| Supplier acknowledged PO | `supplier.order_acknowledged` |
| Supplier shipped PO | `supplier.order_shipped` |
| Regulated field change (regulation_type, visibility) | Always audit with before/after metadata |

Reuse `clinical_audit_logs` **only if** semantics fit; otherwise introduce `commercial_audit_logs` (see architecture RFC open question).

### 9.2 Retention

Align with existing clinical audit retention policy; commercial audit **no shorter** than regulatory minimum for traceability (confirm with legal).

---

## 10. FHIR & clinical boundary (supplier context)

| Rule | Detail |
|------|--------|
| Suppliers do not read/write FHIR | No HAPI access from supplier portal |
| `medication_catalog_id` on SKU is reference | Optional enrichment; not a prescription |
| B2B order lines may cite catalog codes | Same as today (`medication_code`, `medication_code_system`) |
| FHIR Medication mirror | Platform-internal; suppliers see **commercial** description fields |
| Patient MedicationRequest/Dispense | **Never** exposed |

Prescription path remains:

```
Medication (catalog) → MedicationRequest → pharmacy prep → payment → MedicationDispense
```

Marketplace and B2B **must not** insert steps into this path.

---

## 11. Catalog review workflow (regulated products)

```mermaid
stateDiagram-v2
  [*] --> draft: supplier creates SKU
  draft --> pending_review: submit_for_review
  pending_review --> approved: mediloop reviewer
  pending_review --> rejected: mediloop reviewer
  approved --> retired: supplier or operator
  rejected --> draft: supplier edits
```

| State | Visible to pharmacy buyers | Visible on public marketplace |
|-------|:--------------------------:|:-----------------------------:|
| draft | ✗ | ✗ |
| pending_review | ✗ | ✗ |
| approved | ✓ (if B2B + relationship) | ✓ (if public listing + rules) |
| rejected | ✗ | ✗ |
| retired | ✗ | ✗ |

**Dual approval:** A SKU may need **B2B approval** and separate **marketplace listing approval** if sold in both domains.

---

## 12. Shipment tracking & delivery privacy

| Surface | Allowed | Forbidden |
|---------|---------|-----------|
| Supplier ship form | Carrier, tracking, ship date, qty per line | Patient name/address |
| Pharmacy tracking UI | Full ship-to (pharmacy depot) | — |
| Public delivery scan (existing) | Minimal operational token | Diagnosis, Rx QR, adherence |

Do not reuse **delivery QR** infrastructure for B2B supplier shipments without a separate token scope.

---

## 13. Future integrations (BDPM / EMA / VIDAL)

| Integration | Compliance note |
|-------------|-----------------|
| BDPM / EMA import | Platform operator responsibility; suppliers cannot override national codes |
| VIDAL enrichment | Licensed data; no re-export to suppliers without license |
| Supplier CSV import | Validate codes against `medication_catalog`; flag unknowns for review |

Imported data **enriches** `medication_catalog`; it does not automatically approve a supplier SKU for sale.

---

## 14. Testing requirements (for implementation PRs)

Each portal API PR should add:

1. **Negative tests:** supplier token cannot `GET` pharmacy prescription endpoints.
2. **DTO tests:** supplier order response JSON schema excludes forbidden keys.
3. **Visibility tests:** B2B product not in public catalog response.
4. **Rx cart tests:** `prescription_required` SKU returns 409 on add-to-cart (server).
5. **Tenant isolation:** supplier A cannot read supplier B order by id.

---

## 15. GDPR & processor roles (high level — legal review required)

| Party | Typical role |
|-------|--------------|
| Mediloop | Processor for pharmacy/patient data; controller for marketplace buyer data |
| Supplier | Independent controller for B2B relationship with pharmacy; **must not** receive patient data through Mediloop |

Data Processing Agreement (DPA) per supplier tenant onboarding — **process**, not code.

---

## 16. Compliance sign-off checklist (per release)

- [ ] No patient identifiers in supplier API responses (automated test)
- [ ] No Rx purchasable on marketplace API (automated test)
- [ ] B2B catalogue absent from public product list (automated test)
- [ ] Regulated SKU changes audited
- [ ] Tenant isolation on all new routes
- [ ] Documentation updated if new `regulation_type` or visibility added

---

## 17. Related documents

- [compliance-boundaries.md](./compliance-boundaries.md) — platform-wide ecommerce rules
- [marketplace-architecture.md](./marketplace-architecture.md) — FHIR layering and three domains
- [supplier-provider-portal-architecture.md](./supplier-provider-portal-architecture.md) — roles, APIs, PR plan
