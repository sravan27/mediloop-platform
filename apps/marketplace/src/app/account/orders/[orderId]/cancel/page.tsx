import Link from "next/link";
import { Button } from "@mediloop/ui";

type PageProps = { params: Promise<{ orderId: string }> };

export default async function MarketplaceOrderCancelPage({ params }: PageProps) {
  const { orderId } = await params;

  return (
    <main className="mx-auto max-w-2xl px-6 py-10">
      <h1 className="text-2xl font-semibold text-gray-900">Payment cancelled</h1>
      <p className="mt-3 text-sm text-gray-600">
        You can return to your order and try again when ready.
      </p>
      <Button asChild className="mt-6">
        <Link href={`/account/orders/${orderId}`}>Back to order</Link>
      </Button>
    </main>
  );
}
