import Link from "next/link";
import { redirect } from "next/navigation";
import { Alert, AlertDescription, Button } from "@mediloop/ui";
import { MarketplaceReturnRequestForm } from "@/components/MarketplaceReturnRequestForm";
import { getMarketplaceSession } from "@/lib/marketplaceSessionServer";
import { marketplaceBackendFetch } from "@/lib/marketplaceApiProxy";

type PageProps = { params: Promise<{ orderId: string }> };

export async function generateMetadata({ params }: PageProps) {
  const { orderId } = await params;
  return { title: `Request return · ${orderId.slice(0, 8)}…` };
}

export default async function MarketplaceReturnRequestPage({ params }: PageProps) {
  const { orderId } = await params;
  const session = await getMarketplaceSession();
  if (!session.authenticated) {
    redirect(
      `/auth/sso-start?returnTo=${encodeURIComponent(`/account/orders/${orderId}/returns/new`)}`,
    );
  }

  const res = await marketplaceBackendFetch(
    `/api/marketplace/orders/${encodeURIComponent(orderId)}`,
  );
  if (res.status === 404) {
    return (
      <main className="mx-auto max-w-2xl px-6 py-10">
        <h1 className="text-2xl font-semibold text-gray-900">Order not found</h1>
        <Button variant="link" asChild className="mt-4 h-auto p-0 text-sm">
          <Link href="/account">Back to account</Link>
        </Button>
      </main>
    );
  }

  const data = (await res.json()) as Record<string, unknown>;
  const order = data.order as Record<string, unknown>;
  const items = ((order.items as Array<Record<string, unknown>>) ?? []).map((item) => ({
    id: String(item.id),
    displayName: String(item.displayName ?? "Item"),
    quantity: Number(item.quantity ?? 1),
  }));

  const isPaid = order.status === "paid";
  const hasDelivered = Array.isArray(order.shipments) &&
    (order.shipments as Array<Record<string, unknown>>).some(
      (s) => String(s.status) === "delivered",
    );

  return (
    <main className="mx-auto max-w-2xl px-6 py-10">
      <h1 className="text-2xl font-semibold text-gray-900">Request a return</h1>
      <p className="mt-2 text-sm text-gray-600">
        Returns apply to delivered marketplace items only. Refunds are processed separately
        after the seller receives your return.
      </p>

      {!isPaid ? (
        <Alert variant="warning" className="mt-6">
          <AlertDescription>
            This order is not paid yet. Returns can only be requested after payment.
          </AlertDescription>
        </Alert>
      ) : !hasDelivered ? (
        <Alert variant="warning" className="mt-6">
          <AlertDescription>
            Delivery has not been confirmed yet. Please wait until your order is marked delivered.
          </AlertDescription>
        </Alert>
      ) : (
        <MarketplaceReturnRequestForm orderId={orderId} items={items} />
      )}

      <Button variant="link" asChild className="mt-8 h-auto p-0 text-sm">
        <Link href={`/account/orders/${orderId}`}>Back to order</Link>
      </Button>
    </main>
  );
}
