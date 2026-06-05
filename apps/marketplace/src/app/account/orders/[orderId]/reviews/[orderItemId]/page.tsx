import Link from "next/link";
import { redirect } from "next/navigation";
import { Alert, AlertDescription, Button } from "@mediloop/ui";
import { MarketplaceWriteReviewForm } from "@/components/MarketplaceWriteReviewForm";
import { getMarketplaceSession } from "@/lib/marketplaceSessionServer";
import { marketplaceBackendFetch } from "@/lib/marketplaceApiProxy";

type PageProps = {
  params: Promise<{ orderId: string; orderItemId: string }>;
};

export default async function MarketplaceWriteReviewPage({ params }: PageProps) {
  const { orderId, orderItemId } = await params;
  const session = await getMarketplaceSession();
  if (!session.authenticated) {
    redirect(
      `/auth/sso-start?returnTo=${encodeURIComponent(`/account/orders/${orderId}/reviews/${orderItemId}`)}`,
    );
  }

  const orderRes = await marketplaceBackendFetch(
    `/api/marketplace/orders/${encodeURIComponent(orderId)}`,
  );
  if (!orderRes.ok) {
    return (
      <main className="mx-auto max-w-lg px-6 py-10">
        <h1 className="text-xl font-semibold text-gray-900">Order not found</h1>
        <Button variant="link" asChild className="mt-4 h-auto p-0 text-sm">
          <Link href="/account">Back to account</Link>
        </Button>
      </main>
    );
  }

  const orderData = (await orderRes.json()) as Record<string, unknown>;
  const order = orderData.order as Record<string, unknown>;
  const items = (order.items as Array<Record<string, unknown>>) ?? [];
  const item = items.find((entry) => String(entry.id) === orderItemId);
  if (!item) {
    return (
      <main className="mx-auto max-w-lg px-6 py-10">
        <h1 className="text-xl font-semibold text-gray-900">Item not found</h1>
        <Button variant="link" asChild className="mt-4 h-auto p-0 text-sm">
          <Link href={`/account/orders/${orderId}`}>Back to order</Link>
        </Button>
      </main>
    );
  }

  const eligibilityRes = await marketplaceBackendFetch(
    `/api/marketplace/orders/${encodeURIComponent(orderId)}/items/${encodeURIComponent(orderItemId)}/review-eligibility`,
  );
  const eligibility = (await eligibilityRes.json().catch(() => ({}))) as {
    eligible?: boolean;
    reason?: string;
  };

  if (!eligibility.eligible) {
    return (
      <main className="mx-auto max-w-lg px-6 py-10">
        <h1 className="text-xl font-semibold text-gray-900">Not eligible to review</h1>
        <Alert variant="warning" className="mt-4">
          <AlertDescription>
            This item cannot be reviewed yet
            {eligibility.reason ? ` (${eligibility.reason})` : ""}.
          </AlertDescription>
        </Alert>
        <Button variant="link" asChild className="mt-6 h-auto p-0 text-sm">
          <Link href={`/account/orders/${orderId}`}>Back to order</Link>
        </Button>
      </main>
    );
  }

  return (
    <main className="mx-auto max-w-lg px-6 py-10">
      <h1 className="text-2xl font-semibold text-gray-900">Write a review</h1>
      <div className="mt-6">
        <MarketplaceWriteReviewForm
          orderId={orderId}
          orderItemId={orderItemId}
          displayName={String(item.displayName ?? "Product")}
        />
      </div>
      <Button variant="link" asChild className="mt-8 h-auto p-0 text-sm">
        <Link href={`/account/orders/${orderId}`}>Back to order</Link>
      </Button>
    </main>
  );
}
