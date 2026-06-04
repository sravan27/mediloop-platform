# Next.js public app migration plan

**Status:** foundation / planning (does not replace production frontends yet).

**Related:**

- [public-apps-sso-identity.md](./public-apps-sso-identity.md) — cross-app SSO target (authorization-code, per-app callbacks)
- [public-app-subdomain-strategy.md](./public-app-subdomain-strategy.md) — shared URL config and subdomain boundaries
- [developer-platform-foundation.md](./developer-platform-foundation.md) — current developer docs in `apps/website`
- [shared-design-tokens.md](./shared-design-tokens.md) — `@mediloop/design-tokens`
- [pharmacy-shortage-future-phases.md](./pharmacy-shortage-future-phases.md) — fulfilment work continues in parallel

---

## Purpose

Prepare **SEO-facing** Mediloop frontends for Next.js migration without blocking UAT or operational dashboard work.

**Operational dashboard stays React SPA** — SEO is not a requirement there.

> **⚠️ Not all public surfaces are Next.js yet:** `apps/marketplace`, `apps/careers`, and `apps/developers-next` are **shipped Next.js** apps. **`apps/website` remains Vite** (`vite` dev/build in `package.json`) — the marketing site has **not** migrated. Do not assume `mediloop.com` runs the same stack as `shop.mediloop.com` until the website Next.js migration PR lands.

---

## Target app topology

| App | Current | Target domain | Next.js target | Auth (public layer) |
|-----|---------|---------------|----------------|---------------------|
| `apps/website` | React (Vite) — **target: Next.js** | `mediloop.com` | Migrate in place or `website-next` | Public marketing; SSO callback planned |
| `apps/marketplace` | **Shipped** — `apps/marketplace` | `shop.mediloop.com` | **Next.js app** (done) | Public browse; checkout TBD; `/auth/callback` planned |
| `apps/developers` | Routes in website (`/developers/*`) | `developers.mediloop.com` | **`apps/developers-next` POC + auth** | Supabase login; public docs without login |
| `apps/careers` | Routes in website (careers/jobs) | `careers.mediloop.com` | **`apps/careers` (shipped foundation)** | Supabase login (identity); Neon HR later |
| `apps/dashboard` | React (Vite) SPA | `app.mediloop.com` | **No migration** | Mediloop backend auth |

### Shipped in monorepo

| App | Path | Notes |
|-----|------|-------|
| `apps/developers-next` | POC + Supabase auth | Public docs, `/login`, `/console` placeholder |
| `apps/careers` | Foundation | Public jobs, candidate `/login`, account/applications placeholders |
| `apps/marketplace` | **Shipped foundation** | Public `/products` browse, SEO routes, live listings API; cart/checkout deferred |
| `@mediloop/public-supabase-auth` | Shared package | Browser client, sign-in/out, env helpers |
| `@mediloop/public-marketplace-catalog` | Shared package | Public marketplace listing client + compliance filters |

**Does not replace** `apps/website` developer/careers routes yet — UAT paths remain until cutover.

---

## Shared design system (avoid drift)

All **public** apps must share visual foundations through monorepo packages — not copy-paste UI.

| Package | Status | Contents |
|---------|--------|----------|
| `@mediloop/design-tokens` | **Exists** | Colors, typography scale, radius, shadows, spacing, Tailwind v3/v4 bridges |
| `@mediloop/catalog-ui` | **Exists** | Catalog browse/detail primitives (marketplace) |
| `@mediloop/public-marketplace-catalog` | **Exists** | Public listing fetch, mapper, compliance filters (live API only) |
| `@mediloop/ui` | **Planned** | Buttons, cards, layouts, navigation primitives shared across public apps |

**Rules:**

- Public apps (`website`, `developers`, `marketplace`, `careers`) consume tokens + `@mediloop/ui` progressively.
- **Dashboard** may consume tokens/primitives but keeps **operational layouts independent** (sidebar, workspace shells, clinical flows).
- Do not duplicate button/card/nav implementations per app.

---

## Auth boundary (critical)

```text
Supabase (public apps)          Neon / Mediloop backend
─────────────────────          ─────────────────────────
Identity / session             Supplier tenant membership
Developer portal login         supplier_admin | supplier_staff | supplier_developer
Careers candidate login        API key authority
Community/blog comments (later) Marketplace entitlements
                               Operational RBAC
                               Prescription / clinical workflows
```

**Do not duplicate operational RBAC in Supabase.**

### One shared Supabase auth project (developers + careers)

Use **one** Supabase Auth project for both public portals. Same env vars in both Next.js apps:

```text
NEXT_PUBLIC_SUPABASE_URL       # same value in developers-next and careers
NEXT_PUBLIC_SUPABASE_ANON_KEY  # same value in developers-next and careers
```

| Sign-in origin | Redirect after auth |
|----------------|---------------------|
| `developers.mediloop.com/login` | `/console` or `?returnTo=` |
| `careers.mediloop.com/login` | `/candidate/account` or `?returnTo=` |

The same Supabase user may use both portals. Profile data stays **app-specific** (`developer_profiles`, `candidate_profiles` — planned in Supabase). Operational authority (supplier tenants, API keys, marketplace permissions) remains in Neon/backend only.

