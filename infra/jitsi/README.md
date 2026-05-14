# Local Jitsi (Docker) for Mediloop teleconsultation

This folder vendors a **self-hosted Jitsi Meet** stack compatible with Mediloop’s **JWT** flow (`JITSI_DOMAIN`, `JITSI_APP_ID`, `JITSI_APP_SECRET` on the Deno API). It is **not** merged into the repo root `docker-compose.yml` because Jitsi’s default **HTTP 8000** would clash with the Mediloop API; ports are shifted in **`jitsi.docker.env.example`** (Docker Compose reads `.env` **here**, not your Mediloop root `.env.dev`).

From **`backend/`**, **`deno task start-app`** starts Vault, seeds Vault, then runs **`docker compose up -d`** in this directory (requires a local **`infra/jitsi/.env`**), waits up to ~2.5 minutes for the Meet HTTPS port from **`PUBLIC_URL`**, then starts the Deno API. You can still run **`docker compose up -d`** manually if you prefer.

## Prerequisites

- [Docker](https://docs.docker.com/get-docker/) (Docker Desktop on Windows is fine)
- A shell with **bash** and **openssl** to run `gen-passwords.sh` (Git Bash, WSL, macOS, or Linux)

## Setup

1. `cd infra/jitsi`

2. Copy environment and generate strong internal passwords:

   ```bash
   cp jitsi.docker.env.example .env
   bash gen-passwords.sh
   ```

3. Edit `.env`:

   - Set `JWT_APP_SECRET` to a strong secret (and use the **same** value for Mediloop `JITSI_APP_SECRET`).
   - Keep `JWT_APP_ID` aligned with Mediloop `JITSI_APP_ID` (default in `jitsi.docker.env.example`: `mediloop_dev`).
   - Adjust `PUBLIC_URL`, `HTTP_PORT`, and `HTTPS_PORT` if needed.

4. Start Jitsi:

   ```bash
   docker compose up -d
   ```

5. Open `PUBLIC_URL` in the browser (e.g. `https://127.0.0.1:8443`). Accept the **self-signed** certificate warning for local dev, or terminate TLS with a reverse proxy / mkcert in front.

6. Configure the **Mediloop backend** (same machine or CI):

   - `JITSI_APP_ID` = same as `JWT_APP_ID` in `.env`
   - `JITSI_APP_SECRET` = same as `JWT_APP_SECRET` in `.env`
   - `JITSI_DOMAIN` = **host only** of your Jitsi URL (no `https://`), e.g. `127.0.0.1` if `PUBLIC_URL` is `https://127.0.0.1:8443`
   - Optional: set **`JITSI_PUBLIC_URL`** on the API to the same value as **`PUBLIC_URL`** here (e.g. `https://127.0.0.1:8443`). On startup, `main.ts` opens a TCP socket to that host/port and logs whether Meet’s web port is listening (TLS is not validated).

7. Restart the Deno API so it picks up the new env.

## Lobby (patient waits for doctor)

For teleconsultations, Mediloop’s JWT marks **doctors as moderators** with **`lobby_bypass`**, and **patients** without bypass, so when the **lobby** feature is enabled in this stack, patients typically wait in the lobby until a doctor is present and can **admit** them. That matches a product rule of not treating the visit as “live” until the clinician is in the room, without hard-blocking join at the app layer.

In **`infra/jitsi/.env`**, set **`ENABLE_LOBBY=1`** (see **`jitsi.docker.env.example`**) and recreate the containers (`docker compose up -d`). If lobby is off, `lobby_bypass` in the token has no effect. Implementation detail: `backend/modules/clinical/services/jitsiJwtService.ts`.

## Mediloop env vs this folder’s `.env`

- **`infra/jitsi/.env`** — only for **Docker Compose** when starting the Jitsi containers (`CONFIG`, `PUBLIC_URL`, XMPP passwords, `JWT_APP_*` for Prosody, etc.).
- **Your Mediloop `.env` / `.env.dev` / Vault** — set at least **`JITSI_DOMAIN`**, **`JITSI_APP_ID`**, **`JITSI_APP_SECRET`** on the API so it can sign user JWTs. Values must match the JWT block in `infra/jitsi/.env` as described in step 6.

### HashiCorp Vault (recommended for `JITSI_APP_SECRET` in deployed environments)

The Deno API loads optional KV **`secret/data/jitsi`** (merged with `auth` / `oauth` / `legacy`). Put **`JITSI_APP_SECRET`** there in production; you can also store **`JITSI_DOMAIN`** and **`JITSI_APP_ID`** if you want all Jitsi settings in one place. If the `jitsi` path is missing, the server falls back to environment variables as before.

To **seed** Vault **`secret/data/jitsi`**, run **`deno task setup-vault`** from **`backend/`**. The script:

1. Loads **`backend/.env.development`** (or `.env.production`) via `loadEnvironment()`.
2. Merges **unset** keys from **`infra/jitsi/.env`** (same file Docker Compose uses for Jitsi), so **`JWT_APP_ID`**, **`JWT_APP_SECRET`**, **`PUBLIC_URL`**, etc. are picked up without duplicating them in TypeScript.
3. If **`JITSI_DOMAIN`** is still empty but **`PUBLIC_URL`** is present, sets **`JITSI_DOMAIN`** to the URL’s **hostname** (e.g. `127.0.0.1`).
4. Writes Vault using **`JITSI_*`** (with **`JWT_APP_*`** as fallbacks). Do not put secrets in `setupVault.ts` source.

Values in **`backend/.env.development`** win over **`infra/jitsi/.env`** when the same key exists in both.

## Troubleshooting (Windows)

If **`docker compose up`** fails with **`127.0.0.1:8080`** and **“forbidden by its access permissions”**, Windows (often **Hyper-V**) has reserved that port. This stack maps **JVB Colibri** to **`JVB_COLIBRI_PORT`** (compose default **`18081`**, not 8080). Set **`JVB_COLIBRI_PORT=18081`** in **`infra/jitsi/.env`** (or another free port), then **`docker compose up -d`** again. To inspect exclusions: **`netsh interface ipv4 show excludedportrange protocol=tcp`** (elevated shell).

## Updating the vendored compose

`docker-compose.yml` and `gen-passwords.sh` are copied from [jitsi/docker-jitsi-meet](https://github.com/jitsi/docker-jitsi-meet) (see `NOTICE`). Mediloop changes the **default `JVB_COLIBRI_PORT` host mapping** (8080 → 18081) for Windows; re-apply that line after a raw upstream download. To refresh:

```bash
curl -fsSL -o docker-compose.yml "https://raw.githubusercontent.com/jitsi/docker-jitsi-meet/master/docker-compose.yml"
curl -fsSL -o gen-passwords.sh "https://raw.githubusercontent.com/jitsi/docker-jitsi-meet/master/gen-passwords.sh"
```

## Production

Use a real DNS name, valid TLS (e.g. Let’s Encrypt via the upstream `.env` options), and **TURN** for NAT-heavy clients. See `docs/JITSI_SERVER_AND_PERFORMANCE_GUIDE.md`.
