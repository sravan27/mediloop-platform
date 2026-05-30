import Link from "next/link";
import {
  getDevelopersHomeUrl,
  getWebsiteHomeUrl,
} from "@/lib/publicAppUrls";

const navItems = [
  { href: "/jobs", label: "Jobs", testId: "careers-nav-jobs" },
  { href: "/login", label: "Candidate login", testId: "careers-nav-login" },
  { href: "/candidate/account", label: "My account", testId: "careers-nav-account" },
];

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
        </nav>
      </div>
    </header>
  );
}
