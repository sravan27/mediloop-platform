# Mediloop order lifecycle — UAT runbook

Operator and tester guide for **end-to-end validation** across doctor, patient, pharmacy, and delivery workflows inside the unified Mediloop dashboard.

**Pair this runbook with:**

- **Pharmacy shortage → transfer smoke (PR1–PR3):** [pharmacy-shortage-smoke-uat.md](./pharmacy-shortage-smoke-uat.md)
- **Minimal checklist (pass/fail + expected gaps):** [pharmacy-fulfilment-uat-checklist.md](./pharmacy-fulfilment-uat-checklist.md)
- Readiness script (read-only): `deno run -A backend/scripts/check-uat-order-lifecycle-readiness.ts`
- Platform lifecycle tests: `deno test tests/backend/prescriptions/orderLifecycleUat.integration.test.ts --no-check`
- Refill reminder ops (optional): `docs/operations/refill-reminder-notification-runbook.md`

---

## 1. Purpose

Confirm the full operational path works together:

```text
Doctor prescription → secured artifact (optional) → recurring plan
  → patient refill request → doctor review/approve
  → pharmacy inbox → preparation → stock/secured checks → payment
  → packaging → delivery queue → assign → QR pickup → QR deliver → final status
```

This is **UAT validation**, not production deployment. No live national APIs (CPAM/CNS), no route optimization, no AI.

---

## 2. Seed / provision checklist

### 2.1 Required tenants & users

| Actor | What you need | How to verify |
|-------|----------------|---------------|
| **Doctor tenant** | `tenant_type` clinic/doctor_cabinet + membership `doctor` / `cabinet_owner` | Readiness script §4 |
| **Patient user** | `user_tenants.role = patient`, active | Patient login works |
| **Pharmacy tenant** | `tenant_type = pharmacy` + `pharmacist` / `pharmacy_owner` | `/pharmacy/prescriptions` loads |
| **Delivery tenant** | `delivery_partner` + `delivery_provider_tenants` (active) | `/delivery/orders` loads |

**Delivery provision (if missing):**

```bash
deno run -A backend/scripts/provision-delivery-workspace.ts \
  --provider-name "UAT Couriers" \
  --tenant-name "UAT Couriers HQ" \
  --user-email courier@your-test-domain.example \
  --membership-role delivery_admin
```

### 2.2 Required relationships

| Relationship | Table / field | UAT impact |
|--------------|---------------|------------|
| Doctor ↔ patient | `doctor_patient_connections` status `active` | Doctor can prescribe for patient |
| Patient default pharmacy | `auth.users.preferred_pharmacy_tenant_id` | Route-to-pharmacy without override |
| Stock ↔ catalog | `pharmacy_stock_items.medication_catalog_id` | Preparation stock match / catalog UAT |
| Delivery link | `delivery_provider_tenants` status `active` | Courier workspace resolves provider |

### 2.3 Required migrations (apply in order)

Apply against your UAT database before testing. Minimum set for this runbook:

| Migration | Topic |
|-----------|--------|
| 058 | `medication_catalog` |
| 064 / 077 | `pharmacy_prescription_inbox` + routing |
| 065–066 | `pharmacy_orders` / items |
| 069–070 | `packages` / `deliveries` |
| 072–073 | recurring plans / refill requests |
| 082 or **107 bootstrap** | `delivery_providers` |
| **094–096** | secured prescription layer + operational + recurring secured refill |
| **098** | `pharmacy_stock_items.medication_catalog_id` |
| **103** | `prescription_items.structured_dosage` |
| **104–106** | reminder dedupe, refill review state, patient reminder settings |
| **107** | `delivery_provider_tenants` + delivery roles |

**107 note:** If `delivery_providers` is missing, migration 107 bootstraps 082 tables idempotently. You can also run `migration_082_delivery_providers.sql` first.

### 2.4 Environment flags

| Variable | Recommended for this UAT | Notes |
|----------|--------------------------|-------|
| `MEDILOOP_DEV_PRESCRIPTION_SIGNER` | `1` in **dev only** | Required to sign / mint secured artifacts locally |
| `MEDILOOP_SECURED_REFILL_ON_APPROVE` | `1` when testing secured refill on approve | Default off in prod |
| `MEDILOOP_REFILL_REMINDER_SWEEP_ENABLED` | **unset** or not `true` | Enable only for dedicated reminder UAT |
| `OUTBOX_PUBLISHER_DISABLED` | must **not** be `1` | Notifications need outbox |
| `DATABASE_URL` | set | Same DB as dashboard backend |

**Reminder sweep:** Keep disabled during order-lifecycle UAT unless you are explicitly testing `docs/operations/refill-reminder-notification-runbook.md`.

