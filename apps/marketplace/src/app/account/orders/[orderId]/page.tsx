import Link from "next/link";
import { redirect } from "next/navigation";
import { Button, Card, CardContent } from "@mediloop/ui";
import { MarketplaceOrderPayButton } from "@/components/MarketplaceOrderPayButton";
import { MarketplaceBuyAgainButton } from "@/components/MarketplaceBuyAgainButton";
import { MarketplaceDeliveryQuotePanel } from "@/components/MarketplaceDeliveryQuotePanel";
import { getMarketplaceSession } from "@/lib/marketplaceSessionServer";
import { marketplaceBackendFetch } from "@/lib/marketplaceApiProxy";

type PageProps = { params: Promise<{ orderId: string }> };

export async function generateMetadata({ params }: PageProps) {
  const { orderId } = await params;
  return { title: `Order ${orderId.slice(0, 8)}…` };
}

export default async function MarketplaceOrderDetailPage({ params }: PageProps) {
  const { orderId } = await params;
  const session = await getMarketplaceSession();
  if (!session.authenticated) {
    redirect(`/auth/sso-start?returnTo=${encodeURIComponent(`/account/orders/${orderId}`)}`);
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
  const items = (order.items as Array<Record<string, unknown>>) ?? [];
  const canPay = order.status === "awaiting_payment" && order.paymentStatus === "pending";
  const shipping = order.shippingAddress && typeof order.shippingAddress === "object"
    ? order.shippingAddress as Record<string, unknown>
    : null;

  return (
    <main className="mx-auto max-w-2xl px-6 py-10">
      <h1 className="text-2xl font-semibold text-gray-900">Order summary</h1>
      <p className="mt-2 text-sm text-gray-600">
        Status: {String(order.status)} · Payment: {String(order.paymentStatus)}
      </p>

      {Array.isArray(order.sellerFulfilments) && order.sellerFulfilments.length > 0 ? (
        <Card className="mt-4 bg-muted/30">
          <CardContent className="pt-6 text-sm text-gray-700">
            <ul className="space-y-2">
              {(order.sellerFulfilments as Array<Record<string, unknown>>).map((f, i) => (
                <li key={i}>
                  {String(f.buyerStatusLabel ?? f.status)}
                  {typeof f.itemCount === "number" ? ` · ${f.itemCount} item(s)` : ""}
                </li>
              ))}
            </ul>
          </CardContent>
        </Card>
      ) : null}

      {Array.isArray(order.shipments) && order.shipments.length > 0 ? (
        <Card className="mt-4">
          <CardContent className="pt-6 text-sm text-gray-700">
            <p className="font-medium text-gray-900">Delivery status</p>
            <ul className="mt-2 space-y-2">
              {(order.shipments as Array<Record<string, unknown>>).map((s, i) => (
                <li key={i}>
                  {String(s.buyerStatusLabel ?? s.status)}
                  {typeof s.deliveryMethod === "string"
                    ? ` · ${String(s.deliveryMethod).replace(/_/g, " ")}`
                    : ""}
                </li>
              ))}
            </ul>
          </CardContent>
        </Card>
      ) : null}

      {order.shippingAddress && typeof order.shippingAddress === "object" ? (
        <Card className="mt-4">
          <CardContent className="pt-6 text-sm text-gray-700">
            <p className="font-medium text-gray-900">Shipping to</p>
            <p className="mt-1">
              {String((order.shippingAddress as Record<string, unknown>).fullName)}
            </p>
            <p>
              {String((order.shippingAddress as Record<string, unknown>).addressLine1)}
              {(order.shippingAddress as Record<string, unknown>).addressLine2
                ? `, ${String((order.shippingAddress as Record<string, unknown>).addressLine2)}`
                : ""}
            </p>
            <p>
              {String((order.shippingAddress as Record<string, unknown>).postalCode)}{" "}
              {String((order.shippingAddress as Record<string, unknown>).city)}
            </p>
          </CardContent>
        </Card>
      ) : null}

      <Card className="mt-6 divide-y divide-gray-200 p-0">
        <ul>
          {items.map((item) => {
            const itemId = String(item.id);
            const canReview =
              order.status === "paid" &&
              Array.isArray(order.shipments) &&
              (order.shipments as Array<Record<string, unknown>>).some(
                (s) => String(s.status) === "delivered",
              );
            return (
              <li key={itemId} className="flex flex-col gap-2 p-4 text-sm sm:flex-row sm:justify-between">
                <span>
                  {String(item.displayName)} × {Number(item.quantity)}
                </span>
                <div className="flex flex-col items-start gap-2 sm:items-end">
                  <span>
                    €{((Number(item.lineTotalAmount) ?? 0) / 100).toFixed(2)}
                  </span>
                  {canReview ? (
                    <Button variant="link" asChild className="h-auto p-0 text-xs">
                      <Link href={`/account/orders/${orderId}/reviews/${itemId}`}>
                        Write a review
                      </Link>
                    </Button>
                  ) : null}
                </div>
              </li>
            );
          })}
        </ul>
      </Card>

      <p className="mt-4 text-lg font-semibold text-gray-900">
        Subtotal: €{((Number(order.subtotalAmount) ?? Number(order.totalAmount) ?? 0) / 100).toFixed(2)}
        {typeof order.deliveryFeeAmount === "number" && order.deliveryFeeAmount > 0 ? (
          <span className="block text-base font-normal text-gray-600">
            Delivery: €{(Number(order.deliveryFeeAmount) / 100).toFixed(2)}
          </span>
        ) : null}
        <span className="block">Total: €{((Number(order.totalAmount) ?? 0) / 100).toFixed(2)}</span>
      </p>

      {canPay ? (
        <MarketplaceDeliveryQuotePanel
          orderId={orderId}
          subtotalAmount={Number(order.subtotalAmount ?? order.totalAmount ?? 0)}
          shippingCountry={shipping ? String(shipping.country) : "LU"}
          shippingPostalCode={shipping ? String(shipping.postalCode) : ""}
          shippingCity={shipping ? String(shipping.city) : ""}
          initialDeliveryMethod={
            typeof order.deliveryMethod === "string" ? order.deliveryMethod : null
          }
          initialDeliveryFeeAmount={Number(order.deliveryFeeAmount ?? 0)}
        />
      ) : null}

      {canPay ? (
        <div className="mt-6">
          <MarketplaceOrderPayButton orderId={orderId} />
        </div>
      ) : null}

      {order.status === "paid" ? (
        <MarketplaceBuyAgainButton orderId={orderId} />
      ) : null}

      {order.status === "paid" &&
        Array.isArray(order.shipments) &&
        (order.shipments as Array<Record<string, unknown>>).some(
          (s) => String(s.status) === "delivered",
        ) ? (
        <div className="mt-6">
          <Button variant="outline" asChild>
            <Link href={`/account/orders/${orderId}/returns/new`}>Request return</Link>
          </Button>
        </div>
      ) : null}

      <Button variant="link" asChild className="mt-8 h-auto p-0 text-sm">
        <Link href="/account">Back to account</Link>
      </Button>
    </main>
  );
}
