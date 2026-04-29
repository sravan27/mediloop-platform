# Mediloop + self-hosted Jitsi — server & performance notes

## Domains

- **Tenant / app UI**: `*.mediloop.com` (or your dev host).
- **Jitsi (media plane)**: dedicated host, e.g. **`teleconsult.mediloop.com`** (production) or a dev hostname mapped to Docker Jitsi.

Tenant isolation is enforced in **Mediloop** before issuing a Jitsi JWT — not by giving each tenant its own Jitsi DNS name (optional premium pattern for later).

## TLS

Use HTTPS end-to-end. The frontend loads `https://<JITSI_DOMAIN>/external_api.js` and embeds the conference iframe against the same host.

## Auth

- Enable **JWT authentication** on the Jitsi stack; `iss` / `aud` / `sub` / `room` must match what Prosody is configured to accept.
- Backend env: `JITSI_DOMAIN`, `JITSI_APP_ID`, `JITSI_APP_SECRET` (see `backend/shared/config/env.ts`).

## TURN

For real networks (NAT, corporate Wi‑Fi), deploy **coturn** (or equivalent) and wire it into Jitsi. Without TURN, expect higher join failure rates.

## Scaling (later)

1. Single stack for MVP (web + Prosody + Jicofo + JVB on one VM is fine for dev).
2. Split **JVB** onto its own node(s) as load grows.
3. Prefer **more bridges** over one giant machine for real-time media.

## Recording

Default posture: **no recording** until there is a clear clinical/legal workflow. If added, use separate **Jibri** nodes and explicit consent/retention.

## Local development (placeholder)

1. Run a self-hosted Jitsi stack (e.g. official Docker guide) on a hostname you control (`/etc/hosts` → `jitsi.local`).
2. Configure JWT auth with the same `JITSI_APP_ID` / `JITSI_APP_SECRET` as the Mediloop backend `.env.development`.
3. Set `JITSI_DOMAIN=jitsi.local` (example) and restart the Deno API.
4. Open a teleconsultation in the app and join — the iframe should load from your Jitsi host.

### Convenience stack in this repository

Use **`infra/jitsi/`**: vendored [docker-jitsi-meet](https://github.com/jitsi/docker-jitsi-meet) `docker-compose.yml`, **`jitsi.docker.env.example`** (copy to `.env` in that folder), and `gen-passwords.sh`, with ports chosen so **HTTP 8001 / HTTPS 8443** avoid conflicting with the Mediloop API on **8000**. Follow **`infra/jitsi/README.md`**.

If Jitsi is **not** configured, `POST .../jitsi/access-token` returns **503** with a clear error message.

## Operations

Monitor: concurrent conferences, bridge CPU, packet loss, TURN usage, and Mediloop-side **`teleconsultation_token_issued`** logs (extensible to join/leave/end events).
