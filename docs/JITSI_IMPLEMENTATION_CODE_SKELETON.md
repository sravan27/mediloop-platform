# Mediloop + Jitsi — implementation reference (Deno / Oak + React)

This document mirrors the secure teleconsultation design, **adapted to this repository**:

- **Resource**: `teleconsultation` (Neon `public.teleconsultations`), not a separate `appointments` API.
- **Backend**: Deno + **Oak** (`backend/modules/clinical/routes/clinical.ts`), not Express.
- **JWT signing**: **`djwt`** HS256 (`backend/modules/clinical/services/jitsiJwtService.ts`), not Node `jsonwebtoken`.
- **Embed**: Jitsi **External API** (`external_api.js`) — `src/components/teleconsultation/TeleconsultationJitsiEmbed.tsx`. **`@jitsi/react-sdk` is not used** for the secure path.

## Implemented API

| Method | Path | Purpose |
|--------|------|---------|
| `GET` | `/api/teleconsultations/:id` | Load one row (doctor: workspace + tenant scope; patient: own row). |
| `POST` | `/api/teleconsultations/:id/jitsi/access-token` | Issue short-lived Jitsi JWT + opaque `room_id` (persisted when missing). |
| `PATCH` | `/api/teleconsultations/:id` | Existing updates; patients may set `completed` in addition to `cancelled`. |

## Room naming

- Format: `tc_<teleconsultationUuidWithoutHyphens>_<randomSuffix>`.
- **Only the backend** creates or reuses `public.teleconsultations.room_id`.
- Frontend must **never** build room names (removed legacy `consultation-${id}`).

## Token window (v1: doctor / patient)

- **Doctor**: JWT `nbf` = `start_time − 10m`, `exp` = `end_time + 90m`; issuance allowed only while `now` is inside that window.
- **Patient**: JWT `nbf` = `start_time − 5m`, `exp` = `end_time + 60m`; same issuance rule.

## JWT payload (high level)

Claims include `aud`, `iss`, `sub`, `room`, `exp`, `nbf`, and `context.user` / `context.features` / optional `context.mediloop` (ids and role only — **no PHI**).

## Frontend flow

1. User opens meeting UI → `fetchTeleconsultationByIdApi` + `postTeleconsultationJitsiAccessTokenApi`.
2. Mount `TeleconsultationJitsiEmbed` with returned `jitsiDomain`, `roomName`, `jwt`.
3. Leaving the call → `patchTeleconsultationApi(id, { status: "completed" })` via Deno API (no Supabase in meeting UI).

## Env (backend)

See `docs/JITSI_SERVER_AND_PERFORMANCE_GUIDE.md` and set in `.env` / `.env.dev` or Vault:

- `JITSI_DOMAIN` — hostname only, e.g. `teleconsult.mediloop.com` or your local Jitsi host.
- `JITSI_APP_ID` — must match Jitsi JWT app id configuration.
- `JITSI_APP_SECRET` — shared secret for HS256 (never expose to the browser). In production, prefer Vault KV **`secret/data/jitsi`** (optional path merged by `backend/shared/config/env.ts`); environment variables still work when Vault is unused or as fallback.

## Assistant / interpreter

**Out of scope for v1**; types and services can be extended later when assignment data exists.
