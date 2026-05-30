import Link from "next/link";
import {
  getDevelopersHomeUrl,
  getWebsiteHomeUrl,
} from "@/lib/publicAppUrls";

export function CareersSiteHeader() {
  const websiteUrl = getWebsiteHomeUrl();
  const developersUrl = getDevelopersHomeUrl();

  return (
    <header className="border-b border-ml-teal-100 bg-white">
      <div className="mx-auto flex max-w-5xl flex-wrap items-center justify-between gap-3 px-6 py-4">
        <div>
          <Link href="/" className="text-sm font-medium text-ml-teal-600 hover:underline">
            Mediloop Careers
          </Link>
          <p className="text-xs text-gray-500">careers.mediloop.com</p>
        </div>
        <nav
          className="flex flex-wrap items-center gap-4 text-sm"
          data-testid="careers-site-nav"
        >
          <Link href="/jobs" className="text-ml-teal-700 hover:underline">
            Jobs
          </Link>
          <a
            href={websiteUrl}
            className="text-gray-600 hover:text-ml-teal-700"
            data-testid="careers-nav-website"
          >
            Mediloop.com
          </a>
          <a
            href={developersUrl}
            className="text-gray-600 hover:text-ml-teal-700"
            data-testid="careers-nav-developers"
          >
            Developers
          </a>
          <Link
            href="/login"
            className="text-ml-teal-700 hover:underline"
            data-testid="careers-nav-login"
          >
            Candidate login
          </Link>
        </nav>
      </div>
    </header>
  );
}
