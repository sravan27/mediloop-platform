import Link from "next/link";
import {
  getDashboardLoginUrl,
  getDevelopersHomeUrl,
  getWebsiteHomeUrl,
} from "@/lib/publicAppUrls";

const navItems = [
  { href: "/products", label: "Products", testId: "marketplace-nav-products" },
  { href: "/categories", label: "Categories", testId: "marketplace-nav-categories" },
  { href: "/cart", label: "Cart", testId: "marketplace-nav-cart" },
];

export function MarketplaceSiteHeader() {
  const websiteUrl = getWebsiteHomeUrl();
  const developersUrl = getDevelopersHomeUrl();
  const dashboardLoginUrl = getDashboardLoginUrl();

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
          <a
            href={dashboardLoginUrl}
            className="text-gray-600 hover:text-ml-teal-700"
            data-testid="marketplace-nav-login"
          >
            Login
          </a>
        </nav>
      </div>
    </header>
  );
}
