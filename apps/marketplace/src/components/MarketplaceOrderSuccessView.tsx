"use client";

import Link from "next/link";
import { useEffect, useState } from "react";

type OrderStatus = {
  status: string;
  paymentStatus: string;
};

type Props = {
  orderId: string;
};

export function MarketplaceOrderSuccessView({ orderId }: Props) {
  const [order, setOrder] = useState<OrderStatus | null>(null);
  const [loading, setLoading] = useState(true);
  const [pollCount, setPollCount] = useState(0);

  useEffect(() => {
    let cancelled = false;
    let timer: ReturnType<typeof setTimeout> | undefined;

    async function load() {
      try {
        const res = await fetch(
          `/api/marketplace/orders/${encodeURIComponent(orderId)}`,
          { cache: "no-store" },
        );
        if (!res.ok) {
          if (!cancelled) setOrder(null);
          return;
        }
        const data = (await res.json()) as Record<string, unknown>;
        const row = data.order as Record<string, unknown> | undefined;
        if (!row || cancelled) return;
        const next: OrderStatus = {
          status: String(row.status),
          paymentStatus: String(row.paymentStatus),
        };
        setOrder(next);

        const awaiting = next.status === "awaiting_payment" &&
          next.paymentStatus === "pending";
        if (awaiting && pollCount < 10) {
          timer = setTimeout(() => {
            setPollCount((n) => n + 1);
          }, 2000);
        }
      } finally {
        if (!cancelled) setLoading(false);
      }
    }

    load();

    return () => {
      cancelled = true;
      if (timer) clearTimeout(timer);
    };
  }, [orderId, pollCount]);

  const isPaid = order?.status === "paid" && order?.paymentStatus === "paid";
  const isPending = order?.status === "awaiting_payment";

  return (
    <main className="mx-auto max-w-2xl px-6 py-10">
      <h1 className="text-2xl font-semibold text-gray-900">
        {isPaid ? "Payment confirmed" : "Payment submitted"}
      </h1>

      {loading ? (
        <p className="mt-3 text-sm text-gray-600">Checking order status…</p>
      ) : !order ? (
        <p className="mt-3 text-sm text-gray-600">
          We could not load your order. It may still be processing.
        </p>
      ) : isPaid ? (
        <p className="mt-3 text-sm text-gray-600">
          Your marketplace order is paid. Reference: {orderId.slice(0, 8)}…
        </p>
      ) : isPending ? (
        <p className="mt-3 text-sm text-gray-600">
          Payment confirmation is pending. This page refreshes automatically while
          we wait for Stripe — do not rely on the redirect alone.
        </p>
      ) : (
        <p className="mt-3 text-sm text-gray-600">
          Order status: {order.status} · payment: {order.paymentStatus}
        </p>
      )}

      <Link
        href={`/account/orders/${orderId}`}
        className="mt-6 inline-block text-sm text-ml-teal-700 underline"
      >
        View order
      </Link>
    </main>
  );
}