### 2.5 Readiness check (run first)

```bash
deno run -A backend/scripts/check-uat-order-lifecycle-readiness.ts
```

- `FAIL` = blocking schema/env issue  
- `WARN` = likely missing seed data (see §2.1–2.2)

---

## 3. Dashboard URLs (exact paths)

All professional routes use the **unified dashboard shell** (`UnifiedLayoutTemplate`) unless noted.

| Role | URL | Purpose |
|------|-----|---------|
| Doctor | `/prescriptions/new` | Create prescription + structured dosage item |
| Doctor | `/prescriptions` | List / open drafts |
| Doctor | `/doctor/refill-requests` | Refill review queue |
| Doctor | `/doctor/refill-requests/:requestId` | Approve/reject refill |
| Patient | `/dashboard` | Patient home (refill UX sections) |
| Patient | `/my-prescription-orders` | **Website app** — order/payment status (`apps/website`) |
| Pharmacy | `/pharmacy/medication-catalog` | Databank browse |
| Pharmacy | `/pharmacy/inventory` | Stock rows (link to catalog) |
| Pharmacy | `/pharmacy/prescriptions` | Inbox (Rx + refills) |
| Pharmacy | `/pharmacy/prescriptions/:inboxId/preparation` | Preparation + payment request |
| Pharmacy | `/pharmacy/packages/:packageId` | Package timeline (pharmacy view) |
| Delivery | `/delivery/orders` | Courier queue |
| Delivery | `/delivery/orders/:deliveryId` | Detail + assign / in-transit / fail |
| Delivery | `/delivery/scan` | QR scan tool (**outside** shell; API key or manual token) |

**Login routing:** delivery roles → `/delivery/orders`; pharmacist → `/dashboard` or pharmacy ops paths; doctor → `/doctor/doctor-dashboard` or `/prescriptions`.

---

## 4. End-to-end UAT script (happy path)

Work **top to bottom** with two browser profiles (doctor + pharmacist + courier) or staged users.

### Phase A — Prescription & secured layer

| Step | Actor | Action | Expected |
|------|-------|--------|----------|
| A1 | Doctor | Open `/prescriptions/new`, select connected patient | Draft created |
| A2 | Doctor | Add item with **structured dosage** (posology fields) | Item saved with `structured_dosage` |
| A3 | Doctor | Validate + sign | Status `signed` |
| A4 | Doctor | Create **Mediloop secured prescription** (if UAT scope includes L2) | Secured artifact visible; dev signer on |
| A5 | Doctor | Create **recurring plan** on item | Plan `active` |

### Phase B — Patient refill

| Step | Actor | Action | Expected |
|------|-------|--------|----------|
| B1 | Patient | Request refill (dashboard UX) | `refill_requests` row `pending_doctor_approval` |
| B2 | Patient | (Optional) Confirm reminder preferences | `patient_refill_reminder_settings` |
| B3 | — | Do **not** enable reminder sweep unless testing reminders | No auto sweep noise |

### Phase C — Doctor refill review

| Step | Actor | Action | Expected |
|------|-------|--------|----------|
| C1 | Doctor | `/doctor/refill-requests` — open request | Review state visible (migration 105) |
| C2 | Doctor | Approve with pharmacy target | Request → `sent_to_pharmacy`; **inbox row** with `refill_request_id` |
| C3 | Doctor | If `MEDILOOP_SECURED_REFILL_ON_APPROVE=1` | New secured artifact minted per policy |

### Phase D — Pharmacy operations

| Step | Actor | Action | Expected |
|------|-------|--------|----------|
| D1 | Pharmacy | `/pharmacy/prescriptions` — accept inbox | `accepted` |
| D2 | Pharmacy | Start preparation `/pharmacy/prescriptions/:inboxId/preparation` | `preparing`; stock match labels |
| D3 | Pharmacy | Verify secured refill / artifact gates if applicable | Blocked prep when artifact invalid |
| D4 | Pharmacy | Assemble basket + **request payment** | Payment session; order lock |
| D5 | Patient | `/my-prescription-orders` — pay (test Stripe) | Order `paid` |
| D6 | Pharmacy | Create package + seal | Package `sealed`; delivery row `pending_assignment` |

### Phase E — Delivery

| Step | Actor | Action | Expected |
|------|-------|--------|----------|
| E1 | Courier | `/delivery/orders` filter **ready for pickup** | Sealed package listed; logistics only |
| E2 | Courier | Assign / accept job | `assigned` |
| E3 | Courier | `/delivery/scan` intent **pickup** | `picked_up`; package mirrored |
| E4 | Courier | Detail → **mark in transit** | `in_transit` |
| E5 | Courier | `/delivery/scan` intent **deliver** | `delivered` |
| E6 | — | Manual pickup/deliver buttons in dashboard | **409 `scan_required`** (no bypass) |

