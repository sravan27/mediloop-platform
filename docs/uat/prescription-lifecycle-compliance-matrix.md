# Prescription lifecycle — UAT / compliance matrix

Tick-box control sheet for **clinical and legal boundaries** across the Mediloop prescription workflow: draft → sign → recurring/refill → pharmacy → payment → package/delivery.

**Use with:**

- Operator runbook: [`mediloop-order-lifecycle-uat.md`](./mediloop-order-lifecycle-uat.md)
- Readiness (read-only): `deno run -A backend/scripts/check-uat-order-lifecycle-readiness.ts`
- Integration smoke: `deno test tests/backend/prescriptions/orderLifecycleUat.integration.test.ts --no-check`

**Status source of truth:** `backend/modules/prescriptions/types/statuses.ts`

---

## How to use this matrix

1. Run readiness and apply migrations listed in the order-lifecycle UAT doc.
2. Work phases **top to bottom** (do not skip signing before pharmacy).
3. For each row: confirm **status before/after**, perform action on the **screen**, optionally verify **API** in DevTools.
4. Mark **UAT pass** only when compliance check and audit expectation are observed (or N/A is documented).
5. Record blocker notes in the **Notes** column (copy the table into your test report if needed).

**Legend — audit / outbox**

| Symbol | Meaning |
|--------|---------|
| **Outbox** | Row in domain-event outbox (async handlers / notifications). |
| **Audit** | Row in `clinical_audit_logs` (FHIR-oriented audit). |
| **Snapshot** | Append-only `prescription_signed_snapshots` (sign only). |
| **—** | No dedicated outbox event for this step (audit-only or read-only). |

---

## Prescription status glossary (rx)

| Status | Meaning in UAT |
|--------|----------------|
| `draft` | Editable ordonnance being prepared. |
| `clinically_validated` | Clinically checked; ready to sign. |
| `signed` | Legally fixed for Mediloop workflows; pharmacy/patient visibility rules apply. |
| `sent_to_patient` | Patient routing / visibility variant (if used in your seed path). |
| `sent_to_pharmacy` | Accepted by pharmacy or refill approved into inbox. |
| `partially_fulfilled` / `fulfilled` | Dispensing progress (later phases). |
| `cancelled` / `expired` | Terminal. |

**Editable rx statuses (backend):** `draft`, `clinically_validated` only. After `signed`, draft PATCH/item routes must **409/403**.

---

## Lifecycle matrix

