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
- `/developers/supplier-api/api-keys`
- `/developers/supplier-api/errors`
- `/developers/changelog`
- placeholders: `/developers/sandbox`, `/developers/webhooks`

## Future domain migration

The docs IA is path-stable and future-ready for migration to:

- `developer.mediloop.com`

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

- OAuth apps
- SDK generation
- webhook infrastructure
- interactive API explorer
- API analytics and billing portal

