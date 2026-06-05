"use client";

import Link from "next/link";
import {
  MarketplaceCartDrawerTrigger,
} from "@/context/MarketplaceCartDrawerContext";
import { MarketplaceAuthNav } from "@/components/MarketplaceAuthNav";
import type { MarketplaceSession } from "@/lib/marketplaceSessionServer";

const navItems = [
  { href: "/products", label: "Products", testId: "marketplace-nav-products" },
  { href: "/categories", label: "Categories", testId: "marketplace-nav-categories" },
];

type Props = {
  session: MarketplaceSession;
  websiteUrl: string;
  developersUrl: string;
  dashboardSignupUrl: string;
};

export function MarketplaceSiteNav({
  session,
  websiteUrl,
  developersUrl,
  dashboardSignupUrl,
}: Props) {
  return (
    <nav
      className="flex flex-wrap items-center gap-4 text-sm"
      data-testid="marketplace-site-nav"
    >
      {navItems.map((item) => (
        <Link
          key={item.href}
          href={item.href}
          className="text-gray-600 hover:text-primary"
          data-testid={item.testId}
        >
          {item.label}
        </Link>
      ))}
      <a
        href={websiteUrl}
        className="text-gray-600 hover:text-primary"
        data-testid="marketplace-nav-website"
      >
        Mediloop.com
      </a>
      <a
        href={developersUrl}
        className="text-gray-600 hover:text-primary"
        data-testid="marketplace-nav-developers"
      >
        Developers
      </a>
      <MarketplaceCartDrawerTrigger />
      <MarketplaceAuthNav session={session} dashboardSignupUrl={dashboardSignupUrl} />
    </nav>
  );
}
