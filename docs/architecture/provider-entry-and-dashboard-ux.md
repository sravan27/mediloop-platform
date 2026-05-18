# Provider Entry & Portal UX — Architecture & Planning

| Field | Value |
|-------|--------|
| **Status** | Planning / UX architecture (no implementation in this PR) |
| **Audience** | Product, design, frontend, backend, compliance |
| **Related** | [supplier-provider-portal-architecture.md](../ecommerce/supplier-provider-portal-architecture.md), Track A P0–P5, [marketplace-architecture.md](../ecommerce/marketplace-architecture.md) |
| **Apps** | `apps/website` (public entry), `apps/dashboard` (operational workspaces) |

---

## 1. Executive summary

Mediloop serves **patients**, **clinical professionals**, **pharmacies**, and **B2B suppliers/providers** from two coordinated surfaces:

| Surface | Role |
|---------|------|
| **`apps/website`** | Public marketing, product discovery, public marketplace browsing, provider **onboarding information**, partnership CTAs |
| **`apps/dashboard`** | Authenticated **operational workspaces** for all professional and patient roles |

This document defines how **providers and suppliers enter** Mediloop from the website, how they **land in the correct dashboard workspace** after login, and how **visual and auth boundaries** stay strict between public website pages and dashboard portals.

**This PR is documentation and navigation planning only.** It does not implement routes, auth, new apps, or move existing pages.

---

## 2. Locked product decisions

| # | Decision |
|---|----------|
| 1 | **Website** remains the public / marketing / consumer ecommerce entry point. |
| 2 | **Dashboard** remains the single operational workspace host for patient, doctor, pharmacy, and supplier/provider roles. |
| 3 | **No separate auth system** for providers — one Mediloop account, one credential store (`auth.users` + existing JWT/session). |
| 4 | **Central SSO / session sharing** across website and dashboard is a **later integration**; design for it now, do not build a second login stack. |
| 5 | Provider/supplier users **log in once** and are routed to the correct workspace by **role + active tenant context**. |
| 6 | **Do not create** `apps/supplier-portal`, `packages/ui`, or a new provider-only app in this phase. |
| 7 | **Do not move** existing dashboard or website pages in this planning PR. |
| 8 | Supplier **self-signup** on the public form is **deferred**; B2B supplier onboarding stays **operator-provisioned** until a dedicated entry flow is built (see §8). |

---

## 3. Current state (as of Track A P5)

### 3.1 Website (`apps/website`)

| Area | Current state |
|------|----------------|
| **Router** | `HashRouter` in `App.tsx`; pages wrapped with `Header` + `Footer` |
| **Primary nav** | Products (mega-menu), Services, **Solutions** (subset of provider pages), About |
| **Provider-related routes** | `/for-providers`, `/for-pharmacists`, `/for-organizations`, `/become-partner`, `/for-patients` |
| **Ecommerce** | `/products`, `/products/:id`, prescription-order pages; B2B catalogue types exist but **no public B2B browse** |
| **Login / signup** | Redirect to `VITE_DASHBOARD_URL` (dashboard app) — website does **not** host professional signup for suppliers |
| **Placeholders** | `modules/ecommerce/b2b/README.md`, `seller-portal/README.md` — no routes |

**Gaps:**

- No top-level **“For Providers”** nav grouping (items are buried under “Solutions”).
- Homepage / legacy `HeaderWithLists` use broken hashes (`#/partner` vs `#/become-partner`).
- Mobile nav omits Solutions / partner links.
- **Products** mixes public OTC/parapharmacy with pharmacist-only prescription tab — needs clearer separation in planning (§6).

### 3.2 Dashboard (`apps/dashboard`)

