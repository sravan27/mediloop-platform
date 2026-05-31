import { PublicMarketingFooter } from "@mediloop/ui";
import {
  getCareersHomeUrl,
  getDevelopersHomeUrl,
  getWebsiteHomeUrl,
} from "@/lib/publicAppUrls";

export function DevelopersSiteFooter() {
  return (
    <PublicMarketingFooter
      websiteUrl={getWebsiteHomeUrl()}
      careersUrl={getCareersHomeUrl()}
      developersUrl={getDevelopersHomeUrl()}
    />
  );
}
