import Link from "next/link";
import { redirect } from "next/navigation";
import { Button, Card, CardContent } from "@mediloop/ui";
import { MarketplaceReturnCancelButton } from "@/components/MarketplaceReturnCancelButton";
import { getMarketplaceSession } from "@/lib/marketplaceSessionServer";
import { marketplaceBackendFetch } from "@/lib/marketplaceApiProxy";

type PageProps = { params: Promise<{ returnId: string }> };

export async function generateMetadata({ params }: PageProps) {
  const { returnId } = await params;
  return { title: `Return ${returnId.slice(0, 8)}…` };
}

export default async function MarketplaceReturnDetailPage({ params }: PageProps) {
  const { returnId } = await params;
  const session = await getMarketplaceSession();
  if (!session.authenticated) {
    redirect(`/auth/sso-start?returnTo=${encodeURIComponent(`/account/returns/${returnId}`)}`);
  }

  const res = await marketplaceBackendFetch(
    `/api/marketplace/returns/${encodeURIComponent(returnId)}`,
  );
  if (res.status === 404) {
    return (
      <main className="mx-auto max-w-2xl px-6 py-10">
        <h1 className="text-2xl font-semibold text-gray-900">Return not found</h1>
        <Button variant="link" asChild className="mt-4 h-auto p-0 text-sm">
          <Link href="/account/returns">Back to returns</Link>
        </Button>
      </main>
    );
  }

  const data = (await res.json()) as Record<string, unknown>;
  const rr = data.returnRequest as Record<string, unknown>;
  const items = (rr.items as Array<Record<string, unknown>>) ?? [];
  const canCancel = rr.status === "requested";

  return (
    <main className="mx-auto max-w-2xl px-6 py-10">
      <h1 className="text-2xl font-semibold text-gray-900">Return request</h1>
      <p className="mt-2 text-sm text-gray-600">
        Status: {String(rr.status)}
        {rr.refundStatus && String(rr.refundStatus) !== "not_applicable"
          ? ` · Refund: ${String(rr.refundStatus)}`
          : ""}
      </p>

      {rr.sellerMessage ? (
        <Card className="mt-4 bg-muted/30">
          <CardContent className="pt-6 text-sm text-gray-700">
            Seller message: {String(rr.sellerMessage)}
          </CardContent>
        </Card>
      ) : null}

      <Card className="mt-6 divide-y divide-gray-200 p-0">
        <ul>
          {items.map((item) => (
            <li key={String(item.id)} className="flex justify-between p-4 text-sm">
              <span>{String(item.displayName)} × {Number(item.quantity)}</span>
              <span className="text-gray-500">{String(item.reason)}</span>
            </li>
          ))}
        </ul>
      </Card>

      {canCancel ? (
        <div className="mt-6">
          <MarketplaceReturnCancelButton returnId={returnId} />
        </div>
      ) : null}

      <div className="mt-8 flex gap-4 text-sm">
        <Button variant="link" asChild className="h-auto p-0">
          <Link href={`/account/orders/${String(rr.orderId)}`}>View order</Link>
        </Button>
        <Button variant="link" asChild className="h-auto p-0">
          <Link href="/account/returns">All returns</Link>
        </Button>
      </div>
    </main>
  );
}
