import Link from "next/link";
import { redirect } from "next/navigation";
import { Button, Card, CardContent } from "@mediloop/ui";
import { getMarketplaceSession } from "@/lib/marketplaceSessionServer";
import { marketplaceBackendFetch } from "@/lib/marketplaceApiProxy";

export const metadata = { title: "Subscriptions" };

export default async function MarketplaceSubscriptionsPage() {
  const session = await getMarketplaceSession();
  if (!session.authenticated) {
    redirect("/auth/sso-start?returnTo=/account/subscriptions");
  }

  const res = await marketplaceBackendFetch("/api/marketplace/subscriptions");
  const data = (await res.json().catch(() => ({}))) as Record<string, unknown>;
  const subscriptions = (data.subscriptions as Array<Record<string, unknown>>) ?? [];

  return (
    <main className="mx-auto max-w-2xl px-6 py-10">
      <h1 className="text-2xl font-semibold text-gray-900">Subscriptions</h1>
      <p className="mt-2 text-sm text-gray-600">
        Auto-replenishment for eligible OTC and wellness products. Each cycle adds items to your cart
        for manual checkout — no automatic payment.
      </p>

      {subscriptions.length === 0 ? (
        <Card className="mt-8 border-dashed">
          <CardContent className="pt-6 text-sm text-gray-600">
            You have no active subscriptions yet. Subscribe from a product detail page.
          </CardContent>
        </Card>
      ) : (
        <ul className="mt-8 space-y-4">
          {subscriptions.map((entry) => {
            const id = String(entry.id ?? "");
            const status = String(entry.status ?? "");
            const frequency = String(entry.frequency ?? "");
            const items = (entry.items as Array<Record<string, unknown>>) ?? [];
            return (
              <li key={id}>
                <Card>
                  <CardContent className="flex flex-wrap items-center justify-between gap-3 pt-6 text-sm">
                    <div>
                      <p className="font-medium capitalize text-gray-900">
                        {frequency} · {status}
                      </p>
                      <p className="text-gray-600">
                        {items.length} item{items.length === 1 ? "" : "s"}
                      </p>
                    </div>
                    <Button variant="outline" size="sm" asChild>
                      <Link href={`/account/subscriptions/${id}`}>Manage</Link>
                    </Button>
                  </CardContent>
                </Card>
              </li>
            );
          })}
        </ul>
      )}

      <Button variant="link" asChild className="mt-8 h-auto p-0 text-sm">
        <Link href="/account">Back to account</Link>
      </Button>
    </main>
  );
}
