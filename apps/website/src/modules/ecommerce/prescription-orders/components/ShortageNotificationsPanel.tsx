import { useEffect, useState } from "react";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import {
  findNearbyPharmaciesForShortage,
  listOrderShortageNotifications,
  respondToShortageNotification,
  selectNearbyPharmacyCandidate,
  type NearbyPharmacyCandidate,
  type NearbyPharmacyStockLookupResult,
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

async function resolveGeoAnchor(): Promise<{ lat: number; lng: number } | null> {
  if (typeof navigator === "undefined" || !navigator.geolocation) return null;
  return await new Promise((resolve) => {
    navigator.geolocation.getCurrentPosition(
      (pos) =>
        resolve({
          lat: pos.coords.latitude,
          lng: pos.coords.longitude,
        }),
      () => resolve(null),
      { timeout: 8000, maximumAge: 300_000 },
    );
  });
}

function NearbyPharmacyResults({
  notificationId,
  lookup,
  selectingId,
  onSelect,
}: {
  notificationId: string;
  lookup: NearbyPharmacyStockLookupResult;
  selectingId: string | null;
  onSelect: (candidate: NearbyPharmacyCandidate) => void;
}) {
  const hasResults = lookup.allItemsAvailable.length > 0 ||
    lookup.partialItemsAvailable.length > 0;

  if (!hasResults) {
    return (
      <p className="text-sm text-gray-600" data-testid="nearby-pharmacy-empty">
        No nearby Mediloop pharmacies with estimated stock were found within{" "}
        {lookup.searchRadiusKm} km. You can try again later or contact your
        pharmacy.
      </p>
    );
  }

  return (
    <div className="space-y-4" data-testid={`nearby-pharmacy-results-${notificationId}`}>
      <p
        className="text-xs text-gray-600"
        data-testid="nearby-pharmacy-disclaimer"
      >
        Stock availability is estimated and may change. The prescription is not
        transferred until you confirm in a future step.
      </p>

      {lookup.allItemsAvailable.length > 0 ? (
        <section data-testid="nearby-pharmacy-all-items">
          <h4 className="text-sm font-medium text-gray-900 mb-2">
            Pharmacies that may have all items
          </h4>
          <ul className="space-y-2">
            {lookup.allItemsAvailable.map((candidate) => (
              <CandidateRow
                key={candidate.pharmacyTenantId}
                candidate={candidate}
                selected={lookup.selectedCandidatePharmacyTenantId ===
                  candidate.pharmacyTenantId}
                selecting={selectingId === candidate.pharmacyTenantId}
                onSelect={() => onSelect(candidate)}
              />
            ))}
          </ul>
        </section>
      ) : null}

      {lookup.partialItemsAvailable.length > 0 ? (
        <section data-testid="nearby-pharmacy-partial-items">
          <h4 className="text-sm font-medium text-gray-900 mb-2">
            Pharmacies with partial availability
          </h4>
          <ul className="space-y-2">
            {lookup.partialItemsAvailable.map((candidate) => (
              <CandidateRow
                key={candidate.pharmacyTenantId}
                candidate={candidate}
                selected={lookup.selectedCandidatePharmacyTenantId ===
                  candidate.pharmacyTenantId}
                selecting={selectingId === candidate.pharmacyTenantId}
                onSelect={() => onSelect(candidate)}
              />
            ))}
          </ul>
        </section>
      ) : null}
    </div>
  );
}

function CandidateRow({
  candidate,
  selected,
  selecting,
  onSelect,
}: {
  candidate: NearbyPharmacyCandidate;
  selected: boolean;
  selecting: boolean;
  onSelect: () => void;
}) {
  return (
    <li className="rounded-md border border-gray-200 bg-white p-3 flex flex-wrap items-start justify-between gap-2">
      <div>
        <p className="font-medium text-gray-900">{candidate.pharmacyName}</p>
        <p className="text-sm text-gray-600">
          {candidate.distanceKm} km · {candidate.availableItemCount} of{" "}
          {candidate.totalItemCount} items estimated available
        </p>
        {candidate.addressSummary ? (
          <p className="text-xs text-gray-500 mt-1">{candidate.addressSummary}</p>
        ) : null}
      </div>
      <Button
        size="sm"
        variant={selected ? "default" : "outline"}
        disabled={selecting || selected}
        onClick={onSelect}
        data-testid={`select-candidate-${candidate.pharmacyTenantId}`}
      >
        {selected ? "Preferred pharmacy saved" : "Select this pharmacy"}
      </Button>
    </li>
  );
}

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
  const [lookupByNotification, setLookupByNotification] = useState<
    Record<string, NearbyPharmacyStockLookupResult>
  >({});
  const [lookupLoadingId, setLookupLoadingId] = useState<string | null>(null);
  const [selectingId, setSelectingId] = useState<string | null>(null);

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

  async function findNearby(notificationId: string) {
    setLookupLoadingId(notificationId);
    setError(null);
    try {
      const anchor = await resolveGeoAnchor();
      const result = await findNearbyPharmaciesForShortage(notificationId, {
        includePartial: true,
        anchorLat: anchor?.lat,
        anchorLng: anchor?.lng,
      });
      setLookupByNotification((prev) => ({
        ...prev,
        [notificationId]: result,
      }));
    } catch (e) {
      setError(
        e instanceof Error ? e.message : "Could not search nearby pharmacies.",
      );
    } finally {
      setLookupLoadingId(null);
    }
  }

  async function selectCandidate(
    notificationId: string,
    candidate: NearbyPharmacyCandidate,
  ) {
    setSelectingId(candidate.pharmacyTenantId);
    setError(null);
    try {
      const anchor = await resolveGeoAnchor();
      await selectNearbyPharmacyCandidate(
        notificationId,
        candidate.pharmacyTenantId,
        {
          includePartial: true,
          anchorLat: anchor?.lat,
          anchorLng: anchor?.lng,
        },
      );
      setLookupByNotification((prev) => {
        const current = prev[notificationId];
        if (!current) return prev;
        return {
          ...prev,
          [notificationId]: {
            ...current,
            selectedCandidatePharmacyTenantId: candidate.pharmacyTenantId,
          },
        };
      });
    } catch (e) {
      setError(
        e instanceof Error ? e.message : "Could not save pharmacy preference.",
      );
    } finally {
      setSelectingId(null);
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
              <div className="space-y-3 pt-1">
                <Button
                  size="sm"
                  variant="outline"
                  disabled={lookupLoadingId === n.id}
                  onClick={() => void findNearby(n.id)}
                  data-testid="find-nearby-pharmacies-button"
                >
                  {lookupLoadingId === n.id
                    ? "Searching…"
                    : "Find nearby pharmacies"}
                </Button>

                {lookupByNotification[n.id] ? (
                  <NearbyPharmacyResults
                    notificationId={n.id}
                    lookup={lookupByNotification[n.id]}
                    selectingId={selectingId}
                    onSelect={(candidate) =>
                      void selectCandidate(n.id, candidate)}
                  />
                ) : (
                  <p className="text-xs text-gray-600">
                    Search Mediloop pharmacies near you that may stock the
                    missing item. No transfer starts until you confirm later.
                  </p>
                )}
              </div>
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
