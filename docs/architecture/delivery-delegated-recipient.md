# Delegated delivery recipient — architecture

## Goal

Allow a patient to nominate another **Mediloop user** to receive a specific pharmacy delivery, with a **one-time QR/token** for that delivery only, without exposing medication or prescription details unless explicitly permitted by product policy.

## Rules

| Rule | Detail |
|------|--------|
| Delegate account | Must be an existing `auth.users` row |
| Authorization | Patient nominates before delivery completion |
| Token | One-time hash stored in `delivery_delegated_recipients`; never returned after handover |
| Revocation | Patient may revoke or change delegate before `delivered` |
| Courier handover | Scan accepts patient QR or delegate QR; audit records `recipient_type` |
| Privacy | Delegate sees logistics-only data; no medication names by default |

## Schema (migration 108)

`delivery_delegated_recipients`:

- `delivery_id` (unique per delivery)
- `patient_user_id`, `delegate_user_id`
- `status`: `pending` | `active` | `revoked`
- `token_hash`, `token_expires_at`

## API (future PR)

- `POST /api/patient/deliveries/:id/delegate` — nominate delegate
- `DELETE /api/patient/deliveries/:id/delegate` — revoke
- Extend scan service to validate delegate token hash
- Patient app: manage delegate before delivery

## Out of scope (this PR)

Product UI and patient endpoints. This PR only lands schema + policy cross-reference.
