import type { Metadata } from "next";
import { CareersPageView } from "@/components/CareersPageView";

export const metadata: Metadata = {
  title: "Careers",
  description:
    "Join Mediloop — engineering and partnerships roles in healthcare infrastructure.",
  alternates: { canonical: "/" },
};

export default function CareersHomePage() {
  return <CareersPageView />;
}
