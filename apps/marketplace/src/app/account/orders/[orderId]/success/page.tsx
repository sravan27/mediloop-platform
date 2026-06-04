import Link from "next/link";

type PageProps = { params: Promise<{ orderId: string }> };

export default async function MarketplaceOrderSuccessPage({ params }: PageProps) {
  const { orderId } = await params;

  return (
    <main className="mx-auto max-w-2xl px-6 py-10">
      <h1 className="text-2xl font-semibold text-gray-900">Payment submitted</h1>
      <p className="mt-3 text-sm text-gray-600">
        Thank you. If payment succeeded, your order will update shortly once confirmed by our
        payment provider. Order reference: {orderId.slice(0, 8)}…
      </p>
      <Link
        href={`/account/orders/${orderId}`}
        className="mt-6 inline-block text-sm text-ml-teal-700 underline"
      >
        View order
      </Link>
    </main>
  );
}
