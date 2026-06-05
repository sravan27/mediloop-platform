import Link from "next/link";
import { redirect } from "next/navigation";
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
        <Link href="/account/returns" className="mt-4 inline-block text-sm text-ml-teal-700 underline">
          Back to returns
        </Link>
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
        <p className="mt-4 rounded-lg border border-gray-200 bg-gray-50 p-4 text-sm text-gray-700">
          Seller message: {String(rr.sellerMessage)}
        </p>
      ) : null}

      <ul className="mt-6 divide-y divide-gray-200 rounded-lg border border-gray-200 bg-white">
        {items.map((item) => (
          <li key={String(item.id)} className="flex justify-between p-4 text-sm">
            <span>{String(item.displayName)} × {Number(item.quantity)}</span>
            <span className="text-gray-500">{String(item.reason)}</span>
          </li>
        ))}
      </ul>

      {canCancel ? (
        <div className="mt-6">
          <MarketplaceReturnCancelButton returnId={returnId} />
        </div>
      ) : null}

      <div className="mt-8 flex gap-4 text-sm">
        <Link href={`/account/orders/${String(rr.orderId)}`} className="text-ml-teal-700 underline">
          View order
        </Link>
        <Link href="/account/returns" className="text-ml-teal-700 underline">
          All returns
        </Link>
      </div>
    </main>
  );
}
