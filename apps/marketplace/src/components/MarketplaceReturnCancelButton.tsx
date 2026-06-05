"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { Alert, AlertDescription, Button } from "@mediloop/ui";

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
      <Button
        type="button"
        variant="outline"
        onClick={handleCancel}
        disabled={loading}
      >
        {loading ? "Cancelling…" : "Cancel return request"}
      </Button>
      {error ? (
        <Alert variant="error" className="mt-2">
          <AlertDescription>{error}</AlertDescription>
        </Alert>
      ) : null}
    </div>
  );
}
