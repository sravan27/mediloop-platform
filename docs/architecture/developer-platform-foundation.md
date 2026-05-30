# Developer Platform Foundation (Website)

## Purpose

This document defines the first public-facing Mediloop Developer Platform foundation hosted
inside `apps/website`, with a GitHub Docs-style information architecture.

The objective is supplier and partner developer enablement:

- discover Mediloop APIs
- understand onboarding and authentication
- integrate supplier product import and future procurement APIs

## Why docs live in website

- Public, SEO-friendly acquisition surface for supplier technical teams
- Reachable from partner onboarding (`/become-partner`) and footer (`/developers`)
- Fast iteration with product and platform teams in one repository
- Keeps operational dashboard concerns separated from public developer docs

## Route architecture

Current public routes:

- `/developers`
- `/developers/getting-started`
- `/developers/authentication`
- `/developers/supplier-api`
- `/developers/supplier-api/catalog-import`
- `/developers/supplier-api/marketplace-publishing`
- `/developers/supplier-api/api-keys`
- `/developers/supplier-api/errors`
- `/developers/changelog`
- placeholders: `/developers/sandbox`, `/developers/webhooks`

## Future domain migration

The docs IA is path-stable and future-ready for migration to:

- `developers.mediloop.com` via `apps/developers-next` (Next.js POC) — see [nextjs-public-app-migration-plan.md](./nextjs-public-app-migration-plan.md)

without breaking document hierarchy or section boundaries.

## Public vs operational API boundary

- **Public developer docs**: supplier and partner integration APIs
- **Operational dashboard APIs**: internal role-based workflows in dashboard app
- **Clinical APIs**: remain segregated from supplier/public API surface

This boundary avoids blending supplier commerce integrations with sensitive clinical domains.

## Supplier APIs vs clinical APIs

- Supplier APIs: B2B catalog/procurement integrations for supplier/pharmacy trade
- Clinical APIs: prescriptions, patient workflows, clinical interoperability

No supplier developer doc should imply direct access to clinical PHI or operational medical flows.

## Supplier marketplace APIs

Supplier integrations now span two deliberately separated surfaces:

| Surface | Purpose | Data store |
| --- | --- | --- |
| B2B catalog APIs | Pharmacy procurement visibility | `b2b_supplier_products` |
| Marketplace publishing APIs | Patient-facing `/products` listings | `supplier_marketplace_listings` |

**Compliance-first publication model**

- Catalog import never publishes to the public marketplace.
- Publication is opt-in per catalog item.
- `supplier_marketplace_publishing` entitlement is required for create/publish flows.
- Compliance guard blocks Rx, secured, controlled, restricted, and incomplete merchandising rows regardless of entitlement.

**Public integration**

Published supplier listings merge with pharmacy marketplace listings in `GET /api/public/marketplace/listings`. B2B procurement metadata (MOQ, pack size, B2B unit pricing) is excluded from public responses.

Developer reference: `/developers/supplier-api/marketplace-publishing` in `apps/website`.

Architecture detail: `docs/architecture/supplier-marketplace-publishing.md`.

## Future marketplace ecosystem direction

Incremental phases after UAT stabilization:

- payment settlement and commission payout
- Stripe marketplace checkout and supplier checkout ownership
- external marketplace syndication
- automatic publication during import (explicitly rejected in current phase)
- CPC/boost activation and advanced marketplace analytics
- webhook integrations and ERP synchronization
- regulatory-gated publication of Rx/secured/controlled products

## Future platform phases (deferred)

Tracked in developer docs so roadmap items are not lost:

- Swagger/OpenAPI generation
- SDKs
- webhook infrastructure
- interactive API explorer
- Stripe checkout and settlement systems
- supplier payout systems
- public marketplace order ownership
- analytics dashboards

## OpenAPI strategy (future)

This phase intentionally uses docs-first architecture (not Swagger-first UX).

Future enhancements may include:

- OpenAPI spec generation as source of truth for request/response schemas
- automated snippet extraction
- endpoint compatibility metadata and version tags

## Sandbox/UAT strategy (future)

Future developer environments:

- sandbox credentials and test tenants
- UAT staging reference payloads
- release channel guidance (sandbox -> UAT -> production)

## Out of scope in this foundation

See **Future platform phases** above for the full deferred list. This foundation release additionally excludes:

- OAuth apps
- API analytics and billing portal