| Workspace | Shell | Primary routes | Nav |
|-----------|--------|----------------|-----|
| **Patient** | `UnifiedLayoutTemplate` + `PatientSidebar` | `/dashboard?view=…` | Query-param views |
| **Doctor** | Same + `DoctorSidebar` | `/doctor/doctor-dashboard`, `?section=` | Doctor platform sections |
| **Pharmacy** | Same + `PharmacistSidebar` | `/dashboard?view=pharmacy`, `/pharmacy/*` ops | `PharmacistNavigation` (partial); inventory/supplier-order links in legacy `PlatformSection` only |
| **Supplier (Track A)** | **`SupplierLayout`** (separate from unified sidebar) | `/supplier/orders`, `/supplier/products` | Header tabs: Orders, Catalogue |
| **Superadmin** | `SuperAdminSidebar` | `/superadmin/*` | Admin nav |

**Role routing:** `getDashboardRouteByRole.ts` sends `supplier_admin` / `supplier_staff` → `/supplier/orders`.

**Context:** `useWorkspaceContext` + `X-Mediloop-Tenant-Id` / `X-Mediloop-Membership-Id` headers scope API calls to the active supplier or pharmacy tenant.

**Gaps:**

- Supplier portal uses a **minimal custom layout**, not `UnifiedLayoutTemplate` / left sidebar used by other professionals.
- Pharmacist sidebar does not consistently surface **B2B ops** URLs (`/pharmacy/inventory`, `/pharmacy/supplier-orders`, `/pharmacy/reorder-proposals`) that already exist.
- No website → dashboard deep link for “Supplier Portal” with return URL.

### 3.3 Backend supplier Track A (implemented P0–P5)

Operational B2B supplier APIs and pharmacy catalogue linkage **live in dashboard + backend** — not on the public website. See `docs/ecommerce/supplier-track-a-p*.md`.

---

## 4. Target information architecture

```mermaid
flowchart TB
  subgraph website [apps/website — public]
    MKT[Marketing / SEO pages]
    PUB_ECOM[Public ecommerce /products]
    PROV_ENTRY[For Providers hub]
    ONBOARD[Partner / pharmacy / clinic onboarding info]
  end

  subgraph auth [Shared Mediloop auth — future SSO]
    LOGIN[Central login]
  end

  subgraph dashboard [apps/dashboard — operational]
    PAT[Patient workspace]
    DOC[Doctor workspace]
    PHR[Pharmacy workspace]
    SUP[Supplier workspace]
  end

  PROV_ENTRY --> ONBOARD
  PROV_ENTRY -->|CTA: Supplier Portal| LOGIN
  PUB_ECOM -->|browse only| website
  LOGIN -->|role route| PAT
  LOGIN --> DOC
  LOGIN --> PHR
  LOGIN --> SUP
  website -.->|session cookie later| dashboard
```

---

## 5. Proposed website navigation

### 5.1 New top-level item: **For Providers**

Add a **peer** to **Products** and **Services** (not nested only under Solutions).

**Desktop:** mega-menu or flyout with grouped links.

| Group | Label | Route (hash) | Purpose |
|-------|--------|--------------|---------|
| **Partner** | Become a Partner | `#/become-partner` | Marketplace / API / affiliate onboarding (existing page) |
| **Partner** | Partner Program | `#/partner-program` *(new page, or anchor on become-partner)* | Commission, tiers, legal summary |
| **B2B supplier** | Supplier Portal | *CTA → dashboard* | Log in / request access — **no duplicate supplier app on website** |
| **Pharmacy** | Pharmacy Solutions | `#/for-pharmacists` | Pharmacy buyer value prop |
| **Clinical** | Clinic & Hospital Solutions | `#/for-organizations` | Multi-site / hospital |
| **Clinical** | For Healthcare Providers | `#/for-providers` | Individual HCP |

**Keep separate:**

| Top-level | Contents |
|-----------|----------|
| **Products** | Public ecommerce catalog (`/products`), OTC, parapharmacy, devices — **not** B2B wholesaler SKUs |
| **For Providers** | Professional / B2B **entry and education** only |
| **Services** | Patient-facing services (teleconsult, delivery, chronic care) — unchanged |

