# Pharmacy shortage communication (PR1–PR3)

Patient fulfilment communication when a pharmacy cannot fully prepare a prescription line, through nearby stock discovery and patient-confirmed transfer of remaining items.

> **Future work / out of scope:** [pharmacy-shortage-future-phases.md](./pharmacy-shortage-future-phases.md) — consolidated roadmap (external pharmacy APIs, stock reservation, payment split, delivery orchestration, etc.).

## Purpose

Close the first pharmacy fulfilment gap: structured pharmacist → patient messages and patient preference capture, without cross-pharmacy routing or prescription modification.

## Lifecycle

```text
pharmacist (preparation) → POST shortage notification → status=sent
  → outbox pharmacy.shortage_notification.sent
  → patient in-app notification (cautious copy)
patient → POST respond → status=acknowledged + patient_choice
  → outbox pharmacy.shortage_notification.acknowledged
  → clinical_audit_logs
```

| Status | Meaning |
|--------|---------|
| `sent` | Patient notified; awaiting response if `patient_choice_requested` |
| `acknowledged` | Patient recorded a preference |
| `cancelled` | Reserved for future pharmacist cancel |
| `draft` | Reserved — PR1 creates `sent` directly |

## Patient choices (fulfilment preference only)

| Choice | PR1 behaviour |
|--------|----------------|
| `wait_for_restock` | Stored; pharmacist continues workflow |
| `accept_generic` | Stored; basket assembly still authoritative for dispense |
| `request_other_pharmacy` | **Intent only** — no transfer, no other pharmacy notified |
| `cancel_item` | Stored; does not delete prescription line |

## Compliance boundary

- Only the **accepted/preparing pharmacy** for the inbox row may send notifications.
- Only the **prescription patient** may view/respond.
- **No other pharmacy** receives prescription or line details in PR1.
- Notifications are **fulfilment communication**, not clinical advice or automatic substitution.
- Copy avoids alarming language and medical recommendations.

### Future: notifying other pharmacies (PR2/PR3)

If Mediloop later notifies pharmacies that they may stock remaining items, **explicit patient consent** is required before sharing prescription item information across tenants. PR1 stores `request_other_pharmacy` to support that flow later.

## Data model

Table: `pharmacy_shortage_notifications` (migration 120)

## APIs

| Method | Path | Role |
|--------|------|------|
| POST | `/api/pharmacy/prescriptions/:inboxId/shortage-notifications` | pharmacist |
| GET | `/api/pharmacy/prescriptions/:inboxId/shortage-notifications` | pharmacist |
| GET | `/api/patient/prescription-orders/:orderId/shortage-notifications` | patient |
| POST | `/api/patient/shortage-notifications/:notificationId/respond` | patient |

## UI

| Surface | Location |
|---------|----------|
| Pharmacist | Dashboard `/pharmacy/prescriptions/:inboxId/preparation` — **Notify patient** per shortage line |
| Patient | Website `/my-prescription-orders/:orderId` — fulfilment update panel |

## Outbox events

- `pharmacy.shortage_notification.sent` → patient notification handler
- `pharmacy.shortage_notification.acknowledged` → audit only (no pharmacy fan-out)

## Future PRs

| PR | Scope | Status |
|----|--------|--------|
| PR2 | Nearby pharmacy stock finder | **Shipped** |
| PR3 | Remaining-items transfer to second pharmacy | **Shipped** |
| PR4+ | Payment split, reservation, delivery, external pharmacies | See [future phases](./pharmacy-shortage-future-phases.md) |

## PR2 — Nearby pharmacy stock finder

After a patient acknowledges `request_other_pharmacy`, they may search Mediloop pharmacies near them for estimated stock of the missing item(s).

### Consent gate

Lookup is allowed only when:

- `patient_choice = request_other_pharmacy`
- `status = acknowledged`
- notification belongs to the authenticated patient
- linked order (when present) belongs to the patient
- shortage reason is one of: `out_of_stock`, `partial_stock`, `under_order`, `discontinued`, `unavailable`

Otherwise the API returns `403 consent_required`.

### Data minimization

- Patient sees **estimated** availability counts only (`availableItemCount` / `missingItemCount`) — not batch quantities, supplier refs, or inventory internals.
- **No candidate pharmacy** receives prescription, patient identity, or line details in PR2.
- Search is read-only across active Mediloop pharmacy tenants (`tenant_type = pharmacy`, `is_active = true`).
- Original accepting pharmacy is excluded from candidates.
- Non-Mediloop pharmacies are **not** included in automated matching (future external suggestions: “Call to check availability” only).

