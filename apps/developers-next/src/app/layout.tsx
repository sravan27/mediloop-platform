import type { Metadata } from "next";
import "./globals.css";
import { DevelopersSiteFooter } from "@/components/DevelopersSiteFooter";
import { DevelopersSiteHeader } from "@/components/DevelopersSiteHeader";

const siteUrl =
  process.env.NEXT_PUBLIC_SITE_URL ?? "http://localhost:3003";

export const metadata: Metadata = {
  metadataBase: new URL(siteUrl),
  title: {
    default: "Mediloop Developers",
    template: "%s · Mediloop Developers",
  },
  description:
    "API documentation, integration guides, and developer resources for Mediloop supplier and marketplace partners.",
  openGraph: {
    type: "website",
    locale: "en_GB",
    siteName: "Mediloop Developers",
    title: "Mediloop Developers",
    description:
      "Build on Mediloop — supplier APIs, marketplace publishing, and integration guides.",
  },
  robots: {
    index: true,
    follow: true,
  },
  alternates: {
    canonical: "/docs",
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
        <DevelopersSiteHeader />
        {children}
        <DevelopersSiteFooter />
      </body>
    </html>
  );
}
