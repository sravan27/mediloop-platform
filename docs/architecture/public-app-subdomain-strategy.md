# Public app subdomain strategy

**Status:** foundation — marketplace app extraction in progress; shared URL config and cross-app link boundaries (no production DNS cutover yet).

**Related:**

- [public-apps-sso-identity.md](./public-apps-sso-identity.md) — **canonical** cross-app SSO (authorization-code exchange, per-app callbacks)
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

| App | Monorepo path | Production domain | Local dev | Framework (repo today) |
|-----|---------------|-------------------|-----------|-------------------------|
| Marketing website | `apps/website` | `mediloop.com` | http://localhost:3001 | **Vite** — Next.js is the **target**, not shipped |
| Operational dashboard | `apps/dashboard` | `app.mediloop.com` | http://localhost:3000 | **Vite SPA** (no SEO migration) |
| Developer platform | `apps/developers-next` | `developers.mediloop.com` | http://localhost:3003 | **Next.js** (shipped) |
| Marketplace | `apps/marketplace` | `shop.mediloop.com` | http://localhost:3004 | **Next.js** (shipped) |
| Careers | `apps/careers` | `careers.mediloop.com` | http://localhost:3005 | **Next.js** (shipped) |

**API CORS (staging/production):** set `CORS_ALLOWED_ORIGINS` on the backend — see [cors-allowed-origins-runbook](../operations/cors-allowed-origins-runbook.md).

**Dashboard stays Vite SPA** — not a public SEO app.

> **⚠️ `apps/website` is still Vite:** Only marketplace, careers, and developers-next are separate **Next.js** apps in the monorepo today. The main marketing site (`mediloop.com`) has **not** migrated to Next.js yet — verify `apps/website/package.json` before assuming SSR/sitemaps or `/auth/callback` on the website build.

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
| Careers (Next) | `apps/careers/src/lib/publicAppUrls.ts` |
| Marketplace (Next) | `apps/marketplace/src/lib/publicAppUrls.ts` |

---

## Environment variables

Both `VITE_*` (Vite) and `NEXT_PUBLIC_*` (Next.js) prefixes are supported.

| Variable | Purpose |
|----------|---------|
| `*_MEDILOOP_WEBSITE_URL` | Marketing site origin |
| `*_MEDILOOP_DASHBOARD_URL` | Operational dashboard origin |
| `*_MEDILOOP_DEVELOPERS_URL` | Developer platform origin |
| `*_MEDILOOP_MARKETPLACE_URL` | Marketplace origin (defaults to `http://localhost:3004`) |
| `*_MEDILOOP_CAREERS_URL` | Careers origin (defaults to `http://localhost:3005`) |

**Legacy:** `VITE_DASHBOARD_URL` still maps to dashboard when `VITE_MEDILOOP_DASHBOARD_URL` is unset.

### Local defaults (no `.env` required)

```text
website     → http://localhost:3001
dashboard   → http://localhost:3000
developers  → http://localhost:3003
marketplace → http://localhost:3004
careers     → http://localhost:3005
```

When `*_MEDILOOP_MARKETPLACE_URL` matches the website origin, marketplace links fall back to `/#/products` for UAT compatibility.
When `*_MEDILOOP_CAREERS_URL` matches the website origin, careers links fall back to `/#/careers` for UAT compatibility.

---

## Shared Supabase auth package

`@mediloop/public-supabase-auth` provides browser-only helpers for public apps:

- Supabase browser client factory
- Session getter, sign-in (password + magic link), sign-out
- Env resolution for `NEXT_PUBLIC_SUPABASE_*` and `VITE_SUPABASE_*`

**Env vars (developers + careers):**

| Variable | Purpose |
|----------|---------|
| `NEXT_PUBLIC_SUPABASE_URL` | Supabase project URL |
| `NEXT_PUBLIC_SUPABASE_ANON_KEY` | Supabase anon key (public) |

Each Next.js app wraps `@supabase/ssr` for cookie sessions in middleware and route handlers.

### One shared Supabase auth project

**Do not create separate Supabase auth projects for developers and careers.**

Both portals use the **same** `NEXT_PUBLIC_SUPABASE_URL` and `NEXT_PUBLIC_SUPABASE_ANON_KEY`. One `auth.users` record can sign into either app:

| Portal | Login | Default post-login redirect |
|--------|-------|----------------------------|
| `developers.mediloop.com` | `/login` | `/console` (or `returnTo`) |
| `careers.mediloop.com` | `/login` | `/candidate/account` (or `returnTo`) |

Sessions are **per subdomain** (each app sets its own auth cookies). Identity is **shared** — the same email/password works on both apps; a user may be a developer, a candidate, or both.

**App-specific profiles** (future Supabase tables, not operational RBAC):

| Table | Scope |
|-------|--------|
| `developer_profiles` | Developer portal preferences, console UI state |
| `candidate_profiles` | Careers candidate display data |

Supplier tenant membership, roles, and API keys stay in **Neon/backend** — never duplicated in Supabase.

---

## Auth boundaries (Supabase vs Neon)

**Target (see [public-apps-sso-identity.md](./public-apps-sso-identity.md)):** Mediloop Auth at `auth.mediloop.com` with authorization-code SSO to each public Next app. Supabase login on developers/careers is **transitional**.

