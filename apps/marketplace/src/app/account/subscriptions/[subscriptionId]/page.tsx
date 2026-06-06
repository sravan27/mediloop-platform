import Link from "next/link";
import { redirect, notFound } from "next/navigation";
import { Button } from "@mediloop/ui";
import { MarketplaceSubscriptionDetailClient } from "@/components/MarketplaceSubscriptionDetailClient";
import { getMarketplaceSession } from "@/lib/marketplaceSessionServer";
import { marketplaceBackendFetch } from "@/lib/marketplaceApiProxy";

type PageProps = { params: Promise<{ subscriptionId: string }> };

export async function generateMetadata({ params }: PageProps) {
  const { subscriptionId } = await params;
  return { title: `Subscription ${subscriptionId.slice(0, 8)}…` };
}

export default async function MarketplaceSubscriptionDetailPage({ params }: PageProps) {
  const { subscriptionId } = await params;
  const session = await getMarketplaceSession();
  if (!session.authenticated) {
    redirect(`/auth/sso-start?returnTo=/account/subscriptions/${subscriptionId}`);
  }

  const res = await marketplaceBackendFetch(
    `/api/marketplace/subscriptions/${encodeURIComponent(subscriptionId)}`,
  );
  if (res.status === 404) notFound();
  const subscription = (await res.json().catch(() => null)) as Record<string, unknown> | null;
  if (!subscription?.id) notFound();

  return (
    <main className="mx-auto max-w-2xl px-6 py-10">
      <h1 className="text-2xl font-semibold text-gray-900">Subscription</h1>
      <p className="mt-2 text-sm text-gray-600">
        Manage auto-replenishment and optional automatic billing authorization.
      </p>
      <div className="mt-8">
        <MarketplaceSubscriptionDetailClient
          subscription={subscription as never}
        />
      </div>
      <Button variant="link" asChild className="mt-8 h-auto p-0 text-sm">
        <Link href="/products">Browse products</Link>
      </Button>
    </main>
  );
}
