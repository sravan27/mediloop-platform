import type { Metadata } from "next";
import "./globals.css";
import { CareersSiteFooter } from "@/components/CareersSiteFooter";
import { CareersSiteHeader } from "@/components/CareersSiteHeader";
import { CareersToaster } from "@/components/CareersToaster";

const siteUrl =
  process.env.NEXT_PUBLIC_SITE_URL ?? "http://localhost:3005";

export const metadata: Metadata = {
  metadataBase: new URL(siteUrl),
  title: {
    default: "Mediloop Careers",
    template: "%s · Mediloop Careers",
  },
  description:
    "Open roles at Mediloop — build healthcare infrastructure for pharmacies, suppliers, and patients.",
  openGraph: {
    type: "website",
    locale: "en_GB",
    siteName: "Mediloop Careers",
    title: "Mediloop Careers",
    description: "Join Mediloop — open engineering and partnerships roles.",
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
        <CareersSiteHeader />
        {children}
        <CareersSiteFooter />
        <CareersToaster />
      </body>
    </html>
  );
}
