# Prescription national verification codes (Mediloop)

## Purpose

Formalize how Mediloop prescription documents expose verification codes for UAT
and prepare Luxembourg / France national interoperability without implementing
national APIs in this phase.

## Phase 1 — Mediloop QR + signature block (current)

On clinical signing we freeze an immutable `prescription_signed_snapshots` row
(schema v2) with `documentVerification` metadata:

- `prescriptionReference` — short internal reference (`RX-{id-prefix}`)
- `verificationReference` — opaque 32-char prefix of content snapshot hash
- `verificationPath` — `/api/prescriptions/document-verify/{ref}` (no host)
- `signedAt`, jurisdiction, professional id type/id
- signing provider/level (`mediloop_internal` / `visual_signature`)
- signature/stamp R2 asset keys (version = profile `updated_at` when available)

**QR rule:** encodes full HTTPS verification URL only. No medication names,
patient diagnosis, or dosage in the QR payload.

Public verify: `GET /api/prescriptions/document-verify/:verificationReference`
returns minimal status (valid, signedAt, snapshot hash prefix, secured layer
available) — not the clinical payload.

**Signature/stamp:** configured once in Professional settings, applied at
render time. Prescriber does not redraw per prescription.

## Phase 2 — Optional CODE128 barcodes

When `MEDILOOP_PRESCRIPTION_BARCODES_ENABLED=true` (default in dev/UAT):

- Barcode 1: `prescriptionReference`
- Barcode 2: doctor professional id (RPPS / LU license) when present

Barcodes are secondary to QR. Payloads are reference strings only.

Frontend flag: `VITE_MEDILOOP_PRESCRIPTION_BARCODES_ENABLED`.

## Phase 3 preparation — National placeholders (not implemented)

| Region | Future identifiers | Future signing |
|--------|-------------------|----------------|
| Luxembourg | CNS / eSanté / DSP prescription ids | LuxTrust / eIDAS qualified signature |
| France | RPPS, ADELI, ordonnance numérique id | CPS / FranceConnect Pro |

`signingProvider` enum reserves `luxtrust_future` and `national_future`.
`signingLevel` reserves advanced/qualified future levels.

Migration path:

1. Keep immutable Mediloop snapshot + verification reference.
2. Add national submission status + external ids on prescription row (already
   partially present: `official_prescription_id`, `official_system_status`).
3. Swap `signingProvider` when LuxTrust/national adapter is wired; retain
   snapshot history for audit.

## Why server-side verification

QR/barcode must resolve through Mediloop APIs so we can:

- enforce authZ on clinical detail
- revoke/supersede secured artifacts
- log verification attempts
- attach national ids later without reprinting patient-facing codes

## Related flows (unchanged)

- **Clinical sign** — `POST /api/prescriptions/:id/sign`
- **Mediloop secured layer** — optional `POST /api/prescriptions/:id/secure`
  with separate opaque verify token (`/api/prescriptions/verify/:token`)
- **Patient upload attestation** — after doctor attests paper upload, see
  [prescription-attested-digital-artifact-design.md](./prescription-attested-digital-artifact-design.md)
  for the planned upload verify path (`/api/prescriptions/upload-document-verify/:ref`)
- **Pharmacy** — inbox accept / preparation (out of scope for this doc)
