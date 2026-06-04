import Link from "next/link";
import {
  getDashboardSignupUrl,
  getDevelopersHomeUrl,
  getWebsiteHomeUrl,
} from "@/lib/publicAppUrls";
import { getMarketplaceSession } from "@/lib/marketplaceSessionServer";
import { MarketplaceAuthNav } from "@/components/MarketplaceAuthNav";

const navItems = [
  { href: "/products", label: "Products", testId: "marketplace-nav-products" },
  { href: "/categories", label: "Categories", testId: "marketplace-nav-categories" },
  { href: "/cart", label: "Cart", testId: "marketplace-nav-cart" },
];

export async function MarketplaceSiteHeader() {
  const session = await getMarketplaceSession();
  const websiteUrl = getWebsiteHomeUrl();
  const developersUrl = getDevelopersHomeUrl();
  const dashboardSignupUrl = getDashboardSignupUrl();

  return (
    <header className="border-b border-ml-teal-100 bg-white">
      <div className="mx-auto flex max-w-6xl flex-wrap items-center justify-between gap-3 px-6 py-4">
        <div>
          <Link href="/" className="text-sm font-medium text-ml-teal-600 hover:underline">
            Mediloop Marketplace
          </Link>
          <p className="text-xs text-gray-500">shop.mediloop.com</p>
        </div>
        <nav
          className="flex flex-wrap items-center gap-4 text-sm"
          data-testid="marketplace-site-nav"
        >
          {navItems.map((item) => (
            <Link
              key={item.href}
              href={item.href}
              className="text-gray-600 hover:text-ml-teal-700"
              data-testid={item.testId}
            >
              {item.label}
            </Link>
          ))}
          <a
            href={websiteUrl}
            className="text-gray-600 hover:text-ml-teal-700"
            data-testid="marketplace-nav-website"
          >
            Mediloop.com
          </a>
          <a
            href={developersUrl}
            className="text-gray-600 hover:text-ml-teal-700"
            data-testid="marketplace-nav-developers"
          >
            Developers
          </a>
          <MarketplaceAuthNav
            session={session}
            dashboardSignupUrl={dashboardSignupUrl}
          />
        </nav>
      </div>
    </header>
  );
}
