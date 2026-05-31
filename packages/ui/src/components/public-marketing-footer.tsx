import {
  CreditCard,
  Facebook,
  Heart,
  Instagram,
  Linkedin,
  Shield,
  Twitter,
} from "lucide-react";

export type PublicMarketingFooterProps = {
  websiteUrl: string;
  careersUrl: string;
  developersUrl: string;
  /** Defaults to `/images/mediloop-logo.png` */
  logoUrl?: string;
};

function websiteHashUrl(base: string, hashPath: string): string {
  const normalized = base.replace(/\/+$/, "");
  const fragment = hashPath.startsWith("#") ? hashPath.slice(1) : hashPath;
  const path = fragment.startsWith("/") ? fragment : `/${fragment}`;
  return `${normalized}/#${path}`;
}

export function PublicMarketingFooter({
  websiteUrl,
  careersUrl,
  developersUrl,
  logoUrl = "/images/mediloop-logo.png",
}: PublicMarketingFooterProps) {
  const companyLinks = [
    { label: "About Us", href: websiteHashUrl(websiteUrl, "#/about-us") },
    { label: "Careers", href: careersUrl, external: true },
    { label: "Press", href: websiteHashUrl(websiteUrl, "#/press") },
    { label: "Blog", href: websiteHashUrl(websiteUrl, "#/blog") },
    { label: "Rewards", href: websiteHashUrl(websiteUrl, "#/rewards") },
    { label: "Developers", href: developersUrl, external: true },
  ];

  const supportLinks = [
    { label: "Help Center", href: websiteHashUrl(websiteUrl, "#/help") },
    { label: "Safety", href: websiteHashUrl(websiteUrl, "#/safety") },
    { label: "Guidelines", href: websiteHashUrl(websiteUrl, "#/guidelines") },
    { label: "Contact", href: websiteHashUrl(websiteUrl, "#/contact") },
  ];

  const legalLinks = [
    { label: "Cookie Settings", href: websiteHashUrl(websiteUrl, "#/cookie-settings") },
    { label: "Privacy Policy", href: websiteHashUrl(websiteUrl, "#/privacy") },
    { label: "Terms of Service", href: websiteHashUrl(websiteUrl, "#/terms") },
    { label: "Legal Notices", href: websiteHashUrl(websiteUrl, "#/legal-notice") },
  ];

  return (
    <footer
      className="bg-gradient-to-br from-gray-900 via-gray-800 to-gray-900 text-white"
      data-testid="public-marketing-footer"
    >
      <div className="mx-auto max-w-7xl px-6 py-16 lg:px-8">
        <div className="grid grid-cols-1 gap-8 md:grid-cols-2 lg:grid-cols-6 lg:gap-12">
          <div className="lg:col-span-2">
            <div className="mb-6 flex items-center">
              <div className="flex h-12 w-12 items-center justify-center overflow-hidden rounded-xl bg-white p-1.5 shadow-lg">
                <img
                  src={logoUrl}
                  alt="Mediloop"
                  className="h-full w-full scale-105 object-cover"
                />
              </div>
              <span className="ml-3 text-xl">Mediloop</span>
            </div>
            <p className="mb-6 text-sm leading-relaxed text-gray-400">
              Transforming healthcare delivery across Europe — connecting patients,
              providers, and pharmacies.
            </p>
            <div className="flex gap-3">
              {[
                { Icon: Facebook, label: "Facebook" },
                { Icon: Twitter, label: "Twitter" },
                { Icon: Instagram, label: "Instagram" },
                { Icon: Linkedin, label: "LinkedIn" },
              ].map(({ Icon, label }) => (
                <a
                  key={label}
                  href="#"
                  aria-label={label}
                  className="flex h-10 w-10 items-center justify-center rounded-lg bg-gray-800 transition-all hover:scale-110 hover:bg-teal-600"
                >
                  <Icon className="h-5 w-5" />
                </a>
              ))}
            </div>
          </div>

          <div>
            <h3 className="mb-5 text-sm uppercase tracking-wider">Company</h3>
            <ul className="space-y-3">
              {companyLinks.map((link) => (
                <li key={link.label}>
                  <a
                    href={link.href}
                    {...("external" in link && link.external
                      ? { target: "_blank", rel: "noopener noreferrer" }
                      : {})}
                    className="text-sm text-gray-400 transition-colors hover:text-teal-400"
                  >
                    {link.label}
                  </a>
                </li>
              ))}
            </ul>
          </div>

          <div>
            <h3 className="mb-5 text-sm uppercase tracking-wider">Support</h3>
            <ul className="space-y-3">
              {supportLinks.map((link) => (
                <li key={link.label}>
                  <a
                    href={link.href}
                    className="text-sm text-gray-400 transition-colors hover:text-teal-400"
                  >
                    {link.label}
                  </a>
                </li>
              ))}
            </ul>
          </div>

          <div>
            <h3 className="mb-5 text-sm uppercase tracking-wider">Legal</h3>
            <ul className="space-y-3">
              {legalLinks.map((link) => (
                <li key={link.label}>
                  <a
                    href={link.href}
                    className="text-sm text-gray-400 transition-colors hover:text-teal-400"
                  >
                    {link.label}
                  </a>
                </li>
              ))}
            </ul>
          </div>

          <div>
            <h3 className="mb-5 text-sm uppercase tracking-wider">Install App</h3>
            <p className="text-sm text-gray-500">Mobile apps coming soon.</p>
          </div>
        </div>

        <div className="mt-12 border-t border-gray-800 pt-8">
          <div className="flex flex-col gap-8 lg:flex-row lg:items-center lg:justify-between">
            <div>
              <h4 className="mb-4 text-sm uppercase tracking-wider text-gray-400">
                Secured Payment Methods
              </h4>
              <div className="flex flex-wrap items-center gap-3">
                <div className="flex items-center justify-center rounded-lg border border-gray-700 bg-gray-800 px-3 py-2">
                  <CreditCard className="h-4 w-5 text-blue-400" />
                </div>
                <div className="rounded-lg border border-gray-700 bg-gray-800 px-3 py-2 text-xs text-yellow-400">
                  VISA
                </div>
                <div className="rounded-lg border border-gray-700 bg-gray-800 px-3 py-2 text-xs text-red-400">
                  MC
                </div>
                <div className="rounded-lg border border-gray-700 bg-gray-800 px-3 py-2 text-xs text-purple-400">
                  stripe
                </div>
                <div className="flex items-center justify-center rounded-lg border border-gray-700 bg-gray-800 px-3 py-2">
                  <Shield className="h-4 w-4 text-green-400" />
                </div>
              </div>
            </div>
            <div className="flex flex-wrap items-center gap-4">
              <div className="flex items-center gap-2 rounded-lg border border-gray-700 bg-gray-800 px-4 py-2">
                <Shield className="h-4 w-4 text-green-400" />
                <span className="text-xs text-gray-400">GDPR Compliant</span>
              </div>
              <div className="flex items-center gap-2 rounded-lg border border-gray-700 bg-gray-800 px-4 py-2">
                <Heart className="h-4 w-4 text-red-400" />
                <span className="text-xs text-gray-400">Healthcare Certified</span>
              </div>
            </div>
          </div>
        </div>
      </div>

      <div className="border-t border-gray-800 bg-gray-900/50">
        <div className="mx-auto flex max-w-7xl flex-col gap-4 px-6 py-6 text-sm md:flex-row md:items-center md:justify-between lg:px-8">
          <div className="text-gray-500">
            © {new Date().getFullYear()} Mediloop. All rights reserved.
          </div>
          <div className="flex items-center gap-6">
            <a
              href={websiteHashUrl(websiteUrl, "#/privacy")}
              className="text-gray-400 transition-colors hover:text-teal-400"
            >
              Privacy Policy
            </a>
            <a
              href={websiteHashUrl(websiteUrl, "#/terms")}
              className="text-gray-400 transition-colors hover:text-teal-400"
            >
              Terms of Service
            </a>
            <a
              href={websiteHashUrl(websiteUrl, "#/cookie-settings")}
              className="text-gray-400 transition-colors hover:text-teal-400"
            >
              Cookie Settings
            </a>
          </div>
        </div>
      </div>
    </footer>
  );
}
