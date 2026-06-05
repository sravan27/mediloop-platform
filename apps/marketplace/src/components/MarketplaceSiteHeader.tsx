import Link from "next/link";
import {
  getDashboardSignupUrl,
  getDevelopersHomeUrl,
  getWebsiteHomeUrl,
} from "@/lib/publicAppUrls";
import { getMarketplaceSession } from "@/lib/marketplaceSessionServer";
import { MarketplaceSiteNav } from "@/components/MarketplaceSiteNav";

export async function MarketplaceSiteHeader() {
  const session = await getMarketplaceSession();
  const websiteUrl = getWebsiteHomeUrl();
  const developersUrl = getDevelopersHomeUrl();
  const dashboardSignupUrl = getDashboardSignupUrl();

  return (
    <header className="border-b border-ml-teal-100 bg-white" data-testid="marketplace-site-header">
      <div className="mx-auto flex max-w-6xl flex-wrap items-center justify-between gap-3 px-6 py-4">
        <div>
          <Link href="/" className="text-sm font-medium text-primary hover:underline">
            Mediloop Marketplace
          </Link>
          <p className="text-xs text-gray-500">shop.mediloop.com</p>
        </div>
        <MarketplaceSiteNav
          session={session}
          websiteUrl={websiteUrl}
          developersUrl={developersUrl}
          dashboardSignupUrl={dashboardSignupUrl}
        />
      </div>
    </header>
  );
}
