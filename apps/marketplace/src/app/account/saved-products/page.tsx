import Link from "next/link";
import { redirect } from "next/navigation";
import { Button } from "@mediloop/ui";
import { MarketplaceSavedProductsClient } from "@/components/MarketplaceSavedProductsClient";
import { getMarketplaceSession } from "@/lib/marketplaceSessionServer";
import { marketplaceBackendFetch } from "@/lib/marketplaceApiProxy";

export const metadata = { title: "Saved products" };

export default async function MarketplaceSavedProductsPage() {
  const session = await getMarketplaceSession();
  if (!session.authenticated) {
    redirect("/auth/sso-start?returnTo=/account/saved-products");
  }

  const res = await marketplaceBackendFetch("/api/marketplace/saved-lists");
  const data = (await res.json().catch(() => ({}))) as Record<string, unknown>;
  const lists = (data.lists as Array<Record<string, unknown>>) ?? [];

  return (
    <main className="mx-auto max-w-2xl px-6 py-10">
      <h1 className="text-2xl font-semibold text-gray-900">Saved products</h1>
      <p className="mt-2 text-sm text-gray-600">
        Your private wishlists — not shared with sellers or used for ads.
      </p>
      <MarketplaceSavedProductsClient initialLists={lists} />
      <Button variant="link" asChild className="mt-8 h-auto p-0 text-sm">
        <Link href="/account">Back to account</Link>
      </Button>
    </main>
  );
}
