import {
  careersAppUrlForLegacyWebsitePath,
  developersAppUrlForLegacyWebsitePath,
} from "@mediloop/public-app-urls";
import { getWebsitePublicAppUrls } from "./publicAppUrls";

export function getDevelopersAppUrlForWebsitePath(path: string): string {
  return developersAppUrlForLegacyWebsitePath(getWebsitePublicAppUrls(), path);
}

export function getCareersAppUrlForWebsitePath(path: string): string {
  return careersAppUrlForLegacyWebsitePath(getWebsitePublicAppUrls(), path);
}
