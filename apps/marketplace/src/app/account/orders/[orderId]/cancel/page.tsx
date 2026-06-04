import Link from "next/link";

type PageProps = { params: Promise<{ orderId: string }> };

export default async function MarketplaceOrderCancelPage({ params }: PageProps) {
  const { orderId } = await params;

  return (
    <main className="mx-auto max-w-2xl px-6 py-10">
      <h1 className="text-2xl font-semibold text-gray-900">Payment cancelled</h1>
      <p className="mt-3 text-sm text-gray-600">
        You can return to your order and try again when ready.
      </p>
      <Link
        href={`/account/orders/${orderId}`}
        className="mt-6 inline-block rounded-lg bg-ml-teal-600 px-4 py-2 text-sm font-medium text-white"
      >
        Back to order
      </Link>
    </main>
  );
}
