import type { MetadataRoute } from "next";
import { getMarketplaceSiteUrl } from "@/lib/publicAppUrls";

const siteUrl = getMarketplaceSiteUrl();

export default function robots(): MetadataRoute.Robots {
  return {
    rules: {
      userAgent: "*",
      allow: ["/", "/products", "/products/", "/categories", "/cart"],
    },
    sitemap: `${siteUrl}/sitemap.xml`,
  };
}
