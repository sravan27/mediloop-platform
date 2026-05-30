# Public app subdomain strategy

**Status:** foundation — shared URL config and cross-app link boundaries (no DNS cutover, no app extraction yet).

**Related:**

- [nextjs-public-app-migration-plan.md](./nextjs-public-app-migration-plan.md)
- [developer-platform-foundation.md](./developer-platform-foundation.md)
- [shared-design-tokens.md](./shared-design-tokens.md)

---

## Purpose

Prepare Mediloop for **independent public frontend apps** on subdomains while:

- keeping **production behavior** on existing Vite apps during UAT
- avoiding hardcoded `localhost` URLs across codebases
- separating **public SEO surfaces** from the **operational dashboard**

---

## Target topology

| App | Monorepo path | Production domain | Local dev |
|-----|---------------|-------------------|-----------|
| Marketing website | `apps/website` | `mediloop.com` | http://localhost:3001 |
| Operational dashboard | `apps/dashboard` | `app.mediloop.com` | http://localhost:3000 |
| Developer platform | `apps/developers-next` → `apps/developers` | `developers.mediloop.com` | http://localhost:3003 |
| Marketplace | `apps/marketplace` (future) | `shop.mediloop.com` | http://localhost:3004 (placeholder) |
| Careers | `apps/careers` (future) | `careers.mediloop.com` | http://localhost:3005 (placeholder) |

**Dashboard stays React SPA** — not a public SEO app.

---

## Shared URL package

`@mediloop/public-app-urls` resolves base URLs from environment with safe local defaults:

```ts
import { resolvePublicAppUrls, developersDocsUrl, marketplaceHomeUrl } from "@mediloop/public-app-urls";
```

Per-app thin wrappers:

| App | Module |
|-----|--------|
| Website (Vite) | `apps/website/src/lib/publicAppUrls.ts` |
| Developers (Next) | `apps/developers-next/src/lib/publicAppUrls.ts` |

---

## Environment variables

Both `VITE_*` (Vite) and `NEXT_PUBLIC_*` (Next.js) prefixes are supported.

| Variable | Purpose |
|----------|---------|
| `*_MEDILOOP_WEBSITE_URL` | Marketing site origin |
| `*_MEDILOOP_DASHBOARD_URL` | Operational dashboard origin |
| `*_MEDILOOP_DEVELOPERS_URL` | Developer platform origin |
| `*_MEDILOOP_MARKETPLACE_URL` | Marketplace origin (falls back to website `/#/products`) |
| `*_MEDILOOP_CAREERS_URL` | Careers origin (falls back to website `/#/careers`) |

**Legacy:** `VITE_DASHBOARD_URL` still maps to dashboard when `VITE_MEDILOOP_DASHBOARD_URL` is unset.

### Local defaults (no `.env` required)

```text
website     → http://localhost:3001
dashboard   → http://localhost:3000
developers  → http://localhost:3003
marketplace → http://localhost:3001  (+ /#/products until app extracted)
careers     → http://localhost:3001  (+ /#/careers until app extracted)
```

---

## Link boundaries (this PR)

| Source | Link | Target |
|--------|------|--------|
| Website footer | Developers | `{developers}/` |
| Website footer | Careers | website `/#/careers` or careers app |
| Website Become Partner | View API Documentation | `{developers}/docs/supplier-api` |
| Website header | Products | marketplace URL or website `/#/products` |
| Website header | Login / Sign up | `{dashboard}/login`, `/signup` |
| Developers-next header | Mediloop.com | website URL |
| Developers-next header | Supplier portal | dashboard URL |
| Developers-next header | Login | `{developers}/login` (PR2 placeholder) |

**Unchanged:** `apps/website` `#/developers/*` routes remain for UAT until content migration.

---

## Public vs operational boundary

```text
Public apps (SEO, discovery)          Operational dashboard
────────────────────────────          ───────────────────────
website, developers, marketplace,     app.mediloop.com
careers                               Neon/backend RBAC
Supabase = identity only (PR2+)       API keys, tenants, clinical flows
```

Do **not** duplicate operational RBAC in Supabase.

---

## Shared design system

Public apps share:

- `@mediloop/design-tokens` (exists)
- `@mediloop/ui` (planned — buttons, cards, nav primitives)

Dashboard may consume tokens but keeps operational layouts independent.

---

## SEO rationale

Separate subdomains allow:

- independent sitemaps, canonical URLs, structured data per product surface
- Next.js SSR/SSG for docs, marketplace, careers without touching dashboard SPA
- faster iteration on developer/marketplace SEO without redeploying clinical UI

---

## Future extraction

| App | When | Notes |
|-----|------|-------|
| Developers | After Next.js content migration | Move docs from `apps/website` |
| Marketplace | Next.js `apps/marketplace` | Extract `/products` |
| Careers | Next.js `apps/careers` | Extract jobs; Supabase → Neon HR later |

---

## Deployment (future)

### Subdomain routing

Reverse proxy / CDN maps host → app artifact:

```text
mediloop.com              → website build
developers.mediloop.com   → developers-next build
app.mediloop.com          → dashboard build
shop.mediloop.com         → marketplace build
careers.mediloop.com      → careers build
```

### Cloud targets

- **AWS** — S3 + CloudFront, Amplify, or ECS per app
- **OVHcloud** — Object storage + CDN or Kubernetes ingress
- EU residency may favor OVH; global CDN may use AWS — both supported by **per-app CI artifacts**

### CI/CD matrix (illustrative)

```yaml
strategy:
  matrix:
    include:
      - app: website
        framework: vite
      - app: dashboard
        framework: vite
      - app: developers-next
        framework: nextjs
```

Not wired in this PR — documented for post-UAT automation.

---

## Deferred (out of scope)

- Supabase login (PR2)
- Full docs migration off website
- Marketplace / careers app extraction
- DNS + production cutover
- Deployment automation

---

## Changelog

| Date | Change |
|------|--------|
| 2026-05-28 | `@mediloop/public-app-urls`, website + developers-next link boundaries |
