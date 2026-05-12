## Teleconsultation Capture Script

This script captures:

1. full workspace screenshot
2. mini-call screenshot
3. create-prescription page with mini-call screenshot
4. a Playwright video artifact with the interaction flow

### 1) Install Playwright dependencies

```bash
npm i -D @playwright/test
npx playwright install chromium
```

### 2) Set environment variables

**Required**

- `E2E_LOGIN_EMAIL` — real account (doctor recommended)
- `E2E_LOGIN_PASSWORD` — that account’s password

**Optional**

- `E2E_BASE_URL` — frontend origin (default `http://localhost:5173` from `playwright.config.ts`)
- `E2E_API_BASE_URL` — backend origin for listing teleconsultations (default `http://localhost:8000`, same as `VITE_API_URL` in the app). Set this if your API is not on port 8000.
- `E2E_TELECONSULTATION_ID` — if set, forces that consultation; if omitted, after login the script runs `GET {E2E_API_BASE_URL}/api/teleconsultations` **in the browser** using the same headers as the app (`Authorization` + optional `X-Mediloop-*` from `localStorage`) and picks a suitable row:
  - future `end_time`
  - not in-person (heuristic on `reason`)
  - prefers **today + confirmed**, then any confirmed, then pending

PowerShell example:

```powershell
$env:E2E_BASE_URL="http://localhost:5173"
$env:E2E_LOGIN_EMAIL="doctor@example.com"
$env:E2E_LOGIN_PASSWORD="your-real-password"
# Optional — omit to auto-pick:
# $env:E2E_TELECONSULTATION_ID="3f0c7d55-9f0a-4c8c-9fd3-1e7c9f2a7c11"
```

### 3) Run capture

```bash
npm run capture:teleconsultation
```

Headed (watch the browser):

```bash
npm run capture:teleconsultation:headed
```

### Output

- Screenshots: `e2e-captures/`
  - `1-full-workspace.png`
  - `2-mini-call.png`
  - `3-prescription-with-mini.png`
- Video: `test-results/**/video.webm`
- HTML report: `playwright-report/index.html`

The picked teleconsultation id is attached to the test run as annotation `teleconsultation_id` (visible in the Playwright report).

### Notes

- Keep frontend + backend running; Vite proxies `/api` to the backend.
- If auto-pick finds nothing, create or confirm a teleconsultation for that doctor, or set `E2E_TELECONSULTATION_ID`.
- If your login submit button label differs, adjust selectors in:
  - `e2e/teleconsultation-capture.spec.ts`
