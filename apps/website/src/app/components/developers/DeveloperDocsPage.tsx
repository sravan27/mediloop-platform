import { useEffect, useMemo, useState } from "react";
import { Link, useLocation } from "react-router-dom";
import { AlertTriangle, Info } from "lucide-react";
import { Button } from "../ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "../ui/card";
import { cn } from "../ui/utils";
import { Menu } from "lucide-react";
import {
  DOC_LINKS,
  DOC_PAGES,
  type DocCallout,
  type DocLink,
  type DocPage,
} from "./developerDocsContent";
import { getDevelopersLoginUrl } from "../../../lib/publicAppUrls";

export { DOC_LINKS, DOC_PAGES };

function useDeveloperSeo(
  title: string,
  description: string,
  pathname: string,
  keywords?: string,
) {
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

    let keywordsMeta = document.querySelector(
      'meta[name="keywords"]',
    ) as HTMLMetaElement | null;
    const prevKeywords = keywordsMeta?.content ?? null;
    if (keywords) {
      if (!keywordsMeta) {
        keywordsMeta = document.createElement("meta");
        keywordsMeta.setAttribute("name", "keywords");
        document.head.appendChild(keywordsMeta);
      }
      keywordsMeta.content = keywords;
    }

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
      if (keywordsMeta && prevKeywords != null) keywordsMeta.content = prevKeywords;
      if (canonical && prevCanonical != null) canonical.href = prevCanonical;
    };
  }, [title, description, pathname, keywords]);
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

function DocCalloutCard({ callout }: { callout: DocCallout }) {
  const isWarning = callout.variant === "warning";
  return (
    <div
      className={cn(
        "flex gap-3 rounded-lg border p-4",
        isWarning
          ? "border-amber-200 bg-amber-50 text-amber-950"
          : "border-sky-200 bg-sky-50 text-sky-950",
      )}
      data-testid={`doc-callout-${callout.variant}`}
    >
      {isWarning ? (
        <AlertTriangle className="mt-0.5 h-5 w-5 shrink-0 text-amber-600" aria-hidden />
      ) : (
        <Info className="mt-0.5 h-5 w-5 shrink-0 text-sky-600" aria-hidden />
      )}
      <div>
        <p className="font-semibold">{callout.title}</p>
        <p className="mt-1 text-sm">{callout.body}</p>
      </div>
    </div>
  );
}

function MarketplaceFlowDiagram() {
  const steps = [
    "Supplier catalog item",
    "Compliance validation",
    "Listing draft",
    "Publish",
    "Public marketplace",
    "/products",
  ];
  return (
    <div
      className="mt-4 flex flex-wrap items-center gap-2 rounded-lg border border-slate-200 bg-slate-50 p-4 text-sm text-slate-700"
      data-testid="marketplace-flow-diagram"
    >
      {steps.map((step, index) => (
        <span key={step} className="flex items-center gap-2">
          <span className="rounded-md border bg-white px-2 py-1 font-medium">{step}</span>
          {index < steps.length - 1 ? (
            <span className="text-slate-400" aria-hidden>
              ΓåÆ
            </span>
          ) : null}
        </span>
      ))}
    </div>
  );
}

function DocsNav({
  links,
  pathname,
  onNavigate,
}: {
  links: DocLink[];
  pathname: string;
  onNavigate?: () => void;
}) {
  const platform = links.filter(
    (l) => l.sidebarSection === "platform" || !l.sidebarSection,
  );
  const supplier = links.filter((l) => l.sidebarSection === "supplier-api");
  const resources = links.filter((l) => l.sidebarSection === "resources");

  const renderLink = (link: DocLink) => (
    <Link
      key={link.path}
      to={link.path}
      onClick={onNavigate}
      className={cn(
        "block rounded-md px-3 py-2 text-sm",
        pathname === link.path
          ? "bg-slate-900 text-white"
          : "text-slate-700 hover:bg-slate-100",
      )}
    >
      {link.title}
    </Link>
  );

  return (
    <nav className="space-y-4">
      <div className="space-y-1">{platform.map(renderLink)}</div>
      <div>
        <p className="mb-2 px-3 text-xs font-semibold uppercase tracking-wide text-slate-500">
          Supplier API
        </p>
        <div className="space-y-1">{supplier.map(renderLink)}</div>
      </div>
      {resources.length ? (
        <div className="space-y-1">{resources.map(renderLink)}</div>
      ) : null}
    </nav>
  );
}

export function DeveloperDocsPage() {
  const location = useLocation();
  const [mobileNavOpen, setMobileNavOpen] = useState(false);

  const page = useMemo((): DocPage => {
    return DOC_PAGES[location.pathname] ?? DOC_PAGES["/developers"];
  }, [location.pathname]);

  useDeveloperSeo(
    page.title,
    page.description,
    location.pathname,
    page.seoKeywords,
  );

  const isMarketplacePage =
    location.pathname === "/developers/supplier-api/marketplace-publishing";
  const developerLoginUrl = getDevelopersLoginUrl();

  return (
    <div className="bg-slate-50">
      <div className="border-b border-slate-200 bg-white">
        <div className="mx-auto flex max-w-7xl items-center justify-end gap-4 px-4 py-2 text-sm md:px-6">
          <a
            href={developerLoginUrl}
            className="font-medium text-teal-700 hover:underline"
            data-testid="developer-docs-login-link"
          >
            Developer login
          </a>
        </div>
      </div>
      <div className="mx-auto flex max-w-7xl gap-6 px-4 py-6 md:px-6">
        <aside className="hidden w-72 shrink-0 md:block">
          <div className="sticky top-24 rounded-xl border bg-white p-4">
            <p className="mb-3 text-xs font-semibold uppercase tracking-wide text-slate-500">
              Developer docs
            </p>
            <DocsNav links={DOC_LINKS} pathname={location.pathname} />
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
              <div
                className="mt-2 rounded-md border bg-white p-2"
                data-testid="developers-mobile-nav"
              >
                <DocsNav
                  links={DOC_LINKS}
                  pathname={location.pathname}
                  onNavigate={() => setMobileNavOpen(false)}
                />
              </div>
            ) : null}
          </div>

          <article className="rounded-xl border bg-white p-6">
            <h1 className="text-3xl font-semibold tracking-tight text-slate-900">
              {page.title}
            </h1>
            <p className="mt-2 text-slate-600">{page.description}</p>

            {isMarketplacePage ? <MarketplaceFlowDiagram /> : null}

            {page.callouts?.length ? (
              <div className="mt-6 space-y-3">
                {page.callouts.map((callout) => (
                  <DocCalloutCard key={callout.title} callout={callout} />
                ))}
              </div>
            ) : null}

            <div className="mt-6 space-y-8">
              {page.sections.map((section) => (
                <section key={section.heading} id={section.heading.replace(/\s+/g, "-").toLowerCase()}>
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

            {isMarketplacePage ? (
              <div
                className="mt-10 flex flex-wrap gap-3"
                data-testid="marketplace-related-doc-links"
              >
                <Button asChild variant="outline">
                  <Link to="/developers/supplier-api/catalog-import">Catalog import</Link>
                </Button>
                <Button asChild variant="outline">
                  <Link to="/developers/supplier-api/api-keys">API keys</Link>
                </Button>
                <Button asChild variant="outline">
                  <Link to="/developers/supplier-api/errors">Error reference</Link>
                </Button>
              </div>
            ) : null}
          </article>
        </main>
      </div>
    </div>
  );
}
