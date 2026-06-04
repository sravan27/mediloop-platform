# Public apps SSO & identity architecture

**Status:** PR-0 — accepted target architecture (documentation only; not implemented in code yet).

**Scope:** Cross-application identity for all Mediloop surfaces — marketplace, careers, developers, marketing website, and operational dashboard — with Mediloop Auth as the single source of truth.

**Related:**

- [public-app-subdomain-strategy.md](./public-app-subdomain-strategy.md) — subdomain topology, URL package, deployment
- [nextjs-public-app-migration-plan.md](./nextjs-public-app-migration-plan.md) — Next.js extraction status per app
- [architecture-option-c-decisions.md](../architecture-option-c-decisions.md) — tenants, memberships, active context
- [auth-v2-migration-checklist.md](../auth-v2-migration-checklist.md) — current dashboard/backend JWT implementation

---

## 1. Confirmed application topology

### Public apps (separate Next.js projects — SEO, SSR, sitemaps)

Each app owns its own origin, build, canonical URLs, and auth callback route. They must **not** be merged back into a single SPA for SEO reasons.

| Monorepo path | Production domain | Local dev | Framework (repo today) | Primary role |
|---------------|-------------------|-----------|------------------------|--------------|
| `apps/marketplace` | `shop.mediloop.com` | http://localhost:3004 | **Next.js 15** (shipped) | Public product discovery, cart, checkout (future) |
| `apps/careers` | `careers.mediloop.com` | http://localhost:3005 | **Next.js 15** (shipped) | Jobs, candidate account (identity migrating to Mediloop Auth) |
| `apps/developers-next` | `developers.mediloop.com` | http://localhost:3003 | **Next.js 15** (shipped) | Docs, developer console (identity migrating to Mediloop Auth) |
| `apps/website` | `mediloop.com` | http://localhost:3001 | **Vite today** — **not Next.js in repo yet** | Marketing, partner pages, transitional CTAs to other apps |

> **⚠️ Website framework (do not assume migration):** As of this document, `apps/website` is still a **Vite** app (`package.json` → `"dev": "vite"`). It is **not** a Next.js project like `apps/marketplace`, `apps/careers`, or `apps/developers-next`. The **target** is Next.js on `mediloop.com` for SEO (SSR, sitemaps, canonical URLs). Until that lands in the monorepo, do **not** implement `mediloop.com/auth/callback` in production, and do **not** treat the marketing site as sharing the marketplace Next.js auth stack. SSO for `mediloop.com` is **planned** (PR-10).

### Operational app (no SEO)

| Monorepo path | Production domain | Local dev | Framework | Primary role |
|---------------|-------------------|-----------|-----------|--------------|
| `apps/dashboard` | `app.mediloop.com` | http://localhost:3000 | **Vite SPA** | Clinical, pharmacy, supplier, admin workflows |

The dashboard **does not** migrate to Next.js for SEO. It remains the operational shell and the primary entry for existing Mediloop users (patient, doctor, pharmacist, supplier staff, admin).

### Central auth (target hostname)

| Host | Role |
|------|------|
| **`auth.mediloop.com`** | Central authorization UI and token exchange (login, register, consent, step-up). Not a separate identity product — fronts the same Deno backend (`/api/auth/*`). |

Today, login often hits the API origin or `app.mediloop.com` directly. Implementation will introduce **`auth.mediloop.com`** as the canonical place users authenticate before returning to any app via authorization code.

---

## 2. Core principles

| Principle | Decision |
|-----------|----------|
| Identity source of truth | **`auth.users`** on Neon (Mediloop Auth / Deno backend) |
| Third-party IdP for core users | **No Clerk** for patients, professionals, suppliers, or marketplace customers |
| Public vs clinical data | Marketplace business data separated from clinical tables; identity stays global |
| Organizations | **Tenants/schemas for organizations only** — not per patient (see Option C) |
| SSO mechanism | **Authorization-code exchange** — not reliance on shared cookies alone |
| Per-app session | Each app sets its own **httpOnly** session cookie on its own origin |
| Account evolution | One `auth.users` row; profiles and roles added over time (marketplace → patient → professional) |

