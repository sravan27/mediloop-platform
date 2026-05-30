import Link from "next/link";

const docSections = [
  { href: "/docs/getting-started", label: "Getting started" },
  { href: "/docs/supplier-api", label: "Supplier API" },
  { href: "/docs/supplier-api/authentication", label: "Authentication" },
  { href: "/docs/supplier-api/api-keys", label: "API keys" },
  { href: "/docs/supplier-api/catalog-import", label: "Catalog import" },
  {
    href: "/docs/supplier-api/marketplace-publishing",
    label: "Marketplace publishing",
  },
  { href: "/docs/supplier-api/errors", label: "Errors" },
  { href: "/docs/changelog", label: "Changelog" },
  { href: "/docs/sandbox", label: "Sandbox (coming soon)" },
  { href: "/docs/webhooks", label: "Webhooks (coming soon)" },
];

export default function HomePage() {
  return (
    <div className="min-h-screen" data-testid="developers-next-home">
      <header className="border-b border-ml-teal-100 bg-white">
        <div className="mx-auto flex max-w-5xl items-center justify-between px-6 py-4">
          <div>
            <p className="text-sm font-medium text-ml-teal-600">
              Mediloop Developers
            </p>
            <p className="text-xs text-gray-500">Next.js POC · not production</p>
          </div>
          <nav className="flex gap-4 text-sm">
            <Link href="/docs" className="text-ml-teal-700 hover:underline">
              Docs
            </Link>
            <span className="text-gray-400">Blog (soon)</span>
            <span className="text-gray-400">Login (PR2)</span>
          </nav>
        </div>
      </header>

      <main className="mx-auto max-w-5xl px-6 py-16">
        <section className="rounded-2xl ml-gradient-brand p-10 text-white shadow-ml-elevated">
          <p className="text-sm font-medium uppercase tracking-wide opacity-90">
            Developer platform
          </p>
          <h1 className="mt-2 text-4xl font-semibold tracking-tight">
            Build on Mediloop
          </h1>
          <p className="mt-4 max-w-2xl text-lg opacity-95">
            Supplier APIs, marketplace publishing, webhooks, and integration
            guides — future home of{" "}
            <code className="rounded bg-white/15 px-1.5 py-0.5 text-sm">
              developers.mediloop.com
            </code>
            .
          </p>
          <div className="mt-8 flex flex-wrap gap-3">
            <Link
              href="/docs/getting-started"
              className="rounded-lg bg-white px-5 py-2.5 text-sm font-medium text-ml-teal-700 shadow-sm hover:bg-gray-50"
            >
              Get started
            </Link>
            <Link
              href="/docs/supplier-api"
              className="rounded-lg border border-white/40 px-5 py-2.5 text-sm font-medium text-white hover:bg-white/10"
            >
              Supplier API
            </Link>
          </div>
        </section>

        <section className="mt-12">
          <h2 className="text-lg font-semibold text-gray-900">
            Documentation (planned routes)
          </h2>
          <p className="mt-1 text-sm text-gray-600">
            Mirrors current{" "}
            <code className="text-xs">apps/website /developers/*</code> IA.
            Content migration is a follow-up PR.
          </p>
          <ul className="mt-6 grid gap-2 sm:grid-cols-2">
            {docSections.map((item) => (
              <li key={item.href}>
                <Link
                  href={item.href}
                  className="block rounded-lg border border-gray-200 bg-white px-4 py-3 text-sm text-ml-teal-700 hover:border-ml-teal-200 hover:bg-ml-teal-50/40"
                >
                  {item.label}
                </Link>
              </li>
            ))}
          </ul>
        </section>

        <section className="mt-12 rounded-xl border border-amber-200 bg-amber-50 p-6 text-sm text-amber-950">
          <p className="font-medium">Foundation only</p>
          <p className="mt-1 text-amber-900/90">
            This app is a Next.js proof-of-concept. Production developer docs
            remain in <code>apps/website</code> until subdomain extraction and
            page migration complete. See{" "}
            <code>docs/architecture/nextjs-public-app-migration-plan.md</code>.
          </p>
        </section>
      </main>
    </div>
  );
}