### APIs (patient)

| Method | Path |
|--------|------|
| GET | `/api/patient/shortage-notifications/:notificationId/nearby-pharmacies` |
| POST | `/api/patient/shortage-notifications/:notificationId/select-candidate` |

Query params: `radiusKm` (default 10, fallback 25), `includePartial`, optional `anchorLat` / `anchorLng`.

### Candidate intent storage

Table: `pharmacy_shortage_transfer_candidates` (migration 121)

Statuses: `suggested`, `selected_by_patient`, `expired`. Selecting a pharmacy stores **intent only** — no transfer, no notification to the candidate pharmacy.

### Outbox / audit

- `pharmacy.nearby_stock_lookup_performed` — audit on each lookup
- `pharmacy.transfer_candidate.selected` — audit when patient saves preferred candidate

### Transfer boundary (PR2)

PR2 does **not** transfer the prescription. The original pharmacy remains responsible for the current accepted order until explicit patient confirmation in PR3.

## PR3 — Patient-confirmed remaining-items transfer

After PR2 candidate selection, the patient explicitly confirms transfer of **remaining items only**.

### Consent and sharing boundary

- Transfer request created only when patient POSTs confirm (not on candidate selection alone).
- **Minimum necessary** prescription line data shared with the **selected target pharmacy only** after confirmation.
- Original pharmacy order/basket internals are **not** exposed to the target pharmacy.
- Target pharmacy sees only transferred line IDs + medication display fields + estimated stock snapshot.
- No non-Mediloop pharmacy transfer in PR3.

### Data model

- `pharmacy_shortage_transfer_requests` + `pharmacy_shortage_transfer_request_items` (migration 122)
- Target inbox row: `inbox_source = shortage_transfer`, linked via `shortage_transfer_request_id`

### APIs

| Method | Path | Role |
|--------|------|------|
| POST | `/api/patient/shortage-notifications/:notificationId/transfer-requests` | patient confirm |
| GET | `/api/patient/shortage-notifications/:notificationId/transfer-requests` | patient status |
| GET | `/api/pharmacy/transfer-requests` | target pharmacy queue |
| GET | `/api/pharmacy/transfer-requests/:transferRequestId` | target detail (filtered items) |
| POST | `/api/pharmacy/transfer-requests/:transferRequestId/accept` | target accept |
| POST | `/api/pharmacy/transfer-requests/:transferRequestId/reject` | target reject |
| GET | `/api/pharmacy/prescriptions/:inboxId/transfer-requests` | source pharmacy info |

### Outbox / notifications

- `pharmacy.transfer_request.confirmed_by_patient` — source pharmacy informational topic
- `pharmacy.transfer_request.sent_to_target_pharmacy` — target pharmacy topic notification
- `pharmacy.transfer_request.accepted` / `.rejected` — patient notification

### Source pharmacy behaviour

- Keeps existing basket/order for fulfilled lines; whole prescription is **not** cancelled.
- Can see that patient requested transfer for remaining item(s) via source inbox transfer-requests endpoint.

### Target pharmacy behaviour

- Accept creates `accepted` shortage-transfer inbox row (no duplicate prescription status flip).
- Preparation/basket views filter to **transferred item IDs only**.
- Separate target pharmacy order/payment for transferred items uses existing order flow when pharmacist prepares — **no multi-pharmacy payment split** in PR3.

### Payment limitation (PR3)

No automatic refund or payment split across pharmacies. Original pharmacy payment flow unchanged; target pharmacy payment is a separate order when prepared. See [future phases — payment split](./pharmacy-shortage-future-phases.md#pr3--deferred-items).

## Out of scope (historical — PR1)

Deferred items from PR1 are consolidated in [pharmacy-shortage-future-phases.md](./pharmacy-shortage-future-phases.md). PR1-specific items included:

- Nearby pharmacy stock finder → **PR2**
- Automatic second-pharmacy routing / split fulfilment → **PR3** (partial; payment/delivery still future)
- Notifying other pharmacies → **PR3** (after patient confirm)
- SMS/email provider (uses existing notification queue for in-app/push)
- Prescription or doctor content modification
