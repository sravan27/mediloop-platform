"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";

type ReturnItem = {
  id: string;
  displayName: string;
  quantity: number;
};

type Props = {
  orderId: string;
  items: ReturnItem[];
};

export function MarketplaceReturnRequestForm({ orderId, items }: Props) {
  const router = useRouter();
  const [reason, setReason] = useState("");
  const [customerMessage, setCustomerMessage] = useState("");
  const [selectedItemId, setSelectedItemId] = useState(items[0]?.id ?? "");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (!selectedItemId || !reason.trim()) {
      setError("Please select an item and provide a reason.");
      return;
    }

    setLoading(true);
    setError(null);
    try {
      const res = await fetch(
        `/api/marketplace/orders/${encodeURIComponent(orderId)}/returns`,
        {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            reason: reason.trim(),
            customerMessage: customerMessage.trim() || undefined,
            items: [{
              orderItemId: selectedItemId,
              quantity: 1,
              reason: reason.trim(),
            }],
          }),
        },
      );
      const data = (await res.json().catch(() => ({}))) as Record<string, unknown>;
      if (!res.ok) {
        setError(typeof data.error === "string" ? data.error : "Return request failed");
        return;
      }
      const returns = data.returnRequests as Array<{ id: string }> | undefined;
      const returnId = returns?.[0]?.id;
      if (returnId) {
        router.push(`/account/returns/${returnId}`);
        return;
      }
      router.push("/account/returns");
    } catch {
      setError("Return request failed");
    } finally {
      setLoading(false);
    }
  }

  if (!items.length) {
    return (
      <p className="text-sm text-gray-600">No eligible items for return on this order.</p>
    );
  }

  return (
    <form onSubmit={handleSubmit} className="mt-6 space-y-4">
      <div>
        <label htmlFor="return-item" className="block text-sm font-medium text-gray-700">
          Item
        </label>
        <select
          id="return-item"
          value={selectedItemId}
          onChange={(e) => setSelectedItemId(e.target.value)}
          className="mt-1 w-full rounded-lg border border-gray-300 px-3 py-2 text-sm"
        >
          {items.map((item) => (
            <option key={item.id} value={item.id}>
              {item.displayName} × {item.quantity}
            </option>
          ))}
        </select>
      </div>

      <div>
        <label htmlFor="return-reason" className="block text-sm font-medium text-gray-700">
          Reason
        </label>
        <input
          id="return-reason"
          type="text"
          value={reason}
          onChange={(e) => setReason(e.target.value)}
          placeholder="e.g. damaged, wrong item, changed mind"
          className="mt-1 w-full rounded-lg border border-gray-300 px-3 py-2 text-sm"
          required
        />
      </div>

      <div>
        <label htmlFor="return-message" className="block text-sm font-medium text-gray-700">
          Message (optional)
        </label>
        <textarea
          id="return-message"
          value={customerMessage}
          onChange={(e) => setCustomerMessage(e.target.value)}
          rows={3}
          className="mt-1 w-full rounded-lg border border-gray-300 px-3 py-2 text-sm"
        />
      </div>

      <button
        type="submit"
        disabled={loading}
        className="rounded-lg bg-ml-teal-600 px-4 py-2 text-sm font-medium text-white disabled:opacity-50"
      >
        {loading ? "Submitting…" : "Submit return request"}
      </button>

      {error ? <p className="text-sm text-red-600">{error}</p> : null}
    </form>
  );
}
