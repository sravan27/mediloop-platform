import Link from "next/link";
import { redirect } from "next/navigation";
import { Button } from "@mediloop/ui";
import { MarketplaceSavedListDetailClient } from "@/components/MarketplaceSavedListDetailClient";
import { getMarketplaceSession } from "@/lib/marketplaceSessionServer";
import { marketplaceBackendFetch } from "@/lib/marketplaceApiProxy";

type PageProps = { params: Promise<{ listId: string }> };

export default async function MarketplaceSavedListDetailPage({ params }: PageProps) {
  const { listId } = await params;
  const session = await getMarketplaceSession();
  if (!session.authenticated) {
    redirect(`/auth/sso-start?returnTo=${encodeURIComponent(`/account/saved-lists/${listId}`)}`);
  }

  const res = await marketplaceBackendFetch(
    `/api/marketplace/saved-lists/${encodeURIComponent(listId)}/items`,
  );
  if (res.status === 404) {
    return (
      <main className="mx-auto max-w-2xl px-6 py-10">
        <h1 className="text-xl font-semibold text-gray-900">List not found</h1>
        <Button variant="link" asChild className="mt-4 h-auto p-0 text-sm">
          <Link href="/account/saved-products">Back to saved products</Link>
        </Button>
      </main>
    );
  }

  const data = (await res.json()) as Record<string, unknown>;

  return (
    <main className="mx-auto max-w-2xl px-6 py-10">
      <h1 className="text-2xl font-semibold text-gray-900">
        {String((data.list as Record<string, unknown>)?.name ?? "Saved list")}
      </h1>
      <MarketplaceSavedListDetailClient
        listId={listId}
        items={(data.items as Array<Record<string, unknown>>) ?? []}
      />
      <Button variant="link" asChild className="mt-8 h-auto p-0 text-sm">
        <Link href="/account/saved-products">All saved products</Link>
      </Button>
    </main>
  );
}