| Step | Status before (rx) | Status after (rx) | Screen / route | Backend (primary) | Who | Compliance / safety check | Audit / outbox | UAT pass |
|------|-------------------|-------------------|----------------|-------------------|-----|---------------------------|----------------|----------|
| **Draft creation** | — | `draft` | `/prescriptions/new` | `POST /api/prescriptions` · `PrescriptionService.createDraft` | Doctor, vet, cabinet/doctor owner, superadmin | One new UUID per ordonnance; `countryCode` ∈ {FR, LU}; patient UUID; workspace headers required. Not a reusable global template. | **Outbox:** `prescription.draft_created` · **Audit:** `prescription.draft_created` | [ ] |
| **Patient selection** | — | (same draft) | `/prescriptions/new` · patient search | `GET /api/doctor/patients?search=` | Prescriber roles | Only patients with **accepted, attributed** `doctor_patient_connections` in active tenant. No arbitrary UUID entry in production UI. | — | [ ] |
| **Add medication item** | `draft` or `clinically_validated` | (unchanged) | `/prescriptions/:id/edit` | `POST /api/prescriptions/:id/items` · `PrescriptionService.addItem` | Originating prescriber (same tenant) | ≥1 item required before validate. Vet: `animalId` required on draft. Controlled lines flag `isControlledOrSecured` when applicable. | **Audit:** `prescription.draft_item_added` | [ ] |
| **Edit medication item** | `draft` or `clinically_validated` | (unchanged) | `/prescriptions/:id/edit` (item dialog) | `PATCH /api/prescriptions/:rxId/items/:itemId` | Originating prescriber | Item edits blocked after sign. | **Audit:** `prescription.draft_item_updated` | [ ] |
| **Structured dosage** | `draft` or `clinically_validated` | (unchanged) | `/prescriptions/:id/edit` · Add/Edit item forms | Same item POST/PATCH · `structured_dosage` JSON on `prescription_items` | Prescriber | Dosage stored in structured form (not legacy free-text-only row). Verify column populated in DB or API GET items. | **Audit:** (with item add/update) | [ ] |
| **Edit draft metadata** | `draft` or `clinically_validated` | (unchanged) | `/prescriptions/:id/edit` | `PATCH /api/prescriptions/:id` | Prescriber | Type/recurrence/context only on draft; cannot change patient/country after create via this PATCH. | **Audit:** `prescription.draft_updated` or `prescription.draft_cancelled` | [ ] |
| **Clinical validation** | `draft` | `clinically_validated` | `/prescriptions/:id` · Actions panel | `POST /api/prescriptions/:id/validate` | Originating prescriber | **Requires ≥1 item.** Empty prescription cannot validate. Concurrent validate: one winner. | **Outbox:** `prescription.validated` · **Audit:** `prescription.validated` | [ ] |
| **Signing** | `clinically_validated` | `signed` | `/prescriptions/:id` · Sign modal | `POST /api/prescriptions/:id/sign` · `PrescriptionService.sign` | Originating prescriber | Mediloop digital sign only (not national registry in this step). Dev: `MEDILOOP_DEV_PRESCRIPTION_SIGNER=1`. | **Outbox:** `prescription.signed` · **Audit:** `prescription.signed` · **Snapshot:** append-only signed snapshot | [ ] |
| **Secured prescription / QR** | `signed` (+) | `signed` (secured metadata) | `/prescriptions/:id` · Secured section | `POST /api/prescriptions/:id/secure` · `GET /api/prescriptions/:id/secured-artifacts` · public `GET /api/prescriptions/verify/:token` | Prescriber to mint; public verify token | Level-2 **Mediloop secured** path; use for controlled/secure UX tests. Optional: `MEDILOOP_SECURED_REFILL_ON_APPROVE` on refill approve. Not the same as official national DSP submit. | **Audit/outbox:** secured mint handlers (artifact + verification token) | [ ] |
| **Recurring plan creation** | `signed` (or `sent_to_*` / `fulfilled` per UI gate) | (rx unchanged) · plan `active` | `/prescriptions/:id` · per-item “Create recurring plan” | `POST /api/prescriptions/:rxId/items/:itemId/recurring-plan` · `RecurringPlanService` | Prescriber | Plan attaches to **signed prescription item**, not a new draft. `recurrenceType=recurring` on rx is intent only until plan exists. | **Outbox/audit:** plan creation events per service | [ ] |
| **Patient refill request** | `signed` + active plan | `refill_requests.status` = `pending_doctor_approval` | Patient `/dashboard` (refill UX) | `POST /api/refill-requests` | Patient (owner) | Does **not** create new rx draft. Tied to plan + item. Review overlay `review_status` = `pending_review` (migration 105). | **Outbox/audit:** refill request created | [ ] |
| **Doctor refill review (queue)** | `pending_doctor_approval` | (unchanged until decision) | `/doctor/refill-requests` · `/doctor/refill-requests/:requestId` | `GET /api/refill-requests/review-queue` · `GET /api/refill-requests/:id/review-context` | Prescriber in rx tenant | Doctor sees clinical context; not pharmacy-only view. | — (read) | [ ] |
| **Refill approve** | `pending_doctor_approval` | `approved` → `sent_to_pharmacy` | `/doctor/refill-requests/:requestId` | `POST /api/refill-requests/:id/approve` · `RefillApprovalService` | Prescriber | Pharmacy tenant required (body, request, or patient preferred pharmacy). Creates **inbox** row linked to `refill_request_id`. Plan `refills_used` incremented. Secured mint per policy. | **Outbox:** `refill.approved`, `refill.sent_to_pharmacy` (+ plan ended if cap) · **Audit:** yes | [ ] |
| **Refill reject** | `pending_doctor_approval` | `rejected` | `/doctor/refill-requests/:requestId` | `POST /api/refill-requests/:id/reject` | Prescriber | Plan stays active unless separately ended. Patient notified via outbox handler. | **Outbox:** `refill.rejected` | [ ] |
| **Patient route to pharmacy** (initial rx) | `signed` | `signed` · inbox `received` | Patient prescription detail / route modal | `POST /api/prescriptions/:id/route-to-pharmacy` · `PrescriptionRoutingService` | Patient (owner) | Pharmacy never receives **draft**. Duplicate route to same pharmacy rejected. | **Outbox:** `prescription.routed_to_pharmacy` | [ ] |
| **Pharmacy inbox list** | `signed` or refill `sent_to_pharmacy` | (unchanged) | `/pharmacy/prescriptions` | `GET /api/pharmacy/prescriptions` | Pharmacist, pharmacy_owner | Tenant-scoped inbox only. Refill rows show `refill_request_id`. | — | [ ] |
| **Pharmacy inbox accept** | inbox `received` | inbox `accepted` · rx `sent_to_pharmacy` | `/pharmacy/prescriptions` | `POST /api/pharmacy/prescriptions/:inboxId/accept` · `PharmacyInboxService` | Pharmacist | Accept only from `received`. Rx must be `signed` before transition to `sent_to_pharmacy`. Reject leaves rx `signed` for re-route. | **Outbox:** `prescription.sent_to_pharmacy` (inbox accept path) | [ ] |
| **Pharmacy preparation start** | inbox `accepted` | inbox `preparing` | `/pharmacy/prescriptions/:inboxId/preparation` | `POST /api/pharmacy/prescriptions/:inboxId/start-preparation` | Pharmacist | Guarded status transition. Pharmacist cannot edit prescriber rx content. Secured artifact gates may block prep when invalid. | **Audit:** preparation start | [ ] |
| **Pharmacy preparation / stock view** | inbox `preparing` | (unchanged) | Same preparation page | `GET /api/pharmacy/prescriptions/:inboxId/preparation` | Pharmacist | Stock match vs catalog; secured checks visible. No patient PHI beyond operational need. | — | [ ] |
| **Assemble pharmacy order** | inbox `preparing` | order `draft` / prep states | Preparation UI · assemble basket | `POST /api/pharmacy/prescriptions/:inboxId/assemble-order` · `PharmacyOrderAssemblyService` | Pharmacist | Order lines reference inbox/prescription items; pharmacist selects/substitutes/defer — does not rewrite signed rx. | **Audit:** order assembly | [ ] |
| **Payment lock** | prep ready | order locked for payment | Preparation UI | `POST /api/pharmacy/prescriptions/:inboxId/lock-for-payment` | Pharmacist | Locks basket for patient payment session. | **Audit/outbox:** per order payment service | [ ] |
| **Payment request** | locked | `awaiting_payment` → `paid` (after Stripe) | Preparation UI · patient pay | `POST /api/prescriptions/orders/:orderId/request-payment` · Stripe webhook | Pharmacist requests; patient pays | Patient pays on website `/my-prescription-orders` (separate app). Test Stripe in UAT. | **Outbox:** payment events | [ ] |
| **Package create / seal** | order `paid` | package `created` → `sealed` · delivery `pending_assignment` | `/pharmacy/orders/:orderId/package` · `/pharmacy/packages/:packageId` | `POST /api/packages` (packaging routes) · `POST .../seal` | Pharmacist | Chain-of-custody starts at seal. | **Audit:** package events | [ ] |
| **Delivery handoff** | delivery `pending_assignment` → … | `assigned` → `picked_up` → `in_transit` → `delivered` | `/delivery/orders` · `/delivery/orders/:id` · `/delivery/scan` | `POST /api/delivery/scan` · delivery operational routes | Courier / dispatcher | **Logistics only** — no medication names on delivery UI. Pickup/deliver require QR scan (manual bypass → 409 `scan_required`). | **Audit:** delivery scan / assignment events | [ ] |