### Why authorization-code exchange (not cookies-only)

Public apps run on **different origins** (`shop.`, `careers.`, `developers.`, `mediloop.com`). Browser cookies do not automatically share sessions across subdomains unless carefully scoped, and `localStorage` JWTs in the dashboard must not be copied into Next apps.

**Preferred flow:**

1. User is unauthenticated on `shop.mediloop.com` (or clicks “Login” from dashboard).
2. Browser redirects to **`auth.mediloop.com`** (or dashboard-initiated authorize URL) with `client_id`, `redirect_uri`, `state`, `code_challenge` (PKCE for public clients).
3. User signs in (or is already signed in at central auth).
4. Auth server redirects to the app callback with a **short-lived authorization `code`** (one-time, ~60s).
5. App server (or secure route handler) exchanges `code` + `code_verifier` at backend **`POST /api/auth/oauth/token`** (name TBD) for app-scoped session establishment.
6. App sets **`httpOnly`, `Secure`, `SameSite=Lax`** session cookie on **its own origin** only.

Dashboard (Vite) may continue using Bearer JWT in memory/storage for API calls, but should use the **same authorize endpoint** when launching SSO into a public app.

---

## 3. Target SSO flow (marketplace example)

```text
User on app.mediloop.com (dashboard, logged in)
        │
        ▼
Clicks "Open marketplace" → backend builds authorize URL
        │
        ▼
auth.mediloop.com/authorize
  ?client_id=marketplace
  &redirect_uri=https://shop.mediloop.com/auth/callback
  &state=…
  &code_challenge=…
        │
        ▼
User already has Mediloop session at auth → issue authorization code
        │
        ▼
302 → https://shop.mediloop.com/auth/callback?code=…&state=…
        │
        ▼
Next.js route handler: POST code to backend token exchange
        │
        ▼
Set shop session cookie (httpOnly) + redirect to /products or returnTo
        │
        ▼
Marketplace BFF/API calls use shop session → backend validates app session
```

**Same pattern** (different `client_id` + callback path) for:

| App | Callback route (target) |
|-----|-------------------------|
| Marketplace | `https://shop.mediloop.com/auth/callback` |
| Developers | `https://developers.mediloop.com/auth/callback` |
| Careers | `https://careers.mediloop.com/auth/callback` |
| Website | `https://mediloop.com/auth/callback` (after Next migration) |

**Dashboard** does not use `/auth/callback` for its primary session; it uses existing Auth V2 login. It **initiates** SSO to public apps when linking out.

---

## 4. Session model per application

| Application | Session storage (target) | API authorization |
|-------------|--------------------------|-------------------|
| Dashboard | Access JWT (existing Auth V2) + optional refresh; **not** shared cookie with public apps | `Authorization: Bearer` + Option C headers |
| Marketplace | httpOnly **`mediloop_shop_session`** (name TBD) on `shop.mediloop.com` | Server-side session id → backend lookup |
| Developers | httpOnly app cookie on `developers.mediloop.com` | Same exchange pattern |
| Careers | httpOnly app cookie on `careers.mediloop.com` | Same exchange pattern |
| Website | httpOnly app cookie on `mediloop.com` | Same exchange pattern (post-migration) |
| Central auth | Short-lived auth session cookie on `auth.mediloop.com` only | Used during authorize/login only |

**Rules:**

- Do not store long-lived refresh tokens in `localStorage` on public Next apps.
- Do not pass dashboard JWT in query strings to public apps.
- Authorization codes are **single-use** and bound to `redirect_uri` + `client_id`.

---

## 5. User types and profiles

### Global identity

All humans map to **`auth.users`** (email, password hash or OAuth subject, global role string, `email_verified`, status).

### Marketplace-only customers (public visitors)

Visitors who buy on the shop without a clinical dashboard need a **limited** account:

