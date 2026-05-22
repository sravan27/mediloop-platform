# Mediloop delivery partner policy

**Version:** 2026-05-19  
**Audience:** Delivery company administrators, dispatchers, and couriers using the Mediloop delivery workspace.

## Purpose

Medicines and pharmacy parcels must remain **sealed**, **traceable**, and **free of clinical disclosure** through the last mile. This policy aligns operational behaviour with EU GDP expectations on maintaining product quality and integrity in the supply chain, and with Luxembourg’s model where **remote medicine dispensing is pharmacy-regulated**, not a generic marketplace courier model.

## Partner obligations

Delivery partners and their staff agree that they will:

1. **Keep packages sealed** until lawful handover at the recipient. Do not open tamper-evident packaging.
2. **Never request or display** medication names, prescription details, diagnoses, doctor notes, adherence data, or payment information. Mediloop logistics screens show routing data only.
3. **Verify pickup and delivery** using the Mediloop QR scan flow. Manual “mark delivered” bypass is not permitted.
4. **Not hand over packages at the pharmacy** unless the assigned courier is **authenticated in Mediloop** and has **confirmed assignment** (or a valid approved external carrier scan path).
5. **Not complete delivery** without a successful final QR scan at the recipient (patient or authorized delegate).
6. **Follow cold-chain instructions** when the package is marked for temperature-controlled transport.
7. **Follow the failed-delivery procedure** (mark unable to deliver, return to pharmacy when required, escalate damaged or stolen parcels).
8. **Protect patient privacy** — no sharing of recipient contact details outside the delivery task.
9. **Escalate** lost, stolen, or damaged packages to the delivery admin and pharmacy immediately.

## Acknowledgement

Delivery **admins** must acknowledge this policy version in the dashboard before assigning couriers or accepting operational deliveries. Couriers see a short handling summary before their first delivery.

## Onboarding

New delivery companies are provisioned by Mediloop operations (script or admin) with status `pending` until profile and policy acknowledgement are complete. Self-service public registration is out of scope for this release.

## Delegated recipients

Patients may nominate another Mediloop user to receive a delivery under a separate delegated-recipient flow (architecture: `docs/architecture/delivery-delegated-recipient.md`).