### Refill / inbox status quick reference

| Entity | Status before → after (approve path) |
|--------|--------------------------------------|
| `refill_requests` | `pending_doctor_approval` → `approved` → `sent_to_pharmacy` |
| `refill_requests.review_status` | `pending_review` → `approved` or `rejected` |
| `pharmacy_prescription_inbox` | (insert on approve) → `received` → `accepted` → `preparing` → … |
| `recurring_prescription_plans` | `active` (refills_used++) — may → `ended` at cap |

---

## Important invariants

Use this as a **fail-if-violated** checklist during UAT.

| # | Invariant | How to verify in UAT |
|---|-----------|----------------------|
| 1 | **Signed prescriptions are immutable** | After sign, `PATCH /api/prescriptions/:id` and item PATCH return conflict/forbidden; UI has no “Edit draft”. |
| 2 | **Pharmacy never acts on unsigned rx** | Inbox accept/preparation on draft-only rx must fail; accept requires rx `signed`. |
| 3 | **Refill does not create a new draft** | Approve refill: new inbox row + same `prescription_id`; no second `POST /api/prescriptions` for refill cycle. |
| 4 | **Recurring plan references signed item** | `POST .../recurring-plan` on draft rx rejected; plan row links `prescription_item_id` with rx `signed`. |
| 5 | **Controlled / secure meds use secured flow** | `prescriptionType=secure` and/or secured mint + verify; preparation blocked when artifact policy fails. |
| 6 | **Patient cannot edit prescription** | Patient has no draft edit routes; only route-to-pharmacy / refill request / pay. |
| 7 | **Pharmacist cannot alter doctor prescription content** | No API to change `prescription_items` prescriber fields; only order line selection/substitution/defer. |
| 8 | **Delivery sees logistics only** | Delivery list/detail: no medication names, no full ordonnance body. |
| 9 | **Validate requires items** | Validate empty draft → error `no_items_to_validate`. |
| 10 | **One ordonnance = one draft UUID** | Each new prescribe flow creates new id; recurring uses plan/refill on original signed rx. |
| 11 | **Workspace context on writes** | Doctor/pharmacy writes include `X-Mediloop-Tenant-Id` + `X-Mediloop-Membership-Id`; wrong tenant → 403. |
| 12 | **Legacy flat rx API is not the draft path** | `POST /api/prescriptions` with `medication_name` must not be used for Phase-2 draft UI; legacy path is `POST /api/clinical/legacy/prescriptions`. |

---

## Negative / regression probes (optional)

| Probe | Action | Expected |
|-------|--------|----------|
| N1 | PATCH item after sign | 409 `prescription_not_editable` |
| N2 | Validate with zero items | 409 `no_items_to_validate` |
| N3 | Create recurring plan on `draft` rx | 403/409 `prescription_not_signed` |
| N4 | Approve refill without pharmacy | 400 `missing_pharmacy_tenant_id` |
| N5 | Accept inbox when rx still `draft` | Reject / not visible |
| N6 | Courier open `/prescriptions/:id` | Blocked or no prescriber clinical content in delivery shell |
| N7 | Wrong country on create (`BE`, `DE`) | 400 `invalid_country_code` |

---

## UAT sign-off

| Area | Tester | Date | Pass |
|------|--------|------|------|
| Draft → sign | | | [ ] |
| Secured / QR | | | [ ] |
| Recurring + refill | | | [ ] |
| Pharmacy inbox → prep → pay | | | [ ] |
| Package + delivery | | | [ ] |
| Invariants (§ above) | | | [ ] |

**Notes / blockers:**

```text
(add ticket links, migration gaps, env flags)
```