### 5.2 “Supplier Portal” website behavior (planning)

The website page/CTA should **not** embed dashboard UI. Recommended flow:

1. User clicks **Supplier Portal** on website.
2. If unauthenticated → redirect to **dashboard** `/login?returnTo=/supplier/orders` (or encoded website origin for post-login return).
3. If authenticated as supplier → dashboard `/supplier/orders`.
4. If authenticated as wrong role → show “request access” / contact / wrong-workspace message (no silent cross-role access).

Until SSO exists, “return to website” after login is optional; primary landing is dashboard.

### 5.3 Navigation cleanup (follow-up PRs)

| Issue | Fix |
|-------|-----|
| `#/partner` vs `#/become-partner` | Standardize all CTAs to `#/become-partner` |
| Mobile menu missing Solutions | Mirror **For Providers** links on mobile |
| Footer | Add compact “For Providers” column (Partner, Pharmacy, Supplier login) |

### 5.4 Website pages — style rule (mandatory)

All new or updated pages under `apps/website` **must**:

- Use `Header.tsx` and `Footer.tsx` (or recruitment/HR variants only on those routes).
- Follow **teal/cyan** brand gradients for primary CTAs (`from-teal-600 to-cyan-600`, etc.).
- Use public marketing card spacing, typography, and `modules/ecommerce` product components where relevant.
- Use website shadcn theme / Tailwind tokens — **not** dashboard `UnifiedLayoutTemplate`, sidebar, or dashboard-specific cards.

**Do not** import `apps/dashboard` layouts, `SupplierLayout`, or pharmacy tables into website routes.

Audience-specific accents (e.g. purple on Become a Partner) may remain for differentiation but primary brand CTAs stay teal/cyan.

---

## 6. Ecommerce access separation

Three **distinct** commercial surfaces must stay logically and technically separated:

| Surface | Who | Where | Visibility / checkout |
|---------|-----|--------|------------------------|
| **Public marketplace** | Consumers, guests | Website `/products` | `public_marketplace`; public checkout (future) |
| **Pharmacy professional** | Pharmacist buyers | Dashboard pharmacy + website pharmacist-gated tabs | B2B relationship + tenant context; **not** public listing |
| **B2B supplier catalogue** | Wholesalers manage SKUs | Dashboard `/supplier/products` | `b2b_supplier_catalogue` only; pharmacy discovers via `/api/pharmacy/suppliers/products` |

**Rules:**

- Public website **must not** list `b2b_supplier_catalogue` products (already enforced in `productGuards` / catalog fixtures).
- Pharmacy B2B order lines reference `b2b_supplier_products` (P5) — dashboard only.
- Marketplace seller onboarding (`Become a Partner`) is **Track B** — do not conflate with B2B wholesaler `supplier_tenants` in UX copy.

---

## 7. Proposed dashboard navigation & workspace model

### 7.1 Principle: one app, role-specific shells

| Role family | Shell (near term) | Long-term alignment |
|-------------|-------------------|---------------------|
| Patient, doctor, pharmacist | `UnifiedLayoutTemplate` + role sidebar | Keep |
| Supplier / provider (B2B) | `SupplierLayout` | **Gradually align** with unified shell (shared header, workspace switcher, left nav) without blocking Track A ops |

**Do not** create `apps/supplier-portal`. Extend `apps/dashboard`.

### 7.2 Supplier workspace (minimal, current + planned)

**Implemented (Track A P3–P4):**

| Nav item | Route | Capability |
|----------|-------|------------|
| Orders | `/supplier/orders` | `supplier.orders.read` / fulfil |
| Catalogue | `/supplier/products` | `supplier.catalog.read` / manage (admin) |

**Planned nav additions (future PRs, not this doc PR):**

