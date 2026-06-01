# Pharmacy fulfilment & procurement — UAT checklist

Minimal tester checklist for **what works today**, plus explicit **expected gaps** so missing product features are not filed as regressions.

**Pair with:**

- **Shortage → transfer smoke UAT (PR1–PR3):** [pharmacy-shortage-smoke-uat.md](./pharmacy-shortage-smoke-uat.md)
- **Patient upload trust & e-Rx link (PR #170–#172):** [prescription-upload-trust-uat.md](./prescription-upload-trust-uat.md)
- Full scripted UAT: [mediloop-order-lifecycle-uat.md](./mediloop-order-lifecycle-uat.md)
- Readiness (run first): `deno run -A backend/scripts/check-uat-order-lifecycle-readiness.ts`
- Compliance matrix: [prescription-lifecycle-compliance-matrix.md](./prescription-lifecycle-compliance-matrix.md)
- **Future phases / out of scope:** [pharmacy-shortage-future-phases.md](../architecture/pharmacy-shortage-future-phases.md)

---

## How to use this document

| Column | Meaning |
|--------|---------|
| **Pass** | Works as described — mark when verified |
| **Fail** | Broken vs this doc — log a bug with steps |
| **N/A** | Not in your UAT scope this sprint |
| **GAP (expected)** | **Not built** — do **not** file as a defect unless product scope changed |

---

## Prerequisites (all tracks)

| # | Check | Pass | Fail | N/A |
|---|--------|:----:|:----:|:---:|
| P1 | Migrations applied (minimum: 058, 064/077, 065–066, 062, 067, 097–099 for catalog search) | [ ] | [ ] | [ ] |
| P2 | Readiness script exits without blocking `FAIL` | [ ] | [ ] | [ ] |
| P3 | Doctor + patient + pharmacy (+ delivery if testing Phase E) test users exist | [ ] | [ ] | [ ] |
| P4 | Patient has `preferred_pharmacy_tenant_id` **or** tester knows how to pick pharmacy in route modal | [ ] | [ ] | [ ] |
| P5 | Pharmacy stock rows exist for at least one prescribed medication (link via `/pharmacy/inventory` + catalog) | [ ] | [ ] | [ ] |
| P6 | Stripe test mode configured for patient payment UAT | [ ] | [ ] | [ ] |

**URLs (dashboard unless noted):**

| Role | Path |
|------|------|
| Pharmacy inbox | `/pharmacy/prescriptions` |
| Transfer requests (target pharmacy) | `/pharmacy/transfer-requests` |
| Preparation + basket + payment request | `/pharmacy/prescriptions/:inboxId/preparation` |
| Stock | `/pharmacy/inventory` |
| Medication databank | `/pharmacy/medication-catalog` |
| B2B suppliers | `/pharmacy/find-suppliers` → browse → `/pharmacy/supplier-orders` |
| Patient payment | **Website** `/my-prescription-orders` |

---

## Track A — Prescription fulfilment (core UAT)

### A1 — Routing (patient → one pharmacy)

| # | Step | Expected | Pass | Fail | GAP |
|---|------|----------|:----:|:----:|:---:|
| A1.1 | Patient opens signed prescription | Route-to-pharmacy available | [ ] | [ ] | |
| A1.2 | Patient routes to pharmacy (default or picker) | Inbox row `received` at chosen pharmacy | [ ] | [ ] | |
| A1.3 | Pharmacy accepts inbox | Status `accepted`; Rx `sent_to_pharmacy` | [ ] | [ ] | |
| A1.4 | **GAP** Patient routes same Rx to a **second** pharmacy after first accepted | — | | | [ ] **Expected:** `409 already_accepted_elsewhere` — whole Rx locked to one accepting pharmacy |
| A1.5 | Patient finds nearby Mediloop pharmacies with estimated stock after choosing “another pharmacy option” | Website order detail → Find nearby pharmacies | [ ] | [ ] | |

### A2 — Preparation & stock visibility

| # | Step | Expected | Pass | Fail | GAP |
|---|------|----------|:----:|:----:|:---:|
| A2.1 | Pharmacist opens preparation page | `/pharmacy/prescriptions/:inboxId/preparation` loads | [ ] | [ ] | |
| A2.2 | Start preparation | Inbox `preparing`; preparation snapshot returned | [ ] | [ ] | |
| A2.3 | Each line shows availability | Tags: in stock, low stock, partial, out of stock, under order, discontinued, etc. | [ ] | [ ] | |
| A2.4 | Line with pending supplier order | `under_order` + optional expected restock date when PO pending | [ ] | [ ] | |
| A2.5 | Generic alternative (if applicable) | Alternatives listed; pharmacist can choose generic in basket | [ ] | [ ] | |
| A2.6 | Batch expiry warning | Warning when matched batch expired | [ ] | [ ] | |
| A2.7 | **GAP** Screen shows **other pharmacies’** stock for same items | — | | | [ ] **Not built** — this pharmacy’s stock only |
| A2.8 | Patient-uploaded prescription trust panel (linked) | Panel on prep page; no amber warning when upload linked to this e-Rx | [ ] | [ ] | |
| A2.9 | Patient-uploaded prescription trust panel (unlinked) | Amber warning when showing latest upload not linked to this e-Rx | [ ] | [ ] | |

See [prescription-upload-trust-uat.md](./prescription-upload-trust-uat.md) for full upload → link → pharmacy trust script.

### A2b — OCR diagnostics quick checks (for uploaded-paper flows)

| # | Step | Expected | Pass | Fail | GAP |
|---|------|----------|:----:|:----:|:---:|
| A2b.1 | Run OCR diagnostic script for a recent upload (`deno run -A backend/scripts/diagnose-prescription-document-ocr.ts --latest-for-patient <patient-uuid>`) | Diagnosis code and recommendations are printed | [ ] | [ ] | |
| A2b.2 | Run same script with `--json` | Structured payload includes diagnosis/config/trust events for bug reports | [ ] | [ ] | |
| A2b.3 | Validate `COMPLETED_EMPTY` case on low-quality scan | Treated as expected best-effort OCR result, not a technical failure | [ ] | [ ] | |
| A2b.4 | Validate `FAILED` case handling | Manual doctor-email continuation remains available | [ ] | [ ] | |

### A3 — Basket assembly (pharmacist “cart”)

| # | Step | Expected | Pass | Fail | GAP |
|---|------|----------|:----:|:----:|:---:|
| A3.1 | Assemble basket — all lines exact/in stock | `POST assemble-order` succeeds; draft order + lines saved | [ ] | [ ] | |
| A3.2 | Partial quantity + patient choice | `wants_later_delivery` or `transfer_remaining_to_other_pharmacy` accepted when rules allow | [ ] | [ ] | |
| A3.3 | Unavailable line | Kind `unavailable` / `deferred`; reason captured | [ ] | [ ] | |
| A3.4 | Re-assemble updates same draft | No duplicate orders for same (Rx, pharmacy) | [ ] | [ ] | |
| A3.5 | **GAP** Choosing `transfer_remaining_to_other_pharmacy` auto-opens patient re-route UI | — | | | [ ] **Not built** — choice stored on basket only |
| A3.6 | Patient receives notification for shortage | In-app notification with cautious copy; order detail panel | [ ] | [ ] | |
| A3.7 | Patient responds (wait / generic / other pharmacy / cancel) | Status `acknowledged`; `request_other_pharmacy` enables nearby stock finder (PR2) | [ ] | [ ] | |
| A3.8 | Patient finds nearby pharmacies after `request_other_pharmacy` | Results grouped all vs partial; disclaimer shown; select stores intent only | [ ] | [ ] | |
| A3.9 | Patient confirms transfer to selected pharmacy | Transfer request created; only remaining items shared; source order not cancelled | [ ] | [ ] | |
| A3.10 | Target pharmacy accepts/rejects transfer | Dashboard `/pharmacy/transfer-requests`; patient notified of outcome | [ ] | [ ] | |

### A4 — Payment (patient)

| # | Step | Expected | Pass | Fail | GAP |
|---|------|----------|:----:|:----:|:---:|
| A4.1 | Request payment (pharmacist) | Payment session created; order locked; **no Stripe URL shown to pharmacist** | [ ] | [ ] | |
| A4.2 | Patient opens `/my-prescription-orders` | Order `awaiting_payment`; pay CTA visible | [ ] | [ ] | |
| A4.3 | Patient pays (test Stripe) | Redirect to `checkoutUrl`; order becomes `paid` | [ ] | [ ] | |
| A4.4 | Expired session | Renew payment link CTA on patient side | [ ] | [ ] | |
| A4.5 | **GAP** Patient pays via dashboard | — | | | [ ] **Expected:** payment on **website**, not pharmacist dashboard |

### A5 — Post-payment (if in scope)

Use [mediloop-order-lifecycle-uat.md](./mediloop-order-lifecycle-uat.md) Phase D6 + Phase E for package seal and delivery QR.

| # | Step | Expected | Pass | Fail | N/A |
|---|------|----------|:----:|:----:|:---:|
| A5.1 | Create + seal package | Delivery row `pending_assignment` | [ ] | [ ] | [ ] |
| A5.2 | Courier pickup + deliver via scan | Status `delivered`; no medication names on delivery UI | [ ] | [ ] | [ ] |

---

## Track B — B2B supplier procurement (optional)

Separate from patient Rx payment. Documented: [supplier-catalog-procurement-foundation.md](../architecture/supplier-catalog-procurement-foundation.md).

| # | Step | Expected | Pass | Fail | GAP |
|---|------|----------|:----:|:----:|:---:|
| B1 | Find suppliers | Active suppliers listed | [ ] | [ ] | |
| B2 | Browse supplier catalogue | Active B2B SKUs visible | [ ] | [ ] | |
| B3 | Create draft supplier order | Draft with line(s) | [ ] | [ ] | |
| B4 | Submit order | Status `submitted`; supplier sees order | [ ] | [ ] | |
| B5 | **One supplier per PO** — add lines from two suppliers in one draft | — | [ ] | [ ] | [ ] **Expected:** API rejects mixed supplier / mismatch |
| B6 | **Multiple suppliers** — two separate POs (one per supplier) | Two drafts/orders, each single supplier | [ ] | [ ] | |
| B7 | Supplier acknowledge → ship → mark delivered | Lifecycle advances | [ ] | [ ] | |
| B8 | Pharmacy receive (if exercised) | Stock receipt path | [ ] | [ ] | [ ] |
| B9 | **GAP** B2B payment / invoicing on supplier orders | — | | | [ ] **Not built** (UI states no payment yet) |

---

## Track C — Medication databank (optional)

Limited by environment size (e.g. Neon free tier may cap full national BDPM load).

| # | Step | Expected | Pass | Fail | GAP |
|---|------|----------|:----:|:----:|:---:|
| C1 | `/pharmacy/medication-catalog` search | Results for imported/catalog-linked meds | [ ] | [ ] | |
| C2 | Link stock row to catalog | `medication_catalog_id` set; prep match improves | [ ] | [ ] | |
| C3 | Full ~13k active BDPM load | — | [ ] | [ ] | [ ] **May be blocked by DB quota** — partial load OK for UAT |

Import runbook: [bdpm-operational-import-test.md](../operations/bdpm-operational-import-test.md).

---

## Track D — Public marketplace & supplier publish (optional)

Not part of Rx fulfilment UAT unless explicitly testing marketplace.

| # | Step | Expected | Pass | Fail | GAP |
|---|------|----------|:----:|:----:|:---:|
| D1 | Supplier publishes eligible SKU | Listing `published` | [ ] | [ ] | [ ] |
| D2 | Website `/products` shows published listing | Patient-facing catalog | [ ] | [ ] | [ ] |
| D3 | Rx/controlled blocked from public publish | Compliance guard | [ ] | [ ] | [ ] |
| D4 | **GAP** Patient buys Rx via `/products` checkout | — | | | [ ] **Not built** — separate from Rx order + Stripe path |

---

## Expected gaps summary (do not file as bugs)

| # | Gap | Workaround for UAT |
|---|-----|-------------------|
| G1 | One accepting pharmacy per prescription | Test routing **before** accept; use partial basket for split intent only |
| G2 | ~~No nearby-pharmacy stock finder~~ | **PR2 (shipped):** patient lookup after `request_other_pharmacy` |
| G3 | ~~Prescription transfer to candidate pharmacy~~ | **PR3 (shipped):** patient confirms; target accepts/rejects at `/pharmacy/transfer-requests` |
| G3a | Multi-pharmacy payment split / refund for transferred lines | **Future:** [future phases](../architecture/pharmacy-shortage-future-phases.md) |
| G3b | Stock reservation between lookup and acceptance | **Future (high priority):** [stock reservation](../architecture/pharmacy-shortage-future-phases.md#stock-reservation-cross-cutting--high-priority) |
| G3c | Delivery orchestration across multiple pharmacies | **Future:** [future phases](../architecture/pharmacy-shortage-future-phases.md) |
| G3d | Non-Mediloop / external pharmacy integrations | **Future:** [external pharmacy APIs](../architecture/pharmacy-shortage-future-phases.md#external-pharmacy-apis-future-integrations) |
| G4 | No auto patient notify on OOS / restock / transfer | **PR1:** pharmacist sends shortage notification; patient responds on order detail | Manual if notification not received |
| G5 | One supplier per B2B PO | Place multiple orders if ordering from multiple wholesalers |
| G6 | B2B supplier orders: no payment | Procurement UAT stops at submit/receive |
| G7 | Mobile pharmacist prepare-order mock | Use dashboard preparation page only |

---

## Sign-off

| Track | Tester | Date | Pass / Fail / Partial | Notes |
|-------|--------|------|------------------------|-------|
| Prerequisites | | | | |
| A Prescription fulfilment | | | | |
| B B2B procurement | | | | |
| C Medication databank | | | | |
| D Marketplace | | | | |

**Product owner ack (expected gaps reviewed):** _________________ Date: _________
