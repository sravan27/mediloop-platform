import {
  getCareersHomeUrl,
  getDashboardHomeUrl,
  getWebsiteHomeUrl,
} from "@/lib/publicAppUrls";

export function DevelopersSiteFooter() {
  const websiteUrl = getWebsiteHomeUrl();
  const dashboardUrl = getDashboardHomeUrl();
  const careersUrl = getCareersHomeUrl();

  return (
    <footer
      className="border-t border-gray-200 bg-white"
      data-testid="developers-site-footer"
    >
      <div className="mx-auto flex max-w-7xl flex-wrap items-center justify-between gap-4 px-6 py-8 text-sm text-gray-600">
        <p>Canonical developer platform docs — SEO owned by developers.mediloop.com</p>
        <nav className="flex flex-wrap gap-4">
          <a href={websiteUrl} data-testid="developers-footer-website">
            Mediloop.com
          </a>
          <a href={dashboardUrl} data-testid="developers-footer-dashboard">
            Supplier portal
          </a>
          <a href={careersUrl} data-testid="developers-footer-careers">
            Careers
          </a>
        </nav>
      </div>
    </footer>
  );
}
