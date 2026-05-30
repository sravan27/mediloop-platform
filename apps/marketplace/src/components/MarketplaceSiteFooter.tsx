import Link from "next/link";
import { getWebsiteHomeUrl } from "@/lib/publicAppUrls";

export function MarketplaceSiteFooter() {
  const websiteUrl = getWebsiteHomeUrl();

  return (
    <footer className="mt-16 border-t border-gray-200 bg-white">
      <div className="mx-auto flex max-w-6xl flex-wrap items-center justify-between gap-4 px-6 py-8 text-sm text-gray-600">
        <p>© {new Date().getFullYear()} Mediloop — public product discovery</p>
        <div className="flex flex-wrap gap-4">
          <Link href="/products" className="hover:text-ml-teal-700">
            Products
          </Link>
          <Link href="/categories" className="hover:text-ml-teal-700">
            Categories
          </Link>
          <a href={websiteUrl} className="hover:text-ml-teal-700">
            Mediloop.com
          </a>
        </div>
      </div>
    </footer>
  );
}
