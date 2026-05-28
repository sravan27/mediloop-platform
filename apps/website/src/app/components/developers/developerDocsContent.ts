export type DocLink = {
  title: string;
  path: string;
  /** Sidebar section order: platform → supplier API → resources */
  sidebarSection?: "platform" | "supplier-api" | "resources";
};

export type DocCallout = {
  variant: "warning" | "info";
  title: string;
  body: string;
};

export type DocPage = {
  title: string;
  description: string;
  seoKeywords?: string;
  sections: Array<{
    heading: string;
    body: string;
  }>;
  callouts?: DocCallout[];
  snippets?: Array<{
    title: string;
    code: string;
  }>;
};

export const DOC_LINKS: DocLink[] = [
  { title: "Overview", path: "/developers", sidebarSection: "platform" },
  { title: "Getting started", path: "/developers/getting-started", sidebarSection: "platform" },
  { title: "Supplier API overview", path: "/developers/supplier-api", sidebarSection: "supplier-api" },
  { title: "Authentication", path: "/developers/authentication", sidebarSection: "supplier-api" },
  { title: "API keys", path: "/developers/supplier-api/api-keys", sidebarSection: "supplier-api" },
  { title: "Catalog import", path: "/developers/supplier-api/catalog-import", sidebarSection: "supplier-api" },
  {
    title: "Marketplace publishing",
    path: "/developers/supplier-api/marketplace-publishing",
    sidebarSection: "supplier-api",
  },
  { title: "Errors", path: "/developers/supplier-api/errors", sidebarSection: "supplier-api" },
  { title: "Changelog", path: "/developers/changelog", sidebarSection: "resources" },
  { title: "Sandbox (coming soon)", path: "/developers/sandbox", sidebarSection: "resources" },
  { title: "Webhooks (coming soon)", path: "/developers/webhooks", sidebarSection: "resources" },
];