| Concern | Target |
|---------|--------|
| Role / type | e.g. `marketplace_customer` (or capability flag) — **no** dashboard routes by default |
| Profile table | **`marketplace.customer_profiles`** (`user_id` → `auth.users`) |
| Allowed | Browse, cart, checkout, addresses, order history, marketplace consent preferences |
| Not allowed by default | Patient chart, prescriptions, professional workspaces, supplier admin |

Registration path: **`auth.mediloop.com`** or shop “Create account” → creates `auth.users` + `marketplace.customer_profiles` in one flow.

### Existing Mediloop users (SSO)

Patients, doctors, pharmacists, supplier staff, admins who already use **`app.mediloop.com`**:

- Enter marketplace/developers/careers via **SSO** (no second account).
- Backend **creates or links** `marketplace.customer_profiles` (and app-specific profiles) on first SSO if missing.
- Clinical and tenant authority remain on Neon backend RBAC — **not** duplicated in Supabase.

### Upgrade path (same `auth.users`)

A marketplace customer must be able to **add** profiles later without a new email/account:

```text
auth.users (one row)
 ├── marketplace.customer_profiles     (day 1 — shop buyer)
 ├── patient_profile / personal_health tenant   (later — patient onboarding)
 ├── professional_profile + user_tenants          (later — doctor/pharmacist invite)
 └── supplier tenant membership                   (later — supplier onboarding)
```

**Implementation rules:**

- Upgrade = **additive** migrations on the same `user_id` (new profile rows, invitations, verifications).
- Block duplicate email registration; offer “Sign in to link” instead.
- Marketplace consent and clinical consent remain **separate** records.

---

## 6. Database placement

### Phase 1 (recommended): single Neon project, dedicated schema

Keep one `DATABASE_URL` per environment. Add schema **`marketplace`** for commercial identity and transactions:

| Table (target) | Purpose |
|----------------|---------|
| `marketplace.customer_profiles` | Shop buyer profile, linked to `auth.users` |
| `marketplace.consent_preferences` | Marketing, recommendations, personalization (explicit consent) |
| `marketplace.carts` / `cart_items` | Server-side cart |
| `marketplace.orders` / `order_items` | Checkout ownership (before payout splitting) |

Existing listing tables stay in **`public`** unless a later PR moves them (`pharmacy_marketplace_listings`, `supplier_marketplace_listings`, `catalog_*`, etc.).

### Phase 2 (optional): second Neon project

Only if compliance or ops requires hard separation of clinical vs commercial databases. Identity still resolves through **`auth.users.id`** in core DB; marketplace DB stores `auth_user_id` FK only.

**PR-0 does not require Phase 2.**

### OAuth / SSO server tables (backend — schema TBD)

Likely in **`auth`** schema:

- `auth.oauth_clients` (`client_id`, allowed redirect URIs, app name)
- `auth.authorization_codes` (code hash, user_id, client_id, expires_at, PKCE challenge)
- `auth.app_sessions` (per-app session id, user_id, client_id, expires_at)

Exact names are implementation detail for PR-3+.

---

## 7. Supabase transition (developers & careers)

**Today:** `apps/developers-next` and `apps/careers` use **`@mediloop/public-supabase-auth`** for candidate/developer login.

**Target:** Same authorization-code SSO as marketplace, backed by Mediloop Auth. Supabase becomes **deprecated** for these portals after cutover.

Until cutover:

- Do not store supplier tenant authority or API keys in Supabase.
- Treat Supabase as **temporary** public-portal identity only.

See [public-app-subdomain-strategy.md](./public-app-subdomain-strategy.md) for current boundaries.

---

## 8. Reauthentication (step-up)

Sensitive actions require **step-up** after SSO (not implemented today):

- Payments and payout configuration
- Supplier billing / ads budget
- API key creation
- Marketplace administration
- Clinical/prescription actions (dashboard — may reuse same step-up claim)

Target: `POST /api/auth/step-up` → short-lived **`step_up_claim`** attached to session for high-risk routes.

PR-0 documents the requirement; implementation is **PR-7** in the roadmap below.

