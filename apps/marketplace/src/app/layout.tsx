import type { Metadata } from "next";
import "./globals.css";
import { MarketplaceSiteFooter } from "@/components/MarketplaceSiteFooter";
import { MarketplaceSiteHeader } from "@/components/MarketplaceSiteHeader";
import { MarketplaceCartProvider } from "@/context/MarketplaceCartContext";
import { MarketplaceCartDrawerProvider } from "@/context/MarketplaceCartDrawerContext";
import { MarketplaceSavedProductsProvider } from "@/context/MarketplaceSavedProductsContext";
import { getMarketplaceSiteUrl } from "@/lib/publicAppUrls";

const siteUrl = getMarketplaceSiteUrl();

export const metadata: Metadata = {
  metadataBase: new URL(siteUrl),
  title: {
    default: "Mediloop Marketplace",
    template: "%s · Mediloop Marketplace",
  },
  description:
    "Discover eligible OTC, wellness, and parapharmacy products from Mediloop pharmacy and supplier partners.",
  openGraph: {
    type: "website",
    locale: "en_GB",
    siteName: "Mediloop Marketplace",
    title: "Mediloop Marketplace",
    description:
      "Public product discovery for eligible OTC, wellness, and parapharmacy listings.",
  },
  robots: {
    index: true,
    follow: true,
  },
  alternates: {
    canonical: "/",
  },
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="en">
      <body>
        <MarketplaceCartProvider>
          <MarketplaceSavedProductsProvider>
            <MarketplaceCartDrawerProvider>
              <MarketplaceSiteHeader />
              {children}
              <MarketplaceSiteFooter />
            </MarketplaceCartDrawerProvider>
          </MarketplaceSavedProductsProvider>
        </MarketplaceCartProvider>
      </body>
    </html>
  );
}
