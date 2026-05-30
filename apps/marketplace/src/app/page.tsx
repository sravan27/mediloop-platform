import type { Metadata } from "next";
import Link from "next/link";
import { MarketplaceComplianceNotice } from "@/components/MarketplaceComplianceNotice";

export const metadata: Metadata = {
  title: "Public product discovery",
  description:
    "Browse eligible OTC, wellness, and parapharmacy listings from Mediloop partners.",
  alternates: {
    canonical: "/",
  },
};

export default function MarketplaceHomePage() {
  return (
    <main className="mx-auto max-w-6xl px-6 py-12">
      <section className="max-w-3xl">
        <p className="text-xs font-semibold uppercase tracking-wide text-ml-teal-600">
          shop.mediloop.com
        </p>
        <h1 className="mt-2 text-3xl font-semibold text-gray-900">
          Mediloop Marketplace
        </h1>
        <p className="mt-4 text-base text-gray-600">
          Canonical home for public product discovery. Pharmacy and supplier partners
          publish eligible listings from the operational dashboard; this app surfaces
          public-safe browse and SEO routes only.
        </p>
        <div className="mt-8">
          <Link
            href="/products"
            className="inline-flex rounded-md bg-ml-teal-600 px-4 py-2 text-sm font-medium text-white hover:bg-ml-teal-700"
            data-testid="marketplace-home-browse-link"
          >
            Browse products
          </Link>
        </div>
      </section>
      <div className="mt-10 max-w-3xl">
        <MarketplaceComplianceNotice />
      </div>
    </main>
  );
}
