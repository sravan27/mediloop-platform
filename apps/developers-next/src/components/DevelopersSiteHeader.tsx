import Link from "next/link";
import {
  getCareersHomeUrl,
  getDashboardHomeUrl,
  getDevelopersPortalLoginUrl,
  getWebsiteHomeUrl,
} from "@/lib/publicAppUrls";

const navItems = [
  { href: "/docs", label: "Docs" },
  { href: "/blog", label: "Blog" },
  { href: "/changelog", label: "Changelog" },
  { href: "/community", label: "Community" },
  { href: "/events", label: "Events" },
];

export function DevelopersSiteHeader() {
  const websiteUrl = getWebsiteHomeUrl();
  const dashboardUrl = getDashboardHomeUrl();
  const careersUrl = getCareersHomeUrl();
  const loginUrl = getDevelopersPortalLoginUrl();

  return (
    <header className="border-b border-ml-teal-100 bg-white">
      <div className="mx-auto flex max-w-7xl flex-wrap items-center justify-between gap-3 px-6 py-4">
        <div>
          <Link href="/docs" className="text-sm font-medium text-ml-teal-600 hover:underline">
            Mediloop Developers
          </Link>
          <p className="text-xs text-gray-500">developers.mediloop.com</p>
        </div>
        <nav
          className="flex flex-wrap items-center gap-4 text-sm"
          data-testid="developers-site-nav"
        >
          {navItems.map((item) => (
            <Link
              key={item.href}
              href={item.href}
              className="text-gray-600 hover:text-ml-teal-700"
            >
              {item.label}
            </Link>
          ))}
          <Link
            href="/console"
            className="text-gray-600 hover:text-ml-teal-700"
            data-testid="developers-nav-console"
          >
            Console
          </Link>
          <Link
            href="/login"
            className="text-ml-teal-700 hover:underline"
            data-testid="developers-nav-login"
          >
            Login
          </Link>
        </nav>
      </div>
      <div className="mx-auto flex max-w-7xl flex-wrap gap-4 border-t border-gray-100 px-6 py-2 text-xs text-gray-500 md:hidden">
        <a href={websiteUrl}>Mediloop.com</a>
        <a href={dashboardUrl}>Supplier portal</a>
        <a href={careersUrl}>Careers</a>
        <a href={loginUrl}>Login</a>
      </div>
    </header>
  );
}
