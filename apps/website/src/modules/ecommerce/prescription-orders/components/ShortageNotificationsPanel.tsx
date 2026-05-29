import { useEffect, useState } from "react";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import {
  listOrderShortageNotifications,
  respondToShortageNotification,
  type PatientShortageChoice,
  type PatientShortageNotificationView,
} from "../api/prescriptionOrdersApi.ts";

const REASON_COPY: Record<string, string> = {
  out_of_stock: "This item is temporarily out of stock at your pharmacy.",
  partial_stock: "Your pharmacy can only prepare part of the requested quantity.",
  under_order: "Your pharmacy has ordered this item and expects restock soon.",
  discontinued: "This product is discontinued or no longer supplied.",
  unavailable: "This item is currently unavailable at your pharmacy.",
  generic_available: "A generic alternative may be available.",
};

const CHOICE_LABELS: Record<PatientShortageChoice, string> = {
  wait_for_restock: "I can wait",
  accept_generic: "I accept the generic alternative",
  request_other_pharmacy: "I want another pharmacy option",
  cancel_item: "I no longer want this item",
};

export function ShortageNotificationsPanel({
  orderId,
}: {
  orderId: string;
}) {
  const [items, setItems] = useState<PatientShortageNotificationView[]>([]);
  const [loaded, setLoaded] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [respondingId, setRespondingId] = useState<string | null>(null);

  useEffect(() => {
    void load();
  }, [orderId]);

  async function load() {
    setLoading(true);
    setError(null);
    try {
      const rows = await listOrderShortageNotifications(orderId);
      setItems(rows);
      setLoaded(true);
    } catch (e) {
      setError(e instanceof Error ? e.message : "Could not load updates.");
    } finally {
      setLoading(false);
    }
  }

  async function respond(
    notificationId: string,
    choice: PatientShortageChoice,
  ) {
    setRespondingId(notificationId);
    setError(null);
    try {
      const updated = await respondToShortageNotification(
        notificationId,
        choice,
      );
      setItems((prev) =>
        prev.map((n) => (n.id === notificationId ? { ...n, ...updated } : n))
      );
    } catch (e) {
      setError(e instanceof Error ? e.message : "Could not save your choice.");
    } finally {
      setRespondingId(null);
    }
  }

  if (loading && !loaded) {
    return (
      <Card data-testid="shortage-notifications-panel">
        <CardContent className="py-6 text-sm text-gray-600">
          Loading pharmacy updates…
        </CardContent>
      </Card>
    );
  }

  if (items.length === 0) {
    return (
      <Card data-testid="shortage-notifications-panel">
        <CardContent className="py-4 text-sm text-gray-600">
          No pharmacy fulfilment updates for this order.
        </CardContent>
      </Card>
    );
  }

  return (
    <Card data-testid="shortage-notifications-panel">
      <CardHeader>
        <CardTitle className="text-base">Pharmacy fulfilment update</CardTitle>
        <p className="text-sm text-gray-600">
          Your pharmacy cannot fully prepare one or more items yet. Please
          review your options below.
        </p>
      </CardHeader>
      <CardContent className="space-y-6">
        {items.map((n) => (
          <div
            key={n.id}
            className="rounded-lg border border-amber-100 bg-amber-50/50 p-4 space-y-3"
            data-testid={`shortage-notification-${n.id}`}
          >
            <div>
              <p className="font-medium text-gray-900">{n.medicationName}</p>
              <p className="text-sm text-gray-700 mt-1">
                {REASON_COPY[n.reason] ?? "Your pharmacy sent an update."}
              </p>
              {n.expectedRestockDate ? (
                <p className="text-sm text-gray-600 mt-1">
                  Expected restock: {n.expectedRestockDate}
                </p>
              ) : null}
              {n.pharmacistMessage ? (
                <p className="text-sm text-gray-600 mt-2 italic">
                  {n.pharmacistMessage}
                </p>
              ) : null}
            </div>

            {n.status === "sent" && n.patientChoiceRequested ? (
              <div className="flex flex-wrap gap-2">
                {(Object.keys(CHOICE_LABELS) as PatientShortageChoice[]).map(
                  (choice) => (
                    <Button
                      key={choice}
                      size="sm"
                      variant={choice === "request_other_pharmacy"
                        ? "outline"
                        : "secondary"}
                      disabled={respondingId === n.id}
                      onClick={() => void respond(n.id, choice)}
                    >
                      {CHOICE_LABELS[choice]}
                    </Button>
                  ),
                )}
              </div>
            ) : (
              <p className="text-sm text-gray-600">
                Your choice:{" "}
                {n.patientChoice
                  ? CHOICE_LABELS[n.patientChoice]
                  : "Recorded"}
              </p>
            )}

            {n.patientChoice === "request_other_pharmacy" &&
                n.status === "acknowledged" ? (
              <p
                className="text-xs text-gray-600"
                data-testid="other-pharmacy-future-note"
              >
                Mediloop will help you find another pharmacy in a future update.
                No transfer has been started yet.
              </p>
            ) : null}
          </div>
        ))}

        {error ? (
          <p className="text-sm text-red-600" role="alert">{error}</p>
        ) : null}
      </CardContent>
    </Card>
  );
}