| Layer | Responsibility |
|-------|----------------|
| **Supabase** | Public/community/developer/candidate **identity and session** only |
| **Backend (Neon)** | Tenant membership, roles, API keys, marketplace permissions, all operational authority |

Developer console API key creation (future) calls Mediloop backend and requires linked supplier tenant membership — keys are never authoritative in Supabase.

---

## Per-app direction

### Developers (`developers.mediloop.com`)

**Evolve toward:** docs · blog · changelog · events/community · API console · webhooks · integration logs.

**Current docs IA** (migrating from `apps/website`):

| Section | Routes |
|---------|--------|
| Overview | `/`, `/docs` |
| Getting started | `/docs/getting-started` |
| Supplier API | `/docs/supplier-api`, authentication, API keys, catalog import, marketplace publishing, errors |
| Changelog | `/docs/changelog` |
| Coming soon | sandbox, webhooks |
| Future | `/blog`, `/events`, `/community`, `/console` (authenticated) |

- **Public:** docs, blog, changelog, events — no login required (SEO, discovery).
- **Protected:** `/console`, `/account` — Supabase session required; supplier tenant linking (Neon) comes next.

### Marketplace (`shop.mediloop.com`)

**Shipped foundation (`apps/marketplace`, local port 3004):**

| Route | Status |
|-------|--------|
| `/` | Marketplace home + compliance notice |
| `/products` | Live public listings (pharmacy + supplier), filtered for public-safe products only |
| `/products/[productId]` | Basic detail + placeholder for checkout phases |
| `/categories` | Placeholder taxonomy |
| `/cart` | Marketplace-local cart (localStorage on shop subdomain); checkout/payment deferred — website cart is separate domain scope |
| `sitemap.xml`, `robots.txt` | SEO preparation |

- SEO-first product discovery
- Public-safe commerce aggregation (pharmacy + supplier listings via `GET /api/public/marketplace/listings`)
- **No mock products as purchasable stock** in marketplace app — live API is source of truth
- **Prescription workflows stay in dashboard/backend**
- **Dashboard still owns** pharmacy/supplier operational marketplace publishing
- Future phases: checkout/payment, Stripe marketplace payments, commission settlement, cart migration, production DNS cutover

### Careers (`careers.mediloop.com`)

**Isolated from future HR SaaS operational backend** at the public layer.

| Phase | Scope |
|-------|--------|
| **Now (shipped foundation)** | Public job pages (`/jobs`), candidate login (Supabase), `/candidate/account`, `/candidate/applications` placeholders |
| **Later** | Operational recruitment engine on Neon schema-based multi-tenant backend |
| **Always** | Careers **public site** remains SEO/public-facing layer |

### Website (`mediloop.com`)

- Marketing, trust, partner acquisition
- Footer **Developers** → `developers.mediloop.com`
- `/products` → transition CTA to marketplace app (canonical on `shop.mediloop.com`)
- `/careers` → transition CTA to careers app

---

## Next.js migration priority

Strategic order (docs/SEO value + subdomain extraction first):

| Order | App | Rationale |
|-------|-----|-----------|
| 1 | **developers** | Docs/blog/changelog are SEO-critical; subdomain already planned; POC in this PR |
| 2 | **website** | Core marketing; migrate page-by-page after developers pattern proven |
| 3 | **marketplace** | **Foundation shipped** — product discovery SEO; `@mediloop/catalog-ui` + `@mediloop/public-marketplace-catalog` |
| 4 | **careers** | **Foundation shipped** — job listing SEO; Supabase → Neon HR later |
| — | **dashboard** | **No Next.js** unless business needs change |

Alternative phasing (marketing-first) is possible for website homepage — but developers app should lead the Next.js toolchain validation.

---

## Migration strategy

### Principles

1. **Do not block UAT** — existing Vite apps remain production until cutover per app.
2. **Page-by-page** — migrate routes incrementally; preserve URL paths where possible.
3. **Preserve URLs** — use redirects from old paths during transition (`/developers/*` → developers subdomain).
4. **Independent deployability** — each app builds and deploys separately.
5. **Shared packages** — tokens and UI primitives, not duplicated components.

### In-place vs `-next` suffix

| Approach | When |
|----------|------|
| `apps/developers-next` → rename to `apps/developers` | **Preferred for POC** — parallel app until cutover |
| Migrate `apps/website` in place | Only when Next.js toolchain is proven and CI updated |
| Extract `apps/marketplace` fresh | Clean boundary from `/products` |

### SEO deliverables (each public app)

- `metadata` / `generateMetadata` per route
- Canonical URLs
- `sitemap.xml` / `robots.txt`
- Open Graph + Twitter cards
- Structured data (JSON-LD) where applicable — products, jobs, docs breadcrumbs
- i18n strategy (defer full i18n until app boundary stable)

### What stays unchanged during migration

- `apps/dashboard` — React SPA
- Backend APIs and Neon schema
- Prescription / clinical / pharmacy operational flows
- Current UAT smoke paths on existing website routes until explicit cutover

