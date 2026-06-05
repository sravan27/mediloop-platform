"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";

type Props = {
  returnId: string;
};

export function MarketplaceReturnCancelButton({ returnId }: Props) {
  const router = useRouter();
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function handleCancel() {
    setLoading(true);
    setError(null);
    try {
      const res = await fetch(
        `/api/marketplace/returns/${encodeURIComponent(returnId)}/cancel`,
        { method: "POST" },
      );
      const data = (await res.json().catch(() => ({}))) as Record<string, unknown>;
      if (!res.ok) {
        setError(typeof data.error === "string" ? data.error : "Cancel failed");
        return;
      }
      router.refresh();
    } catch {
      setError("Cancel failed");
    } finally {
      setLoading(false);
    }
  }

  return (
    <div>
      <button
        type="button"
        onClick={handleCancel}
        disabled={loading}
        className="rounded-lg border border-gray-300 px-4 py-2 text-sm text-gray-700 disabled:opacity-50"
      >
        {loading ? "Cancelling…" : "Cancel return request"}
      </button>
      {error ? <p className="mt-2 text-sm text-red-600">{error}</p> : null}
    </div>
  );
}
