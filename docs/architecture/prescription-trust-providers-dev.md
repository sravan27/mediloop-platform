# Prescription trust providers — dev wiring (LuxTrust + Docaposte/Signaturit)

Patient-uploaded paper ordonnances can request **doctor attestation** after OCR. The trust provider registry (migration 126) supports qualified-signature flows before the doctor confirms or declines.

This document covers **development sandbox wiring** and **production Signaturit / LuxTrust** attestation signing for paper uploads.

## Providers

| ID | Label | Use case | Dev status |
|----|-------|----------|------------|
| `email_link` | Secure email link | Default — doctor attests via link, no external signature | Ready |
| `mock` | Mock qualified signature | Local testing of sign-then-attest UX | Ready |
| `luxtrust` | LuxTrust qualified signature | Luxembourg prescribers / LU jurisdiction | **Dev sandbox wired**; **production OAuth wired** when sandbox off |
| `docaposte` | Docaposte / Signaturit (ex-Universign) | French prescribers / FR jurisdiction | **Dev sandbox wired**; **production Signaturit redirect wired** when sandbox off |

**Important:** Docaposte/Signaturit here attests **paper uploads** only. It is **not** CPAM ordonnance sécurisée submission — that remains a separate national track.

## Environment variables

```env
# Global default when no jurisdiction match (fallback)
PRESCRIPTION_TRUST_PROVIDER=mock

# Optional per-country override (linked e-prescription country_code)
PRESCRIPTION_TRUST_PROVIDER_JURISDICTIONS=LU:luxtrust,FR:docaposte

# LuxTrust sandbox (default on in dev)
LUXTRUST_PRESCRIPTION_TRUST_SANDBOX=1
LUXTRUST_CLIENT_ID=
LUXTRUST_CLIENT_SECRET=

# Production OAuth (when LUXTRUST_PRESCRIPTION_TRUST_SANDBOX=0)
LUXTRUST_OAUTH_AUTHORIZE_URL=https://your-luxtrust-idp/oauth/authorize
LUXTRUST_OAUTH_TOKEN_URL=https://your-luxtrust-idp/oauth/token
LUXTRUST_OAUTH_USERINFO_URL=https://your-luxtrust-idp/oauth/userinfo
LUXTRUST_OAUTH_SCOPE=openid profile email

# Docaposte / Signaturit sandbox (default on in dev)
DOCAPOSTE_SIGNATURIT_SANDBOX=1
SIGNATURIT_API_KEY=
DOCAPOSTE_SIGNATURIT_API_KEY=

# Production Signaturit (when DOCAPOSTE_SIGNATURIT_SANDBOX=0)
SIGNATURIT_API_BASE_URL=https://api.signaturit.com/v3
# Sandbox default: https://api.sandbox.signaturit.com/v3
```

Aliases accepted in config: `luxtrust_future`, `universign`, `signaturit`, `docaposte_future`.

## Flow (qualified signature providers)

1. Patient confirms doctor email → backend creates attestation with configured provider.
2. Doctor opens email link → `PrescriptionAttestPage` shows **Sign with …** when `requiresExternalSigning`.
3. Doctor clicks sign → sandbox: `POST …/trust/providers/{luxtrust|docaposte}/sign` · production: redirect to `/api/oauth/luxtrust/prescription-attestation?token=…` or `/api/docaposte/signaturit/prescription-attestation?token=…`
4. Backend stores `providerSignature` in attestation metadata (KV-backed sandbox session for LuxTrust/Docaposte).
5. Doctor clicks **I issued this prescription** → attestation finalized, trust status → `DOCTOR_ATTESTED`.

## Sandbox HTTP endpoints

| Endpoint | Purpose |
|----------|---------|
| `GET /api/oauth/luxtrust/prescription-attestation` | Production LuxTrust OAuth start (prescription attestation) |
| `GET /api/oauth/luxtrust/prescription-attestation/callback` | Production LuxTrust OAuth callback → stores signature → redirects to `/prescription-attest` |
| `GET /api/docaposte/signaturit/prescription-attestation` | Production Signaturit signing redirect (prescription attestation) |
| `POST /api/docaposte/signaturit/webhook` | Signaturit events webhook → stores qualified signature |
| `POST /api/docaposte/signaturit/auth` | French Signaturit-style qualified signature sandbox |
| `POST /api/luxtrust/auth` | LuxTrust professional auth sandbox (also used by dashboard OAuth button) |
| `POST /api/prescriptions/trust/callback/:provider` | Webhook-style callback (future production) |

## Jurisdiction selection

When requesting attestation, provider is resolved as:

1. Explicit `providerId` if passed to the service API.
2. Else `PRESCRIPTION_TRUST_PROVIDER_JURISDICTIONS` entry for the linked e-prescription `country_code` (`FR` / `LU`).
3. Else `PRESCRIPTION_TRUST_PROVIDER`.

Uploaded documents **without** a linked e-prescription use the global default only.

## Local testing

```powershell
# Luxembourg flow
$env:PRESCRIPTION_TRUST_PROVIDER="luxtrust"
cd backend
deno task start-app

# France flow
$env:PRESCRIPTION_TRUST_PROVIDER="docaposte"

# Both by jurisdiction (when upload is linked to an e-Rx with country_code)
$env:PRESCRIPTION_TRUST_PROVIDER="email_link"
$env:PRESCRIPTION_TRUST_PROVIDER_JURISDICTIONS="LU:luxtrust,FR:docaposte"
```

Open the doctor attestation link from the email (or logs when `DISABLE_OUTBOUND_EMAILS=1`), complete signing, then attest.

## Related files

- `backend/modules/prescriptions/trust/providers/prescriptionTrustProviders.ts`
- `backend/modules/prescriptions/trust/adapters/luxtrustPrescriptionTrustAdapter.ts`
- `backend/modules/prescriptions/trust/adapters/docapostePrescriptionTrustAdapter.ts`
- `backend/modules/auth/services/luxtrustSandboxService.ts`
- `backend/modules/auth/services/docaposteSignaturitSandboxService.ts`
- `apps/dashboard/src/pages/PrescriptionAttestPage.tsx`

## Out of scope (follow-up)

- CPAM / ordonnance numérique sécurisée
- **Attested digital artifact (H-track):** [prescription-attested-digital-artifact-design.md](./prescription-attested-digital-artifact-design.md) — structured readable copy + QR after doctor attests upload
