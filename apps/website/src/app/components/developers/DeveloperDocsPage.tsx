import { useEffect, useMemo, useState } from "react";
import { Link, useLocation } from "react-router-dom";
import { Button } from "../ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "../ui/card";
import { cn } from "../ui/utils";
import { Menu } from "lucide-react";

type DocLink = {
  title: string;
  path: string;
};

type DocPage = {
  title: string;
  description: string;
  sections: Array<{
    heading: string;
    body: string;
  }>;
  snippets?: Array<{
    title: string;
    code: string;
  }>;
};

export const DOC_LINKS: DocLink[] = [
  { title: "Overview", path: "/developers" },
  { title: "Getting started", path: "/developers/getting-started" },
  { title: "Authentication", path: "/developers/authentication" },
  { title: "Supplier APIs", path: "/developers/supplier-api" },
  { title: "Catalog import", path: "/developers/supplier-api/catalog-import" },
  { title: "Marketplace publishing (soon)", path: "/developers/supplier-api/marketplace-publishing" },
  { title: "API keys", path: "/developers/supplier-api/api-keys" },
  { title: "Errors", path: "/developers/supplier-api/errors" },
  { title: "Changelog", path: "/developers/changelog" },
  { title: "Sandbox (coming soon)", path: "/developers/sandbox" },
  { title: "Webhooks (coming soon)", path: "/developers/webhooks" },
];