---

## 9. Security checklist

- [ ] PKCE on all public Next clients
- [ ] `redirect_uri` allowlist per `client_id`
- [ ] One-time authorization codes with short TTL
- [ ] httpOnly + Secure + SameSite cookies on app origins
- [ ] No clinical JWT in marketplace cookies
- [ ] Audit log: SSO issue, exchange, logout, failed callback
- [ ] Rate limit authorize and token endpoints
- [ ] CORS: only known app origins for browser token exchange (prefer server-side exchange in Next route handlers)

---

## 10. Implementation roadmap (PR sequence)

Documentation-only in PR-0. Subsequent PRs implement incrementally.

| PR | Title | Notes |
|----|--------|-------|
| **PR-0** | `public-apps-sso-identity.md` (this doc) | Frozen target |
| **PR-1** | `marketplace` schema + `customer_profiles` + `consent_preferences` | Same Neon DB |
| **PR-2** | `marketplace_customer` role + register/login APIs | Extends `registrationService` |
| **PR-3** | SSO foundation — `auth.mediloop.com` authorize + code exchange + `oauth_clients` | All apps register `client_id` |
| **PR-4** | `apps/marketplace` — `/auth/callback`, httpOnly session, login/register UI | Replace dashboard login redirect |
| **PR-5** | Server-side cart + guest merge | Checkout prerequisite |
| **PR-6** | Marketplace checkout + orders + Stripe buyer on `auth.users.id` | Before payout splitting |
| **PR-7** | Step-up authentication | Payouts, API keys, billing |
| **PR-8** | Profile upgrade paths (marketplace → patient / professional) | Same `user_id` |
| **PR-9** | `apps/developers-next` + `apps/careers` SSO cutover off Supabase | Reuse PR-3 clients |
| **PR-10** | `apps/website` Next.js migration + `mediloop.com/auth/callback` | Depends on website-next effort |
| **PR-11** | Optional second Neon project | Compliance-driven only |

**Explicitly deferred until after PR-6–7:** pharmacy payout splitting, doctor consultation payouts, marketplace commission payout splitting.

---

## 11. Environment and configuration (preview)

| Variable (illustrative) | Purpose |
|-------------------------|---------|
| `MEDILOOP_AUTH_URL` | `https://auth.mediloop.com` (or local equivalent) |
| Per-app `*_MEDILOOP_*_URL` | Already in `@mediloop/public-app-urls` |
| Per-app `OAUTH_CLIENT_ID` | `marketplace`, `developers`, `careers`, `website` |
| Backend `OAUTH_CLIENT_SECRETS` | Confidential clients if any server-side exchange |

Local dev example:

```text
auth.mediloop.com     → proxy to backend or dedicated auth UI port
shop.mediloop.com     → localhost:3004
developers…           → localhost:3003
careers…              → localhost:3005
app.mediloop.com      → localhost:3000
mediloop.com          → localhost:3001 (Vite today; Next when migrated)
```

---

## 12. Review checklist (for implementers)

When implementing each PR, verify:

1. **All public Next origins** have registered `client_id` and callback URL.
2. **Dashboard** remains Vite; only initiates SSO, does not host public callbacks.
3. **auth.mediloop.com** is the user-facing login for cross-app SSO.
4. **Authorization-code exchange** is used end-to-end for public apps.
5. **Per-app httpOnly cookies** — no shared JWT in `localStorage` on Next apps.
6. **`marketplace.customer_profiles`** exists for shop buyers.
7. **Upgrade path** documented in API (same `auth.users`, additive profiles).
8. **Website** — confirm Vite vs Next in repo before wiring `mediloop.com/auth/callback`.
9. **No Clerk** for core Mediloop users.
10. **Supabase** removal for developers/careers tracked in PR-9, not blocked by marketplace PR-4.

---

## Changelog

| Date | Change |
|------|--------|
| 2026-06-01 | PR-0 — initial architecture doc; explicit `apps/website` = Vite today, Next target |