---

## Developer docs route mapping (website → developers app)

| Current (`apps/website`) | Target (`developers.mediloop.com`) |
|--------------------------|-------------------------------------|
| `/developers` | `/` or `/docs` |
| `/developers/getting-started` | `/docs/getting-started` |
| `/developers/authentication` | `/docs/supplier-api/authentication` |
| `/developers/supplier-api` | `/docs/supplier-api` |
| `/developers/supplier-api/catalog-import` | `/docs/supplier-api/catalog-import` |
| `/developers/supplier-api/marketplace-publishing` | `/docs/supplier-api/marketplace-publishing` |
| `/developers/supplier-api/api-keys` | `/docs/supplier-api/api-keys` |
| `/developers/supplier-api/errors` | `/docs/supplier-api/errors` |
| `/developers/changelog` | `/docs/changelog` |
| `/developers/sandbox` | `/docs/sandbox` (coming soon) |
| `/developers/webhooks` | `/docs/webhooks` (coming soon) |

Become Partner **View API Documentation** → `https://developers.mediloop.com/docs/supplier-api`

---

## Deployment (future — not required for this PR)

### Subdomain routing

| Host | App | Port (local dev) |
|------|-----|------------------|
| `mediloop.com` | website | 5173 (current Vite) |
| `developers.mediloop.com` | developers-next → developers | 3003 |
| `shop.mediloop.com` | marketplace | 3004 |
| `careers.mediloop.com` | careers | 3005 |
| `app.mediloop.com` | dashboard | 5174 |

Local dev: use port-per-app or reverse proxy (Caddy/nginx) — no production domain required yet.

### Cloud targets

- **AWS** — S3 + CloudFront or Amplify per static/SSR app; ECS/Lambda for SSR if needed
- **OVHcloud** — Object storage + CDN or Kubernetes ingress per subdomain
- **Both** — possible split (e.g. EU data residency on OVH, global CDN on AWS)

### Environment variables (pattern)

| Variable | Apps | Purpose |
|----------|------|---------|
| `NEXT_PUBLIC_MEDILOOP_API_BASE` | developers, marketplace, careers | Backend API |
| `NEXT_PUBLIC_SUPABASE_URL` | developers, careers | **Same shared** Supabase auth project |
| `NEXT_PUBLIC_SUPABASE_ANON_KEY` | developers, careers | **Same shared** Supabase auth project |
| `NEXT_PUBLIC_SITE_URL` | all public Next apps | Canonical URLs, sitemap |
| `MEDILOOP_API_BASE` | dashboard | Operational API (existing) |

**Never** put API key secrets or service role keys in `NEXT_PUBLIC_*`.

### CI/CD build matrix (target)

```yaml
# Illustrative — not wired in this PR
matrix:
  app: [website, dashboard, developers-next, marketplace, careers]
  include:
    - app: dashboard
      framework: vite
    - app: developers-next
      framework: nextjs
```

Each app: `npm ci` → lint → test → build → deploy artifact independently.

GitHub Actions today: `backend-ci.yml` only — frontend matrix is **future work**.

---

## PR sequence (platform split)

| PR | Scope | Status |
|----|--------|--------|
| PR #159 | Next.js migration plan + `developers-next` POC | **Shipped** |
| **Supabase auth foundation** | `@mediloop/public-supabase-auth`, developers + careers login | **Shipped** |
| **Page migration** | Developer docs + careers content → dedicated apps; website CTAs | **Shipped** |
| Public app subdomain URL config | `@mediloop/public-app-urls` link boundaries | **Shipped** |
| **Next** | Marketplace app extraction foundation (`/products`) | Planned |
| **Later** | Full website Next.js migration | Planned |

> Note: PR numbering in planning docs may differ from GitHub PR numbers for pharmacy shortage work.

---

## SSO / identity (PR-0+)

Canonical design: [public-apps-sso-identity.md](./public-apps-sso-identity.md).

- Mediloop Auth at `auth.mediloop.com`; **authorization-code exchange** to each public Next app
- Per-app `/auth/callback` and **httpOnly** session cookies (`shop`, `developers`, `careers`, `mediloop.com` when website is Next)
- `marketplace.customer_profiles`; same `auth.users` can upgrade to patient/professional/supplier
- **Dashboard** stays Vite on `app.mediloop.com` — initiates SSO, does not host public callbacks
- **Supabase** on developers/careers is transitional until PR-9 cutover

---

## Verification

```bash
npm install
npm run test:public-app-urls
npm run test:developers-next
npm run test:careers
npm run test:website
npm run build:developers-next
npm run build:careers
npm run build:website
```

POC builds should not affect `npm run build:website` or `npm run build:dashboard`.

---

## Changelog

| Date | Change |
|------|--------|
| 2026-06-01 | PR-0 `public-apps-sso-identity.md`; website Vite vs Next callouts; marketplace shipped |
| 2026-05-28 | Initial migration plan + `apps/developers-next` POC |
| 2026-05-28 | Supabase auth foundation for developers + careers apps |
| 2026-05-28 | Migrate developer/careers pages to dedicated apps; website transition CTAs |
