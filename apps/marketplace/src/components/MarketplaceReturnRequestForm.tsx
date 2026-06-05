"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import {
  Alert,
  AlertDescription,
  Button,
  Input,
  Label,
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
  Stack,
  Textarea,
} from "@mediloop/ui";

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
    <form onSubmit={handleSubmit} className="mt-6">
      <Stack gap={4}>
        <div className="space-y-2">
          <Label htmlFor="return-item">Item</Label>
          <Select value={selectedItemId} onValueChange={setSelectedItemId}>
            <SelectTrigger id="return-item" className="w-full">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              {items.map((item) => (
                <SelectItem key={item.id} value={item.id}>
                  {item.displayName} × {item.quantity}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>

        <div className="space-y-2">
          <Label htmlFor="return-reason">Reason</Label>
          <Input
            id="return-reason"
            type="text"
            value={reason}
            onChange={(e) => setReason(e.target.value)}
            placeholder="e.g. damaged, wrong item, changed mind"
            required
          />
        </div>

        <div className="space-y-2">
          <Label htmlFor="return-message">Message (optional)</Label>
          <Textarea
            id="return-message"
            value={customerMessage}
            onChange={(e) => setCustomerMessage(e.target.value)}
            rows={3}
          />
        </div>

        <Button type="submit" disabled={loading}>
          {loading ? "Submitting…" : "Submit return request"}
        </Button>

        {error ? (
          <Alert variant="error">
            <AlertDescription>{error}</AlertDescription>
          </Alert>
        ) : null}
      </Stack>
    </form>
  );
}
