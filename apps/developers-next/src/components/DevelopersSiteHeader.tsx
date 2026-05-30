import Link from "next/link";
import {
  getDashboardHomeUrl,
  getDevelopersPortalLoginUrl,
  getWebsiteHomeUrl,
} from "@/lib/publicAppUrls";

export function DevelopersSiteHeader() {
  const websiteUrl = getWebsiteHomeUrl();
  const dashboardUrl = getDashboardHomeUrl();
  const loginUrl = getDevelopersPortalLoginUrl();

  return (
    <header className="border-b border-ml-teal-100 bg-white">
      <div className="mx-auto flex max-w-5xl flex-wrap items-center justify-between gap-3 px-6 py-4">
        <div>
          <p className="text-sm font-medium text-ml-teal-600">
            Mediloop Developers
          </p>
          <p className="text-xs text-gray-500">developers.mediloop.com</p>
        </div>
        <nav
          className="flex flex-wrap items-center gap-4 text-sm"
          data-testid="developers-site-nav"
        >
          <Link href="/docs" className="text-ml-teal-700 hover:underline">
            Docs
          </Link>
          <a
            href={websiteUrl}
            className="text-gray-600 hover:text-ml-teal-700"
            data-testid="developers-nav-website"
          >
            Mediloop.com
          </a>
          <a
            href={dashboardUrl}
            className="text-gray-600 hover:text-ml-teal-700"
            data-testid="developers-nav-dashboard"
          >
            Supplier portal
          </a>
          <a
            href={loginUrl}
            className="text-gray-400"
            data-testid="developers-nav-login"
            title="Developer login — Supabase auth in PR2"
          >
            Login (PR2)
          </a>
        </nav>
      </div>
    </header>
  );
}
