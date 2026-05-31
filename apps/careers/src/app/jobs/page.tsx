import type { Metadata } from "next";
import { CareersPageView } from "@/components/CareersPageView";

export const metadata: Metadata = {
  title: "Open roles",
  description: "Open engineering, product, and partnerships roles at Mediloop.",
  alternates: { canonical: "/jobs" },
};

export default function JobsPage() {
  return <CareersPageView scrollToJobsOnMount />;
}
