# Pharmacy shortage communication (PR1)

Patient fulfilment communication when a pharmacy cannot fully prepare a prescription line.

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

| PR | Scope |
|----|--------|
| PR2 | Nearby pharmacy stock finder |
| PR3 | Remaining-items transfer to second pharmacy |
| PR4 | Multi-supplier restock orchestration |

## Out of scope (PR1)

- Nearby pharmacy stock finder
- Automatic second-pharmacy routing / split fulfilment
- Notifying other pharmacies
- SMS/email provider (uses existing notification queue for in-app/push)
- Prescription or doctor content modification
