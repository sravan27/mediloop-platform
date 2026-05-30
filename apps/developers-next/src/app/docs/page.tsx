import type { Metadata } from "next";
import { DeveloperDocView } from "@/components/docs/DeveloperDocView";
import { getDocPage } from "@/lib/docRoutes";
import { getDevelopersPortalLoginUrl } from "@/lib/publicAppUrls";

export const metadata: Metadata = {
  title: "Documentation",
  description:
    "Mediloop developer documentation — supplier APIs, marketplace publishing, and integration guides.",
  alternates: { canonical: "/docs" },
};

export default function DocsIndexPage() {
  const page = getDocPage([]);
  return (
    <DeveloperDocView
      page={page}
      slug={[]}
      loginUrl={getDevelopersPortalLoginUrl()}
    />
  );
}
