import {
  getDevelopersHomeUrl,
  getWebsiteHomeUrl,
} from "@/lib/publicAppUrls";

export function CareersSiteFooter() {
  const websiteUrl = getWebsiteHomeUrl();
  const developersUrl = getDevelopersHomeUrl();

  return (
    <footer
      className="border-t border-gray-200 bg-white"
      data-testid="careers-site-footer"
    >
      <div className="mx-auto flex max-w-5xl flex-wrap items-center justify-between gap-4 px-6 py-8 text-sm text-gray-600">
        <p>Canonical careers content — SEO owned by careers.mediloop.com</p>
        <nav className="flex flex-wrap gap-4">
          <a href={websiteUrl} data-testid="careers-footer-website">
            Mediloop.com
          </a>
          <a href={developersUrl} data-testid="careers-footer-developers">
            Developers
          </a>
          <a href="/login" data-testid="careers-footer-login">
            Candidate login
          </a>
        </nav>
      </div>
    </footer>
  );
}
