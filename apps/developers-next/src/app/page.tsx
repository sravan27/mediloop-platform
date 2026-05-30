import Link from "next/link";
import { getWebsiteHomeUrl } from "@/lib/publicAppUrls";

const docSections = [
  { href: "/docs/getting-started", label: "Getting started" },
  { href: "/docs/supplier-api", label: "Supplier API" },
  { href: "/docs/supplier-api/marketplace-publishing", label: "Marketplace publishing" },
  { href: "/docs/changelog", label: "Changelog" },
];

export default function HomePage() {
  const websiteUrl = getWebsiteHomeUrl();

  return (
    <div className="min-h-screen" data-testid="developers-next-home">
      <main className="mx-auto max-w-5xl px-6 py-16">
        <section className="rounded-2xl ml-gradient-brand p-10 text-white shadow-ml-elevated">
          <p className="text-sm font-medium uppercase tracking-wide opacity-90">
            Developer platform
          </p>
          <h1 className="mt-2 text-4xl font-semibold tracking-tight">
            Build on Mediloop
          </h1>
          <p className="mt-4 max-w-2xl text-lg opacity-95">
            Supplier APIs, marketplace publishing, and integration guides at{" "}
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
            <Link
              href="/login"
              className="rounded-lg border border-white/40 px-5 py-2.5 text-sm font-medium text-white hover:bg-white/10"
            >
              Developer login
            </Link>
          </div>
        </section>

        <section className="mt-12">
          <h2 className="text-lg font-semibold text-gray-900">Documentation</h2>
          <p className="mt-1 text-sm text-gray-600">
            Canonical developer docs — migrated from the marketing website.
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

        <section className="mt-12 rounded-xl border border-gray-200 bg-white p-6 text-sm text-gray-600">
          <p>
            Marketing pages remain on{" "}
            <a href={websiteUrl} className="text-ml-teal-700 underline">
              mediloop.com
            </a>
            . Legacy <code>/developers/*</code> routes on the website redirect here during transition.
          </p>
        </section>
      </main>
    </div>
  );
}