// Future-ready: docs can be moved to developer.mediloop.com with same IA/paths.
export const DOC_PAGES: Record<string, DocPage> = {
  "/developers": {
    title: "Mediloop Developer Platform",
    description:
      "Build supplier and procurement integrations with Mediloop APIs.",
    sections: [
      {
        heading: "Introduction",
        body:
          "The Mediloop Developer Platform helps supplier engineering teams integrate catalog ingestion and procurement workflows. Start with Supplier APIs today, then expand to procurement ordering, marketplace publication, delivery, and interoperability as APIs are released.",
      },
      {
        heading: "Available now",
        body:
          "Supplier APIs: API key authentication and B2B catalog import foundation.",
      },
      {
        heading: "Coming soon",
        body:
          "Procurement APIs, Marketplace APIs, Delivery APIs, warehouse and ERP integrations, inventory sync, webhooks, and AI procurement capabilities.",
      },
    ],
  },
  "/developers/getting-started": {
    title: "Getting started",
    description: "Partner onboarding and first API integration steps.",
    sections: [
      {
        heading: "1) Become an approved supplier partner",
        body:
          "Submit partner onboarding, complete operational/compliance checks, and obtain supplier tenant activation.",
      },
      {
        heading: "2) Create API keys",
        body:
          "A supplier_admin creates API keys from Supplier Portal > API keys.",
      },
      {
        heading: "3) Import catalog",
        body:
          "Use POST /api/supplier/catalog/import to upsert B2B products by supplier SKU.",
      },
    ],
  },
  "/developers/authentication": {
    title: "Authentication",
    description: "API key model, scopes, and secure usage guidance.",
    sections: [
      {
        heading: "API keys",
        body:
          "Supplier admins create keys. Raw keys are shown once only, hashed in storage, and can be revoked/rotated anytime.",
      },
      {
        heading: "Scopes",
        body:
          "supplier.catalog.read, supplier.catalog.write, supplier.catalog.import",
      },
      {
        heading: "Security best practices",
        body:
          "Never expose keys client-side, never commit keys to source control, rotate on schedule, and revoke on incident response.",
      },
    ],
    snippets: [
      {
        title: "Authorization header",
        code:
          "Authorization: Bearer mlsup_your_key_here\nX-Supplier-Api-Key: mlsup_your_key_here",
      },
      {
        title: "cURL auth example",
        code:
          "curl -X POST \"https://api.mediloop.com/api/supplier/catalog/import\" \\\n  -H \"Authorization: Bearer mlsup_your_key_here\" \\\n  -H \"Content-Type: application/json\" \\\n  -d '{\"items\":[]}'",
      },
    ],
  },
  "/developers/supplier-api": {
    title: "Supplier API",
    description: "B2B supplier API surface for catalog ingestion.",
    sections: [
      {
        heading: "Purpose",
        body:
          "Supplier APIs power pharmacy-facing B2B catalog visibility and procurement preparation. They do not automatically publish products to the public patient marketplace.",
      },
      {
        heading: "Base endpoints",
        body:
          "POST /api/supplier/catalog/import\nGET /api/supplier/api-keys\nPOST /api/supplier/api-keys\nPOST /api/supplier/api-keys/:keyId/revoke",
      },
    ],
  },
  "/developers/supplier-api/catalog-import": {
    title: "Catalog import API",
    description: "Idempotent supplier catalog upsert endpoint.",
    sections: [
      {
        heading: "Endpoint",
        body:
          "POST /api/supplier/catalog/import\nIdempotent upsert by (supplier_tenant_id, supplierSku).",
      },
      {
        heading: "Behavior",
        body:
          "Rows are inserted/updated/skipped/rejected and returned with aggregate stats. Unchanged rows are skipped using fingerprint checks.",
      },
      {
        heading: "Validation",
        body:
          "Required: supplierSku, title, category, productType, unitPriceCents>0. Currency constrained to EUR for current phase. B2B-only visibility enforced.",
      },
      {
        heading: "Visibility model",
        body:
          "Active supplier products become visible to pharmacies in Find suppliers and supplier catalog browsing. No automatic public marketplace publication is performed.",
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
        title: "Validation error response",
        code:
          "{\n  \"inserted\": 0,\n  \"updated\": 0,\n  \"skipped\": 0,\n  \"rejected\": 1,\n  \"errors\": [\n    {\n      \"index\": 0,\n      \"supplierSku\": \"WH-001\",\n      \"code\": \"invalid_currency\",\n      \"message\": \"only EUR is supported\"\n    }\n  ]\n}",
      },
      {
        title: "cURL example",
        code:
          "curl -X POST \"https://api.mediloop.com/api/supplier/catalog/import\" \\\n  -H \"Authorization: Bearer mlsup_your_key_here\" \\\n  -H \"Content-Type: application/json\" \\\n  -d @payload.json",
      },
    ],
  },
  "/developers/supplier-api/marketplace-publishing": {
    title: "Supplier marketplace publishing (coming soon)",
    description: "Placeholder for supplier marketplace publication API documentation.",
    sections: [
      {
        heading: "Planned scopes",
        body:
          "supplier.marketplace.read\nsupplier.marketplace.write\nsupplier.marketplace.publish",
      },
      {
        heading: "Planned endpoints",
        body:
          "GET /api/supplier/marketplace/entitlement\nGET /api/supplier/marketplace/listings\nPOST /api/supplier/marketplace/listings/from-catalog\nPOST /api/supplier/marketplace/listings/:listingId/publish",
      },
      {
        heading: "Compliance",
        body:
          "Import does not publish. Rx/secured/controlled/restricted products are blocked by compliance guard even when entitled.",
      },
    ],
  },
  "/developers/supplier-api/api-keys": {
    title: "Supplier API keys",
    description: "Create, rotate, and revoke supplier API keys.",
    sections: [
      {
        heading: "How keys are managed",
        body:
          "Supplier admins create/revoke keys in supplier portal. Raw key is visible once only, hashed-only in database, and last_used_at updates on successful auth.",
      },
      {
        heading: "Rotation and revocation",
        body:
          "Create a new key, deploy it to integrations, then revoke old keys. Revoked keys immediately fail authentication.",
      },
      {
        heading: "Tenant isolation",
        body:
          "All key operations are scoped to supplier tenant context. Keys cannot be used to manage other supplier tenants.",
      },
    ],
  },
  "/developers/supplier-api/errors": {
    title: "Error reference",
    description: "Supplier API error codes and examples.",
    sections: [
      {
        heading: "Common errors",
        body:
          "invalid_api_key, missing_api_key_scope (insufficient_scope), validation_failed, supplier_tenant_not_active (inactive_supplier), supplier_not_approved, rate_limited, malformed_payload",
      },
    ],
    snippets: [
      {
        title: "Unauthorized",
        code:
          "{\n  \"error\": \"Supplier API key is invalid or revoked.\",\n  \"code\": \"invalid_api_key\"\n}",
      },
      {
        title: "Insufficient scope",
        code:
          "{\n  \"error\": \"API key requires scope 'supplier.catalog.import'.\",\n  \"code\": \"missing_api_key_scope\"\n}",
      },
      {
        title: "Malformed payload",
        code:
          "{\n  \"error\": \"Import batch must include at least one item.\",\n  \"code\": \"empty_import_batch\"\n}",
      },
    ],
  },
  "/developers/changelog": {
    title: "Developer changelog",
    description: "Version-ready API changelog foundation.",
    sections: [
      {
        heading: "2026-05",
        body:
          "- Supplier product import API foundation\n- Supplier self-service API key management\n- Supplier procurement foundation aliases/lifecycle hardening",
      },
      {
        heading: "Next",
        body:
          "Future entries will include version tags and compatibility notes.",
      },
    ],
  },
  "/developers/sandbox": {
    title: "Sandbox (coming soon)",
    description: "Sandbox/UAT docs placeholder.",
    sections: [
      {
        heading: "Coming soon",
        body:
          "Sandbox environments and integration test credentials will be documented here in a future release.",
      },
    ],
  },
  "/developers/webhooks": {
    title: "Webhooks (coming soon)",
    description: "Webhook docs placeholder.",
    sections: [
      {
        heading: "Coming soon",
        body:
          "Webhook eventing for supplier and procurement workflows will be published in this section.",
      },
    ],
  },
};