| Nav item | Route | Notes |
|----------|-------|-------|
| Account / Settings | `/supplier/settings` | Profile, users (deferred P6+) |
| Help | External / Freshdesk | Link out |

### 7.3 Align supplier shell with dashboard system (phased)

| Phase | Scope |
|-------|--------|
| **Now** | Keep `SupplierLayout`; document as official supplier workspace |
| **Next** | Add `WorkspaceSwitcher` when user has multiple memberships |
| **Later** | Optional: wrap supplier routes in `UnifiedLayoutTemplate` with `SupplierSidebar` mirroring pharmacy pattern |

### 7.4 Pharmacy sidebar alignment (related)

Ensure **one** pharmacist nav source lists operational B2B routes:

- `/pharmacy/inventory`
- `/pharmacy/reorder-proposals`
- `/pharmacy/supplier-orders`

Today: routes exist in `AppRoutes.tsx` and `PlatformSection.tsx` but not consistently in `PharmacistNavigation.tsx`. Consolidate in a dedicated pharmacy-ops PR.

### 7.5 Dashboard style rule (mandatory)

All supplier/pharmacy/doctor operational UI under `apps/dashboard` **must**:

- Use dashboard layout components (`UnifiedLayoutTemplate` or approved role layout like `SupplierLayout`).
- Use dashboard UI primitives (`components/ui/*`, prescription/pharmacy cards, tables, badges).
- Use `ProtectedRoute` + `getDashboardRouteByRole` patterns.
- Use `buildAuthHeaders()` / workspace context for tenant-scoped APIs.

**Do not** import website `Header`/`Footer`, marketing hero sections, or website ecommerce product grid into dashboard pages.

---

## 8. Provider onboarding & signup (deferred implementation)

| User type | Public signup today | Planned entry |
|-----------|---------------------|---------------|
| Patient / doctor / pharmacist | Dashboard `/signup` | Unchanged |
| B2B supplier | **Not on signup form** | Operator `provision-supplier-tenant` OR future “Request supplier access” workflow |
| Marketplace seller | `/become-partner` (info) + manual | Track B |

**Planning stance:** Website **For Providers → Supplier Portal** explains the product and sends users to **login**; net-new supplier orgs are provisioned by Mediloop until a gated application flow exists.

---

## 9. SSO & session sharing architecture (target)

**Do not implement in this planning PR.** Document target behavior for a later auth initiative.

### 9.1 Goals

- Single Mediloop identity across `apps/website` and `apps/dashboard`.
- Website can detect logged-in state without a second login.
- Login redirect preserves `returnTo` (website hash route or dashboard path).
- Logout clears session everywhere.

### 9.2 Recommended approach (high level)

| Layer | Approach |
|-------|----------|
| **Token** | HTTP-only secure cookie and/or shared parent-domain JWT (e.g. `.mediloop.com`) |
| **Issuer** | Existing dashboard auth service (`/api/auth/*`) remains canonical |
| **Website** | Replace isolated `AuthContext` mock paths with session probe to `/api/auth/me` (or BFF) |
| **Dashboard** | Already canonical login; accept `returnTo` query param |

### 9.3 Redirect contract (illustrative)

```
Website: https://www.mediloop.lu/#/for-providers/supplier
  → Login: https://app.mediloop.lu/login?returnTo=https%3A%2F%2Fapp.mediloop.lu%2Fsupplier%2Forders
  → After login: role router → /supplier/orders
```

For website return: `returnTo` may point to dashboard only initially; **phase 2** allows return to website hash routes for authenticated ecommerce.

### 9.4 Step-up authentication (future)

Require **recent auth** or **2FA** before sensitive actions:

| Domain | Examples |
|--------|----------|
| Patient / clinical | Prescription payment, delivery address, default pharmacy, adherence exports |
| Provider / supplier | Catalogue price changes, bulk SKU publish, financial/settlement views, API key rotation |

Implement via `amr` / `auth_time` claims or short-lived elevation token — **out of scope** until SSO baseline ships.

