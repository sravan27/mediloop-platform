"use client";

import Link from "next/link";
import { useState } from "react";
import type { DocCallout, DocLink, DocPage } from "@/lib/developerDocsContent";
import { DOC_LINKS } from "@/lib/developerDocsContent";
import {
  isDocsOverview,
  isMarketplacePublishingDoc,
} from "@/lib/docRoutes";
import { getWebsiteHomeUrl } from "@/lib/publicAppUrls";

function cn(...parts: Array<string | false | undefined>) {
  return parts.filter(Boolean).join(" ");
}

function CodeBlock({ title, code }: { title: string; code: string }) {
  const [copied, setCopied] = useState(false);
  async function handleCopy() {
    await navigator.clipboard.writeText(code);
    setCopied(true);
    setTimeout(() => setCopied(false), 1000);
  }

  return (
    <div className="rounded-lg border border-gray-200 bg-white">
      <div className="flex items-center justify-between border-b border-gray-100 px-4 py-2">
        <p className="text-sm font-medium text-gray-900">{title}</p>
        <button
          type="button"
          onClick={() => void handleCopy()}
          className="rounded border border-gray-300 px-2 py-1 text-xs text-gray-700 hover:bg-gray-50"
        >
          {copied ? "Copied" : "Copy"}
        </button>
      </div>
      <pre className="overflow-x-auto rounded-b-lg bg-slate-950 p-4 text-xs text-slate-100">
        <code>{code}</code>
      </pre>
    </div>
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
              →
            </span>
          ) : null}
        </span>
      ))}
    </div>
  );
}

export function DocsSidebar({
  links,
  activePath,
  onNavigate,
}: {
  links: DocLink[];
  activePath: string;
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
      href={link.path}
      onClick={onNavigate}
      className={cn(
        "block rounded-md px-3 py-2 text-sm",
        activePath === link.path
          ? "bg-slate-900 text-white"
          : "text-slate-700 hover:bg-slate-100",
      )}
    >
      {link.title}
    </Link>
  );

  return (
    <nav className="space-y-4" data-testid="developers-docs-sidebar">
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

export function DeveloperDocView({
  page,
  slug,
  loginUrl,
}: {
  page: DocPage;
  slug: string[];
  loginUrl: string;
}) {
  const [mobileNavOpen, setMobileNavOpen] = useState(false);
  const activePath = slug.length ? `/docs/${slug.join("/")}` : "/docs";
  const websiteUrl = getWebsiteHomeUrl();
  const isMarketplace = isMarketplacePublishingDoc(slug);
  const isOverview = isDocsOverview(slug);

  return (
    <div className="bg-slate-50" data-testid="developers-doc-view">
      <div className="border-b border-slate-200 bg-white">
        <div className="mx-auto flex max-w-7xl items-center justify-end gap-4 px-4 py-2 text-sm md:px-6">
          <a
            href={loginUrl}
            className="font-medium text-ml-teal-700 hover:underline"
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
            <DocsSidebar links={DOC_LINKS} activePath={activePath} />
          </div>
        </aside>

        <main className="min-w-0 flex-1">
          <div className="mb-4 md:hidden">
            <button
              type="button"
              onClick={() => setMobileNavOpen((v) => !v)}
              className="rounded-md border border-gray-300 px-3 py-2 text-sm"
              data-testid="developers-mobile-nav-toggle"
            >
              Toggle docs navigation
            </button>
            {mobileNavOpen ? (
              <div
                className="mt-2 rounded-md border bg-white p-2"
                data-testid="developers-mobile-nav"
              >
                <DocsSidebar
                  links={DOC_LINKS}
                  activePath={activePath}
                  onNavigate={() => setMobileNavOpen(false)}
                />
              </div>
            ) : null}
          </div>

          <article
            className="rounded-xl border bg-white p-6"
            data-testid="developers-docs-page"
          >
            <h1 className="text-3xl font-semibold tracking-tight text-slate-900">
              {page.title}
            </h1>
            <p className="mt-2 text-slate-600">{page.description}</p>

            {isMarketplace ? <MarketplaceFlowDiagram /> : null}

            {page.callouts?.length ? (
              <div className="mt-6 space-y-3">
                {page.callouts.map((callout) => (
                  <DocCalloutCard key={callout.title} callout={callout} />
                ))}
              </div>
            ) : null}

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

            {isOverview ? (
              <div className="mt-10 flex flex-wrap gap-3">
                <a
                  href={`${websiteUrl}/#/become-partner`}
                  className="rounded-lg bg-ml-teal-600 px-4 py-2 text-sm font-medium text-white"
                >
                  Become a partner
                </a>
                <Link
                  href="/docs/supplier-api"
                  className="rounded-lg border border-gray-300 px-4 py-2 text-sm font-medium text-gray-700"
                >
                  View supplier APIs
                </Link>
              </div>
            ) : null}

            {isMarketplace ? (
              <div
                className="mt-10 flex flex-wrap gap-3"
                data-testid="marketplace-related-doc-links"
              >
                <Link
                  href="/docs/supplier-api/catalog-import"
                  className="rounded-lg border border-gray-300 px-4 py-2 text-sm"
                >
                  Catalog import
                </Link>
                <Link
                  href="/docs/supplier-api/api-keys"
                  className="rounded-lg border border-gray-300 px-4 py-2 text-sm"
                >
                  API keys
                </Link>
                <Link
                  href="/docs/supplier-api/errors"
                  className="rounded-lg border border-gray-300 px-4 py-2 text-sm"
                >
                  Error reference
                </Link>
              </div>
            ) : null}
          </article>
        </main>
      </div>
    </div>
  );
}
