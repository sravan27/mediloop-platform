import { PublicMarketingFooter } from "@mediloop/ui";
import {
  getCareersHomeUrl,
  getDevelopersHomeUrl,
  getWebsiteHomeUrl,
} from "@/lib/publicAppUrls";

export function CareersSiteFooter() {
  return (
    <PublicMarketingFooter
      websiteUrl={getWebsiteHomeUrl()}
      careersUrl={getCareersHomeUrl()}
      developersUrl={getDevelopersHomeUrl()}
    />
  );
}