function useDeveloperSeo(title: string, description: string, pathname: string) {
  useEffect(() => {
    const prevTitle = document.title;
    document.title = `${title} | Mediloop Developers`;

    const metaName = "description";
    let meta = document.querySelector(
      `meta[name="${metaName}"]`,
    ) as HTMLMetaElement | null;
    const prevDescription = meta?.content ?? null;
    if (!meta) {
      meta = document.createElement("meta");
      meta.setAttribute("name", metaName);
      document.head.appendChild(meta);
    }
    meta.content = description;

    let canonical = document.querySelector(
      "link[rel='canonical']",
    ) as HTMLLinkElement | null;
    const prevCanonical = canonical?.href ?? null;
    if (!canonical) {
      canonical = document.createElement("link");
      canonical.rel = "canonical";
      document.head.appendChild(canonical);
    }
    canonical.href = `https://www.mediloop.com/#${pathname}`;

    return () => {
      document.title = prevTitle;
      if (meta && prevDescription != null) meta.content = prevDescription;
      if (canonical && prevCanonical != null) canonical.href = prevCanonical;
    };
  }, [title, description, pathname]);
}

function CodeBlock({ title, code }: { title: string; code: string }) {
  const [copied, setCopied] = useState(false);
  const handleCopy = async () => {
    await navigator.clipboard.writeText(code);
    setCopied(true);
    setTimeout(() => setCopied(false), 1000);
  };

  return (
    <Card>
      <CardHeader className="flex flex-row items-center justify-between space-y-0">
        <CardTitle className="text-sm">{title}</CardTitle>
        <Button size="sm" variant="outline" onClick={handleCopy}>
          {copied ? "Copied" : "Copy"}
        </Button>
      </CardHeader>
      <CardContent>
        <pre className="overflow-x-auto rounded-md bg-slate-950 p-4 text-xs text-slate-100">
          <code>{code}</code>
        </pre>
      </CardContent>
    </Card>
  );
}

export function DeveloperDocsPage() {
  const location = useLocation();
  const [mobileNavOpen, setMobileNavOpen] = useState(false);

  const page = useMemo(() => {
    return DOC_PAGES[location.pathname] ?? DOC_PAGES["/developers"];
  }, [location.pathname]);

  useDeveloperSeo(page.title, page.description, location.pathname);

  return (
    <div className="bg-slate-50">
      <div className="mx-auto flex max-w-7xl gap-6 px-4 py-6 md:px-6">
        <aside className="hidden w-72 shrink-0 md:block">
          <div className="sticky top-24 rounded-xl border bg-white p-4">
            <p className="mb-3 text-xs font-semibold uppercase tracking-wide text-slate-500">
              Developer docs
            </p>
            <nav className="space-y-1">
              {DOC_LINKS.map((link) => (
                <Link
                  key={link.path}
                  to={link.path}
                  className={cn(
                    "block rounded-md px-3 py-2 text-sm",
                    location.pathname === link.path
                      ? "bg-slate-900 text-white"
                      : "text-slate-700 hover:bg-slate-100",
                  )}
                >
                  {link.title}
                </Link>
              ))}
            </nav>
          </div>
        </aside>

        <main className="min-w-0 flex-1">
          <div className="mb-4 md:hidden">
            <Button
              variant="outline"
              onClick={() => setMobileNavOpen((v) => !v)}
              data-testid="developers-mobile-nav-toggle"
            >
              <Menu className="mr-2 h-4 w-4" />
              Toggle docs navigation
            </Button>
            {mobileNavOpen ? (
              <div className="mt-2 rounded-md border bg-white p-2">
                {DOC_LINKS.map((link) => (
                  <Link
                    key={link.path}
                    to={link.path}
                    className="block rounded-md px-3 py-2 text-sm text-slate-700 hover:bg-slate-100"
                    onClick={() => setMobileNavOpen(false)}
                  >
                    {link.title}
                  </Link>
                ))}
              </div>
            ) : null}
          </div>

          <article className="rounded-xl border bg-white p-6">
            <h1 className="text-3xl font-semibold tracking-tight text-slate-900">
              {page.title}
            </h1>
            <p className="mt-2 text-slate-600">{page.description}</p>

            <div className="mt-6 space-y-8">
              {page.sections.map((section) => (
                <section key={section.heading}>
                  <h2 className="text-xl font-semibold text-slate-900">
                    {section.heading}
                  </h2>
                  <p className="mt-2 whitespace-pre-line text-slate-700">
                    {section.body}
                  </p>
                </section>
              ))}
            </div>

            {page.snippets?.length ? (
              <div className="mt-8 space-y-4" data-testid="developer-code-blocks">
                {page.snippets.map((snippet) => (
                  <CodeBlock
                    key={snippet.title}
                    title={snippet.title}
                    code={snippet.code}
                  />
                ))}
              </div>
            ) : null}

            {location.pathname === "/developers" ? (
              <div className="mt-10 flex flex-wrap gap-3">
                <Button asChild>
                  <Link to="/become-partner">Become a partner</Link>
                </Button>
                <Button asChild variant="outline">
                  <Link to="/developers/supplier-api">View supplier APIs</Link>
                </Button>
              </div>
            ) : null}
          </article>
        </main>
      </div>
    </div>
  );
}