### 9.5 Explicit non-goals for SSO phase 1

- Separate provider IdP
- Supplier-only login URL with different branding
- Website-hosted password reset duplicate — link to dashboard account settings

---

## 10. Style boundary reference

| Concern | Website (`apps/website`) | Dashboard (`apps/dashboard`) |
|---------|--------------------------|------------------------------|
| **Layout** | `Header` + `Footer`, marketing sections | `UnifiedLayoutTemplate` / `SupplierLayout` |
| **Primary colors** | Teal/cyan gradients, white nav | Dashboard theme tokens, sidebar |
| **Product grid** | `modules/ecommerce/product-catalog` | N/A (use tables/cards) |
| **Auth UI** | CTAs → dashboard login | `/login`, `/signup` |
| **Data density** | Marketing spacing | Operational tables, filters |
| **Cross-import** | ❌ No dashboard layouts | ❌ No website marketing layouts |

---

## 11. Proposed PR breakdown (implementation after this doc)

| PR | Title | App | Scope |
|----|--------|-----|--------|
| **P-UX-1** | Website: “For Providers” nav + link fixes | `website` | Header mega-menu, mobile nav, fix `#/partner` hashes; optional hub page |
| **P-UX-2** | Website: Supplier Portal CTA → dashboard login | `website` | CTA URLs with `returnTo`, copy, no embedded dashboard |
| **P-UX-3** | Dashboard: pharmacy sidebar B2B ops links | `dashboard` | Unify `PharmacistNavigation` with inventory/supplier-order routes |
| **P-UX-4** | Dashboard: supplier shell polish | `dashboard` | Branding, workspace switcher hook, empty states — still `SupplierLayout` |
| **P-UX-5** | Auth: `returnTo` + role landing | `dashboard` | Harden login redirect for supplier/pharmacy |
| **P-UX-6** | SSO phase 1 — shared session probe | `website` + `dashboard` | Cookie/session read on website, logout sync |
| **P-UX-7** | Supplier access request workflow | `website` + `backend` | Form → operator queue (replaces manual provision-only) |
| **P-UX-8** | Unified supplier sidebar (optional) | `dashboard` | Align supplier with `UnifiedLayoutTemplate` |

Track A backend (P0–P5) remains **done**; above PRs are **entry/UX** only.

---

## 12. Out of scope for this document PR

- Code changes to routes, components, or auth
- New npm packages or `packages/ui`
- New `apps/supplier-portal` application
- Moving or renaming existing pages
- Marketplace Track B checkout / seller portal implementation
- FHIR, clinical, or pharmacy prescription flow changes
- Database migrations

---

## 13. Acceptance criteria for this planning PR

- [x] `docs/architecture/provider-entry-and-dashboard-ux.md` exists
- [x] Website nav proposal documents **For Providers** grouping
- [x] Dashboard supplier/pharmacy workspace model documented
- [x] SSO/session notes captured without implementing auth
- [x] Website vs dashboard style rules explicit
- [x] PR breakdown listed for follow-up implementation
- [x] No application code changes

---

## 14. References

| Document | Path |
|----------|------|
| Supplier portal RFC (tracks A/B) | `docs/ecommerce/supplier-provider-portal-architecture.md` |
| Track A P0–P5 | `docs/ecommerce/supplier-track-a-p0-foundation.md` … `p5` (in PR #74 body) |
| Marketplace domains | `docs/ecommerce/marketplace-architecture.md` |
| Website ecommerce module | `apps/website/src/modules/ecommerce/README.md` |
| Dashboard routes | `apps/dashboard/src/AppRoutes.tsx` |
| Role routing | `apps/dashboard/src/utils/auth/getDashboardRouteByRole.ts` |
| Supplier layout | `apps/dashboard/src/layouts/SupplierLayout.tsx` |
| Provision script (dev) | `backend/scripts/provision-supplier-tenant.ts` |
