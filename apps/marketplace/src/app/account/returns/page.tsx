import Link from "next/link";
import { redirect } from "next/navigation";
import { Button, Card } from "@mediloop/ui";
import { getMarketplaceSession } from "@/lib/marketplaceSessionServer";
import { marketplaceBackendFetch } from "@/lib/marketplaceApiProxy";

export const metadata = { title: "My returns" };

export default async function MarketplaceReturnsListPage() {
  const session = await getMarketplaceSession();
  if (!session.authenticated) {
    redirect("/auth/sso-start?returnTo=/account/returns");
  }

  const res = await marketplaceBackendFetch("/api/marketplace/returns");
  const data = (await res.json().catch(() => ({}))) as Record<string, unknown>;
  const returns = (data.returns as Array<Record<string, unknown>>) ?? [];

  return (
    <main className="mx-auto max-w-2xl px-6 py-10">
      <h1 className="text-2xl font-semibold text-gray-900">My returns</h1>
      <p className="mt-2 text-sm text-gray-600">
        Track return requests for your marketplace orders.
      </p>

      {returns.length === 0 ? (
        <p className="mt-8 text-sm text-gray-500">No return requests yet.</p>
      ) : (
        <Card className="mt-8 divide-y divide-gray-200 p-0">
          <ul>
            {returns.map((item) => (
              <li key={String(item.id)} className="p-4">
                <Link
                  href={`/account/returns/${String(item.id)}`}
                  className="block text-sm hover:text-primary"
                >
                  <span className="font-medium text-gray-900">
                    Order {String(item.orderReference ?? item.orderId).slice(0, 8)}…
                  </span>
                  <span className="ml-2 text-gray-600">· {String(item.status)}</span>
                  {item.refundStatus && String(item.refundStatus) !== "not_applicable" ? (
                    <span className="ml-2 text-gray-500">
                      · refund {String(item.refundStatus)}
                    </span>
                  ) : null}
                </Link>
              </li>
            ))}
          </ul>
        </Card>
      )}

      <Button variant="link" asChild className="mt-8 h-auto p-0 text-sm">
        <Link href="/account">Back to account</Link>
      </Button>
    </main>
  );
}