```text
Supabase (transitional — developers/careers)   Neon / Mediloop backend (target for all)
────────────────────────────────────────────   ─────────────────────────────────────
Identity + session only (until PR-9 cutover)   auth.users — source of truth
                                               Supplier tenant membership, API keys
                                               Marketplace entitlements, customer_profiles
                                               Operational RBAC, clinical workflows
```

**Do not store supplier tenant authority in Supabase.**  
**Do not create API keys in Supabase.**  
**Dashboard auth** — Vite SPA on `app.mediloop.com`; Mediloop backend JWT today; initiates SSO to public apps.

### Developers app

| Area | Auth |
|------|------|
| `/`, `/docs/*`, `/blog`, `/changelog`, `/community`, `/events` | Public — no login |
| `/login`, `/auth/callback` | Supabase sign-in |
| `/account`, `/console` | Supabase session required |

Console placeholder shows developer email, “Link supplier account”, and documents that API keys are managed by Neon/backend.

### Careers app

| Area | Auth |
|------|------|
| `/`, `/jobs`, `/jobs/[slug]` | Public — no login |
| `/login`, `/auth/callback` | Supabase candidate sign-in (temporary) |
| `/candidate/account`, `/candidate/applications` | Supabase session required |

Supabase is **temporary identity** for candidates. Application records and HR SaaS operations will migrate to a Neon recruitment backend later.

---

## App ownership matrix (migration status)

| Domain | Canonical app | Website during transition |
|--------|---------------|-------------------------|
| Marketing | `apps/website` | Owns `/`, `/about-us`, partner pages |
| Developer docs/platform | `apps/developers-next` | `/developers/*` → CTA redirect to developers app |
| Careers / jobs | `apps/careers` | `/careers`, `/jobs/:id` → CTA redirect to careers app |
| Marketplace / products | `apps/marketplace` | `/products`, `/products/:id` → CTA redirect to marketplace app |
| Operational | `apps/dashboard` | Login links only — no public SEO content |

**SEO canonical ownership:** developer docs and changelog on `developers.mediloop.com`; careers and job listings on `careers.mediloop.com`; public product discovery on `shop.mediloop.com` (`apps/marketplace`); marketing pages on `mediloop.com`.

**Dashboard still owns** pharmacy and supplier operational marketplace publishing (listing create/update, compliance review). Checkout, Stripe marketplace payments, commission settlement, and cart migration remain future phases.

**Remaining extraction:** cart/checkout migration; full product detail UX; production DNS cutover for `shop.mediloop.com`.

---

## Link boundaries

| Source | Link | Target |
|--------|------|--------|
| Website footer | Developers | `{developers}/` |
| Website footer | Careers | `{careers}/` (default `http://localhost:3005`) |
| Website developer docs | Developer login | `{developers}/login` |
| Website HR pages | Candidate login | `{careers}/login` |
| Website Become Partner | View API Documentation | `{developers}/docs/supplier-api` |
| Website header | Products | `{marketplace}/products` (default `http://localhost:3004/products`) |
| Website header | Login / Sign up | `{dashboard}/login`, `/signup` |
| Developers-next header | Mediloop.com | website URL |
| Developers-next header | Supplier portal | dashboard URL |
| Developers-next header | Login | `/login` (same origin) |
| Careers header | Candidate login | `/login` (same origin) |
| Marketplace header | Products | `/products` (same origin) |
| Marketplace header | Mediloop.com | website URL |

**Unchanged:** `apps/website` `#/developers/*` and `#/recruitment/login` routes remain for UAT until content cutover.

---

## Public vs operational boundary

```text
Public apps (SEO, discovery)          Operational dashboard
────────────────────────────          ───────────────────────
website, developers, marketplace,     app.mediloop.com
careers                               Neon/backend RBAC
Supabase = identity only              API keys, tenants, clinical flows
```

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
| Marketplace | **Shipped foundation** | `/`, `/products`, product detail placeholder, `/categories`, `/cart` placeholder; live public listings API only |
| Careers | Next.js `apps/careers` | Extract jobs; Supabase identity now, Neon HR later |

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

## Deferred (out of scope for auth foundation PR)

- Linking Supabase developer identity to supplier tenant (Neon `supplier_developer`)
- API key creation from developers app
- OAuth apps, webhooks, usage analytics
- Real job application workflow
- Neon HR/recruitment backend
- DNS + production cutover
- Deployment automation

---

## Changelog

| Date | Change |
|------|--------|
| 2026-05-28 | `@mediloop/public-app-urls`, website + developers-next link boundaries |
| 2026-05-28 | `@mediloop/public-supabase-auth`, developers + careers Supabase login foundation |
| 2026-05-28 | Developer + careers page migration to dedicated apps; website transition CTAs |
| 2026-05-30 | Public app content migration — marketplace browse/detail, careers job content, developer doc test coverage |
| 2026-05-28 | Marketplace app foundation (`apps/marketplace`); website `/products` transition CTAs |
| 2026-06-01 | Link to `public-apps-sso-identity.md`; auth boundary notes updated for Mediloop SSO target |