### Phase F — Final checks

| Check | Where |
|-------|--------|
| Pharmacy package timeline | `/pharmacy/packages/:packageId` |
| Delivery detail timeline | `/delivery/orders/:deliveryId` |
| No medication names on delivery screens | Delivery list/detail |
| Order status patient view | `/my-prescription-orders` |

---

## 5. API smoke reference (optional)

Useful when debugging without UI:

| Step | Method | Path |
|------|--------|------|
| Route to pharmacy | POST | `/api/prescriptions/:id/route-to-pharmacy` |
| Refill approve | POST | `/api/refill-requests/:id/approve` |
| Inbox list | GET | `/api/pharmacy/prescriptions` |
| Start prep | POST | `/api/pharmacy/prescriptions/:id/start-preparation` |
| Lock payment | POST | `/api/pharmacy/prescriptions/:id/lock-for-payment` |
| Seal package | POST | `/api/pharmacy/packages/:packageId/seal` |
| Delivery list | GET | `/api/delivery/orders` |
| Delivery scan | POST | `/api/delivery/scan` (header `x-delivery-provider-key`) |

---

## 6. Privacy & security checkpoints

| Surface | Must NOT show |
|---------|----------------|
| Delivery operational API/UI | Medication names, Rx IDs, diagnosis, payment internals |
| Delivery scan response | Patient address, order id, prescription details |
| Pharmacy package timeline (ops) | Full patient chart beyond parcel logistics |

---

## 7. Automated tests (CI / pre-UAT)

```bash
# Readiness (DB + env)
deno run -A backend/scripts/check-uat-order-lifecycle-readiness.ts

# Lifecycle guards (in-memory, no flaky network)
deno test tests/backend/prescriptions/orderLifecycleUat.integration.test.ts --no-check

# Existing platform lifecycle (draft → delivered)
deno test tests/backend/prescriptions/prescriptionPlatformLifecycle.test.ts --no-check

# Delivery privacy
deno test tests/backend/prescriptions/deliveryOperationalService.test.ts --no-check --allow-env
```

---

## 8. Troubleshooting

| Symptom | Likely cause |
|---------|----------------|
| Cannot sign / secured mint fails | `MEDILOOP_DEV_PRESCRIPTION_SIGNER` not `1` |
| Route-to-pharmacy 400 | Missing `preferred_pharmacy_tenant_id` and no body override |
| Refill approve 400 pharmacy | No pharmacy on request or patient profile |
| Prep blocked secured | Invalid/expired artifact or refill state |
| Delivery list empty | Package not `sealed` or migration 107 / provider link missing |
| Scan 401 | Missing/invalid `x-delivery-provider-key` |
| Manual deliver works without QR | **Regression** — must return `scan_required` |

---

## 8.1 Prescription document verification (paper / QR / barcode)

After a prescription is **signed** (Phase A), verify document codes:

| Check | Expected |
|-------|----------|
| Paper panel visible | Prescriber opens prescription detail → **Paper prescription** |
| QR code | Renders in header; encodes HTTPS `.../api/prescriptions/document-verify/{ref}` only |
| QR verify API | `GET /api/prescriptions/document-verify/{ref}` returns `valid: true`, no medication list |
| Barcodes (UAT) | With `MEDILOOP_PRESCRIPTION_BARCODES_ENABLED=true`, CODE128 for prescription ref + professional id |
| Barcode safety | Barcodes contain reference/id strings only — no medication or diagnosis text |
| Signature block | Footer shows “Signé électroniquement…”, stamp + signature images from Professional settings |
| Top header | No duplicate practice stamp in header (stamp only in signature block) |
| Post-sign edit | Draft edit blocked; snapshot immutable |
| Secured layer | Optional — separate verify URL if **Create Mediloop secured prescription** used |

Env (dev/UAT): `MEDILOOP_PRESCRIPTION_BARCODES_ENABLED=true`, `VITE_MEDILOOP_PRESCRIPTION_BARCODES_ENABLED=true`.

---

## 9. Out of scope

- New product features or automation beyond this validation path  
- Live national prescription APIs (CPAM/CNS/DSP)  
- Route optimization, live GPS tracking, cold-chain sensors  
- External carrier billing / commission  
- Production deployment checklist  

---

## 10. Sign-off template

| Phase | Tester | Date | Pass/Fail | Notes |
|-------|--------|------|-----------|-------|
| Readiness script | | | | |
| A Prescription + secured | | | | |
| B Patient refill | | | | |
| C Doctor approve | | | | |
| D Pharmacy + payment | | | | |
| E Delivery QR | | | | |
| Privacy spot-check | | | | |