// Future-ready: docs can be moved to developer.mediloop.com with same IA/paths.
export const DOC_PAGES: Record<string, DocPage> = {
  "/developers": {
    title: "Mediloop Developer Platform",
    description:
      "Build supplier marketplace, catalog, and procurement integrations with Mediloop APIs.",
    seoKeywords:
      "Mediloop developer platform, supplier API, pharmacy marketplace API, healthcare supplier integration",
    sections: [
      {
        heading: "Introduction",
        body:
          "The Mediloop Developer Platform helps supplier engineering teams integrate B2B catalog ingestion, marketplace publication, and procurement workflows. Supplier B2B catalog APIs and public marketplace publication are separate surfaces with separate compliance rules.",
      },
      {
        heading: "Available now",
        body:
          "Supplier APIs: API key authentication, B2B catalog import, and marketplace publishing (entitlement + compliance guard + public /products integration).",
      },
      {
        heading: "Coming soon",
        body:
          "Procurement ordering APIs, delivery APIs, webhooks, ERP synchronization, and advanced marketplace analytics.",
      },
    ],
  },
  "/developers/getting-started": {
    title: "Getting started",
    description: "Partner onboarding and first supplier API integration steps.",
    sections: [
      {
        heading: "1) Become an approved supplier partner",
        body:
          "Submit partner onboarding, complete operational/compliance checks, and obtain an active supplier tenant.",
      },
      {
        heading: "2) Create API keys",
        body:
          "A supplier_admin creates API keys in Supplier Portal → API keys. Assign only the scopes your integration needs.",
      },
      {
        heading: "3) Import B2B catalog",
        body:
          "Use POST /api/supplier/catalog/import to upsert products by supplier SKU. Import never publishes to the public marketplace.",
      },
      {
        heading: "4) Publish to marketplace (optional)",
        body:
          "With marketplace entitlement enabled, create listings from catalog items, pass compliance validation, and publish eligible products to the public Mediloop marketplace (/products).",
      },
    ],
  },
  "/developers/authentication": {
    title: "Authentication",
    description: "API key model, scopes, and secure usage for supplier integrations.",
    seoKeywords: "supplier API authentication, Mediloop API keys, healthcare API security",
    sections: [
      {
        heading: "API keys",
        body:
          "Supplier admins create keys in the supplier dashboard. Raw keys are shown once only, stored hashed server-side, and can be revoked or rotated at any time.",
      },
      {
        heading: "Catalog scopes",
        body:
          "supplier.catalog.read — read catalogue metadata\nsupplier.catalog.write — manage catalogue rows\nsupplier.catalog.import — batch import/upsert",
      },
      {
        heading: "Marketplace scopes",
        body:
          "supplier.marketplace.read — entitlement status, listings, publish-guard\nsupplier.marketplace.write — create/update listing drafts\nsupplier.marketplace.publish — publish and unpublish listings",
      },
      {
        heading: "Security best practices",
        body:
          "Never expose keys in client-side code or mobile apps. Store keys in server-side secret managers. Rotate on schedule and revoke immediately on suspected compromise.",
      },
    ],
    snippets: [
      {
        title: "Authorization header",
        code:
          "Authorization: Bearer mlsup_your_key_here\nX-Supplier-Api-Key: mlsup_your_key_here",
      },
    ],
  },
  "/developers/supplier-api": {
    title: "Supplier API overview",
    description:
      "Supplier B2B catalog and public marketplace publication APIs for pharmacy procurement and patient-facing listings.",
    seoKeywords:
      "supplier marketplace API, Mediloop supplier APIs, pharmacy marketplace APIs, healthcare supplier integration",
    sections: [
      {
        heading: "Two distinct surfaces",
        body:
          "B2B supplier catalog APIs manage pharmacy procurement visibility.\nPublic marketplace APIs manage patient-facing publication on mediloop.com/products.\n\nImporting a catalog item does not publish it publicly.",
      },
      {
        heading: "Catalog endpoints",
        body:
          "POST /api/supplier/catalog/import\nGET/POST /api/supplier/api-keys",
      },
      {
        heading: "Marketplace endpoints",
        body:
          "GET /api/supplier/marketplace/entitlement\nGET /api/supplier/marketplace/listings\nPOST /api/supplier/marketplace/listings/from-catalog\nPATCH /api/supplier/marketplace/listings/:listingId\nPOST /api/supplier/marketplace/listings/:listingId/publish\nPOST /api/supplier/marketplace/listings/:listingId/unpublish\nGET /api/supplier/marketplace/catalog/:catalogItemId/publish-guard",
      },
    ],
  },
  "/developers/supplier-api/catalog-import": {
    title: "Catalog import API",
    description: "Idempotent B2B supplier catalog upsert — pharmacy visibility only.",
    seoKeywords: "supplier catalog import API, B2B product API, Mediloop catalog sync",
    sections: [
      {
        heading: "Endpoint",
        body: "POST /api/supplier/catalog/import\n\nIdempotent upsert by (supplier_tenant_id, supplierSku).",
      },
      {
        heading: "Behavior",
        body:
          "Returns batch stats: inserted, updated, skipped, rejected, errors. Unchanged rows are skipped via content fingerprinting.",
      },
      {
        heading: "Validation",
        body:
          "Required: supplierSku, title, category, productType, unitPriceCents > 0. Currency constrained to EUR in the current phase.",
      },
      {
        heading: "Visibility",
        body:
          "Active imported products are visible to pharmacies in Find suppliers and supplier catalog browsing. No automatic public marketplace publication occurs.",
      },
    ],
    snippets: [
      {
        title: "Sample payload",
        code:
          "{\n  \"items\": [\n    {\n      \"supplierSku\": \"WH-001\",\n      \"title\": \"Vitamin D3\",\n      \"category\": \"Supplements\",\n      \"productType\": \"otc\",\n      \"unitPriceCents\": 1299,\n      \"currency\": \"EUR\",\n      \"status\": \"active\"\n    }\n  ]\n}",
      },
      {
        title: "Success response",
        code:
          "{\n  \"inserted\": 1,\n  \"updated\": 0,\n  \"skipped\": 0,\n  \"rejected\": 0,\n  \"errors\": []\n}",
      },
      {
        title: "cURL example",
        code:
          "curl -X POST \"https://api.mediloop.com/api/supplier/catalog/import\" \\\n  -H \"Authorization: Bearer mlsup_your_key_here\" \\\n  -H \"Content-Type: application/json\" \\\n  -d @payload.json",
      },
    ],
  },
  "/developers/supplier-api/marketplace-publishing": {
    title: "Supplier marketplace publishing API",
    description:
      "Publish eligible public-safe supplier catalog items to the Mediloop marketplace with entitlement and compliance gates.",
    seoKeywords:
      "supplier marketplace API, healthcare supplier integration, pharmacy marketplace APIs, Mediloop supplier APIs, marketplace publishing",
    sections: [
      {
        heading: "B2B catalog ≠ public marketplace",
        body:
          "Your B2B supplier catalog (b2b_supplier_products) is visible to pharmacies for procurement.\nPublic marketplace listings (supplier_marketplace_listings) are a separate opt-in overlay for patient-facing /products.\n\nCatalog import never creates public listings.",
      },
      {
        heading: "Publication flow",
        body:
          "supplier catalog item\n  → compliance validation (publish-guard)\n  → marketplace listing draft (from-catalog)\n  → publish\n  → public marketplace API\n  → website /products",
      },
      {
        heading: "Requirements",
        body:
          "• Publication is opt-in — never automatic during import\n• supplier_marketplace_publishing entitlement required for create/publish\n• Compliance guard runs on every create/publish (entitlement does not bypass healthcare rules)\n• Supplier tenant must be approved and active",
      },
      {
        heading: "Entitlement: supplier_marketplace_publishing",
        body:
          "Feature key: supplier_marketplace_publishing (boolean).\n\nEnabled when:\n• Supplier tenant is active, AND\n• Subscription plan includes the feature, OR\n• Manual grant exists in supplier_marketplace_entitlement_grants (temporary ops fallback)\n\nFuture supplier subscription plans will manage entitlement automatically without manual grants.",
      },
      {
        heading: "Disabled reasons",
        body:
          "supplier_not_active — tenant not approved/active\nsubscription_missing — no active supplier subscription\nplan_missing_feature — plan lacks marketplace publishing\nsubscription_inactive — subscription not active/trial\nlimit_reached — published listing cap reached",
      },
      {
        heading: "Compliance — blocked products",
        body:
          "• Prescription medications (blocked_rx)\n• Secured prescription products (blocked_secured)\n• Controlled substances (blocked_controlled)\n• Restricted / B2B-only products (blocked_restricted)\n• Inactive or discontinued catalogue rows\n• Out-of-stock rows (when stock required)\n• Missing public title, category, or positive public price (blocked_missing_data)\n• product_type = medication",
      },
      {
        heading: "Compliance — allowed examples",
        body:
          "• OTC products\n• Parapharmacy\n• Cosmetics and wellness\n• Wearables\n• Eligible public-safe medical devices",
      },
      {
        heading: "GET /api/supplier/marketplace/entitlement",
        body:
          "Purpose: Check whether marketplace publishing is enabled for the supplier tenant.\nAuth: Supplier session or API key with supplier.marketplace.read\nReturns: enabled, reason, listingLimit, currentPublishedListings, planName",
      },
      {
        heading: "GET /api/supplier/marketplace/listings",
        body:
          "Purpose: List marketplace listing drafts and published rows for your tenant.\nAuth: supplier.marketplace.read\nQuery: limit, offset, status (optional)",
      },
      {
        heading: "POST /api/supplier/marketplace/listings/from-catalog",
        body:
          "Purpose: Create or update a listing draft from a B2B catalog item.\nAuth: supplier.marketplace.write + active entitlement\nBody: { \"catalogItemId\": \"<uuid>\" }\nCompliance: blocked_rx/controlled/restricted return 400 before draft is created",
      },
      {
        heading: "PATCH /api/supplier/marketplace/listings/:listingId",
        body:
          "Purpose: Update public merchandising fields (title, description, publicPriceCents, category, images).\nAuth: supplier.marketplace.write",
      },
      {
        heading: "POST /api/supplier/marketplace/listings/:listingId/publish",
        body:
          "Purpose: Publish listing to public marketplace.\nAuth: supplier.marketplace.publish + entitlement + compliance eligible\nSets status=published, visibility=public",
      },
      {
        heading: "POST /api/supplier/marketplace/listings/:listingId/unpublish",
        body:
          "Purpose: Remove listing from public marketplace.\nAuth: supplier.marketplace.publish",
      },
      {
        heading: "GET /api/supplier/marketplace/catalog/:catalogItemId/publish-guard",
        body:
          "Purpose: Pre-flight compliance check without side effects.\nAuth: supplier.marketplace.read\nReturns: { allowed, complianceStatus, reasons[] }",
      },
      {
        heading: "API key scopes",
        body:
          "supplier.marketplace.read — entitlement, listings, publish-guard\nsupplier.marketplace.write — create/update drafts\nsupplier.marketplace.publish — publish and unpublish\n\nScopes are tenant-scoped. supplier_admin manages keys. Raw keys shown once only.",
      },
      {
        heading: "Public marketplace integration",
        body:
          "GET /api/public/marketplace/listings merges pharmacy and supplier published listings.\n\nOnly listings with status=published, visibility=public, compliance_status=eligible appear on /products.\nB2B procurement metadata (MOQ, pack size, B2B unit pricing) is never exposed publicly.",
      },
      {
        heading: "Future marketplace phases",
        body:
          "Coming soon:\n• payment settlement\n• commission payout\n• Stripe marketplace payments\n• supplier public checkout ownership\n• external marketplace syndication\n• automatic publication during import\n• CPC/boost activation\n• advanced marketplace analytics\n• webhook integrations\n• ERP synchronization\n• public publication of Rx/secured/controlled products (subject to regulatory integrations and compliance)\n\nThese items are intentionally deferred and will be implemented incrementally after UAT stabilization.",
      },
      {
        heading: "Future platform phases",
        body:
          "Deferred from this documentation release (not rejected):\n• Swagger/OpenAPI generation\n• SDKs\n• webhook infrastructure\n• interactive API explorer\n• Stripe checkout and settlement systems\n• supplier payout systems\n• public marketplace order ownership\n• analytics dashboards",
      },
    ],
    callouts: [
      {
        variant: "warning",
        title: "Healthcare compliance",
        body:
          "Marketplace eligibility and subscription entitlement never override healthcare regulations. Rx, secured, and controlled products remain blocked from public publication in this phase.",
      },
      {
        variant: "info",
        title: "Import does not publish",
        body:
          "POST /api/supplier/catalog/import only updates B2B pharmacy-visible catalogue rows. Use marketplace endpoints to publish eligible items publicly.",
      },
    ],
    snippets: [
      {
        title: "Check entitlement",
        code:
          "curl \"https://api.mediloop.com/api/supplier/marketplace/entitlement\" \\\n  -H \"Authorization: Bearer mlsup_your_key_here\"",
      },
      {
        title: "Entitlement disabled response",
        code:
          "{\n  \"enabled\": false,\n  \"reason\": \"plan_missing_feature\",\n  \"listingLimit\": null,\n  \"currentPublishedListings\": 0,\n  \"planName\": \"Supplier Base\",\n  \"planKey\": \"supplier_base\"\n}",
      },
      {
        title: "Publish-guard (eligible)",
        code:
          "{\n  \"allowed\": true,\n  \"complianceStatus\": \"eligible\",\n  \"reasons\": []\n}",
      },
      {
        title: "Publish-guard blocked_rx",
        code:
          "{\n  \"allowed\": false,\n  \"complianceStatus\": \"blocked_rx\",\n  \"reasons\": [\n    \"Prescription-class products cannot be published on the public marketplace.\"\n  ]\n}",
      },
      {
        title: "Publish-guard blocked_controlled",
        code:
          "{\n  \"allowed\": false,\n  \"complianceStatus\": \"blocked_controlled\",\n  \"reasons\": [\n    \"Controlled substances cannot be published on the public marketplace.\"\n  ]\n}",
      },
      {
        title: "Publish-guard blocked_missing_data",
        code:
          "{\n  \"allowed\": false,\n  \"complianceStatus\": \"blocked_missing_data\",\n  \"reasons\": [\n    \"Public title is required for marketplace publication.\",\n    \"Public category is required for marketplace publication.\",\n    \"Public price must be greater than zero.\"\n  ]\n}",
      },
      {
        title: "Create listing from catalog",
        code:
          "curl -X POST \"https://api.mediloop.com/api/supplier/marketplace/listings/from-catalog\" \\\n  -H \"Authorization: Bearer mlsup_your_key_here\" \\\n  -H \"Content-Type: application/json\" \\\n  -d '{\"catalogItemId\":\"11111111-1111-4111-8111-111111111111\"}'",
      },
      {
        title: "Publish listing",
        code:
          "curl -X POST \"https://api.mediloop.com/api/supplier/marketplace/listings/LISTING_ID/publish\" \\\n  -H \"Authorization: Bearer mlsup_your_key_here\"",
      },
      {
        title: "Publish success response",
        code:
          "{\n  \"listing\": {\n    \"id\": \"33333333-3333-4333-8333-333333333333\",\n    \"title\": \"Vitamin D3 5000 IU\",\n    \"status\": \"published\",\n    \"visibility\": \"public\",\n    \"complianceStatus\": \"eligible\",\n    \"publicPriceCents\": 1299,\n    \"currency\": \"EUR\"\n  }\n}",
      },
      {
        title: "Compliance blocked on publish",
        code:
          "{\n  \"error\": \"Prescription-class products cannot be published on the public marketplace.\",\n  \"code\": \"marketplace_publish_compliance_blocked\",\n  \"details\": {\n    \"complianceStatus\": \"blocked_rx\"\n  }\n}",
      },
      {
        title: "Entitlement required error",
        code:
          "{\n  \"error\": \"Marketplace publishing is not included in your supplier plan.\",\n  \"code\": \"marketplace_publishing_not_entitled\",\n  \"details\": {\n    \"reason\": \"plan_missing_feature\"\n  }\n}",
      },
    ],
  },
  "/developers/supplier-api/api-keys": {
    title: "Supplier API keys",
    description: "Create, rotate, and revoke supplier API keys with scoped access.",
    sections: [
      {
        heading: "Management",
        body:
          "supplier_admin creates and revokes keys in Supplier Portal → API keys. supplier_staff can view metadata only.",
      },
      {
        heading: "Catalog scopes (default integrations)",
        body:
          "supplier.catalog.read, supplier.catalog.write, supplier.catalog.import",
      },
      {
        heading: "Marketplace scopes",
        body:
          "supplier.marketplace.read — read entitlement, listings, publish-guard\nsupplier.marketplace.write — create/update listing drafts\nsupplier.marketplace.publish — publish and unpublish\n\nNot enabled on existing keys by default. Create a new key with explicit marketplace scopes when needed.",
      },
      {
        heading: "Security",
        body:
          "Raw key shown once at creation. Hashed-only storage. Tenant-scoped — keys cannot access other suppliers' data.",
      },
    ],
  },
  "/developers/supplier-api/errors": {
    title: "Error reference",
    description: "Supplier API error codes for catalog and marketplace endpoints.",
    sections: [
      {
        heading: "Authentication & entitlement",
        body:
          "invalid_api_key — key invalid or revoked\nmissing_api_key_scope — insufficient scope\nmarketplace_publishing_not_entitled — entitlement disabled\nsupplier_tenant_not_active — supplier not active",
      },
      {
        heading: "Marketplace compliance",
        body:
          "marketplace_listing_compliance_blocked — create blocked (Rx/controlled/restricted)\nmarketplace_publish_compliance_blocked — publish blocked after re-validation",
      },
      {
        heading: "Validation",
        body:
          "validation_failed, malformed_payload, missing_catalog_item_id, listing_not_found",
      },
    ],
    snippets: [
      {
        title: "invalid_api_key",
        code:
          "{\n  \"error\": \"Supplier API key is invalid or revoked.\",\n  \"code\": \"invalid_api_key\"\n}",
      },
      {
        title: "marketplace_publishing_not_entitled",
        code:
          "{\n  \"error\": \"Marketplace publishing is not included in your supplier plan.\",\n  \"code\": \"marketplace_publishing_not_entitled\"\n}",
      },
      {
        title: "marketplace_publish_compliance_blocked",
        code:
          "{\n  \"error\": \"Prescription-class products cannot be published on the public marketplace.\",\n  \"code\": \"marketplace_publish_compliance_blocked\",\n  \"details\": { \"complianceStatus\": \"blocked_rx\" }\n}",
      },
    ],
  },
  "/developers/changelog": {
    title: "Developer changelog",
    description: "Mediloop Developer Platform API changelog.",
    sections: [
      {
        heading: "2026-05 — Supplier marketplace publishing",
        body:
          "• Supplier marketplace publishing foundation (entitlement, listings, publish/unpublish)\n• Supplier marketplace compliance guard (Rx/secured/controlled/restricted blocks)\n• Public marketplace integration — supplier listings on /products\n• Developer docs: marketplace publishing API reference",
      },
      {
        heading: "2026-05 — Supplier catalog & keys",
        body:
          "• Supplier product import API foundation\n• Supplier self-service API key management\n• Developer Platform foundation (website)",
      },
      {
        heading: "Earlier",
        body:
          "• Supplier procurement foundation aliases/lifecycle hardening",
      },
    ],
  },
  "/developers/sandbox": {
    title: "Sandbox (coming soon)",
    description: "Sandbox/UAT environment documentation placeholder.",
    sections: [
      {
        heading: "Coming soon",
        body: "Sandbox credentials and UAT reference tenants will be documented here.",
      },
    ],
  },
  "/developers/webhooks": {
    title: "Webhooks (coming soon)",
    description: "Webhook documentation placeholder.",
    sections: [
      {
        heading: "Coming soon",
        body: "Webhook eventing for supplier catalogue and marketplace workflows.",
      },
    ],
  },
};
