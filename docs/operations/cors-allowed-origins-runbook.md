# CORS allowed origins — operational runbook

Operator guide for **`CORS_ALLOWED_ORIGINS`** after PR #241 (env-based CORS allowlist).

**Code:** `backend/shared/config/corsPolicy.ts` — used by `backend/main.ts` and `backend/test-server.ts`.

**Related:** [public app subdomain strategy](../architecture/public-app-subdomain-strategy.md)

---

## When to set this

| Environment | Requirement |
|-------------|-------------|
| **Local dev** | Usually **unset** — defaults include `localhost:3000`, `:3004`, `:5173` |
| **Staging / production** | **Set explicitly** — open CORS (`origin: "*"`) is removed |

If unset in production, only HTTPS origins from `FRONTEND_URL`, `PUBLIC_FRONTEND_URL`, and `SERVICE_URL` are allowed. That typically **misses** marketplace, careers, developers, and the public website.

---

## Variable

```env
CORS_ALLOWED_ORIGINS=<comma-separated origins, no trailing slashes>
```

- Origins must match the browser `Origin` header exactly (scheme + host + port).
- Use **HTTPS** in staging/production.
- No wildcards — list each origin explicitly.

---

## Production (`.com` topology)

Per [public-app-subdomain-strategy](../architecture/public-app-subdomain-strategy.md):

| App | Production origin |
|-----|-------------------|
| Website | `https://mediloop.com` |
| Website (www) | `https://www.mediloop.com` |
| Dashboard | `https://app.mediloop.com` |
| Marketplace | `https://shop.mediloop.com` |
| Developers | `https://developers.mediloop.com` |
| Careers | `https://careers.mediloop.com` |

**Example (copy-paste for API host env):**

```env
CORS_ALLOWED_ORIGINS=https://mediloop.com,https://www.mediloop.com,https://app.mediloop.com,https://shop.mediloop.com,https://developers.mediloop.com,https://careers.mediloop.com
```

Add any staging-specific hostnames (preview URLs, alternate TLD) as extra comma-separated entries.

---

## Production / staging (`.lu` TLD)

If DNS serves `.lu` instead of `.com`, substitute accordingly:

```env
CORS_ALLOWED_ORIGINS=https://mediloop.lu,https://www.mediloop.lu,https://app.mediloop.lu,https://shop.mediloop.lu,https://developers.mediloop.lu,https://careers.mediloop.lu
```

---

## Co-hosted UAT (website hash routes)

When marketplace or careers share the **website** origin (legacy UAT), include only the website origin — not separate shop/careers subdomains:

```env
CORS_ALLOWED_ORIGINS=https://mediloop.com,https://www.mediloop.com,https://app.mediloop.com,https://developers.mediloop.com
```

---

## Deploy checklist

1. Set `CORS_ALLOWED_ORIGINS` on the **API** service (not on static frontends).
2. **Restart** the Deno backend after changing env.
3. Smoke-test from each app (browser DevTools → Network → confirm API responses include `Access-Control-Allow-Origin` for that app's origin).
4. If a new public app subdomain is added, append its origin and redeploy the API.

---

## Troubleshooting

| Symptom | Likely cause | Fix |
|---------|--------------|-----|
| API works in curl but fails in browser with CORS error | Origin not in allowlist | Add exact browser origin to `CORS_ALLOWED_ORIGINS` |
| Dashboard works, marketplace fails | Marketplace origin missing | Add `https://shop.*` (or co-hosted website origin) |
| Preflight OPTIONS fails | Origin not allowed | Same — list the requesting origin |
| Local dev broken after merge | Custom Vite port | Add `http://localhost:<port>` or set `CORS_ALLOWED_ORIGINS` locally |

---

## Security notes

- Production never falls back to `origin: "*"`.
- Test env (`DENO_ENV=test`) allows any localhost origin for CI — do not use test mode in production.
- `CORS_ALLOWED_ORIGINS` overrides all defaults when set (even in development) — keep unset locally unless debugging a specific allowlist.
