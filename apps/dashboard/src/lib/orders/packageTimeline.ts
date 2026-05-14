/**
 * Frontend PR 2 — pure timeline builder for the package + delivery
 * pair returned by `GET /api/pharmacy/packages/:packageId`.
 *
 * Privacy contract
 * ----------------------------------------------------------------------
 * The package + delivery view must NOT surface medication names,
 * prescription details, diagnoses, addresses, or any other medical
 * data. This builder only consumes status enums + timestamps from the
 * backend payload — never the free-form `metadata` object that
 * either side may attach. The leakage-prevention unit test pins this
 * invariant.
 */

import type {
  ApiDelivery,
  ApiPackage,
  ApiPharmacyPackageView,
  DeliveryStatus,
  PackageStatus,
} from "@/services/ordersApi";
import type {
  TimelineStep,
  TimelineStepState,
} from "@/components/prescriptions/StatusTimeline";

function formatTs(iso: string | null | undefined): string | undefined {
  if (!iso) return undefined;
  try {
    return new Date(iso).toLocaleString();
  } catch {
    return iso;
  }
}

interface PackageStageDef {
  id: string;
  label: string;
  match: PackageStatus[];
  timestampOn?: (pkg: ApiPackage) => string | null | undefined;
}

const PACKAGE_STAGES: PackageStageDef[] = [
  {
    id: "package_created",
    label: "Package created",
    match: ["created", "items_verified", "sealed", "picked_up", "delivered"],
    timestampOn: (p) => p.createdAt,
  },
  {
    id: "package_sealed",
    label: "Package sealed",
    match: ["sealed", "picked_up", "delivered"],
    timestampOn: (p) => p.sealedAt,
  },
];

interface DeliveryStageDef {
  id: string;
  label: string;
  match: DeliveryStatus[];
  timestampOn?: (d: ApiDelivery) => string | null | undefined;
}

const DELIVERY_STAGES: DeliveryStageDef[] = [
  {
    id: "delivery_assigned",
    label: "Carrier assigned",
    match: ["assigned", "picked_up", "in_transit", "delivered"],
  },
  {
    id: "delivery_picked_up",
    label: "Picked up by carrier",
    match: ["picked_up", "in_transit", "delivered"],
    timestampOn: (d) => d.pickedUpAt,
  },
  {
    id: "delivery_in_transit",
    label: "In transit",
    match: ["in_transit", "delivered"],
  },
  {
    id: "delivery_delivered",
    label: "Delivered",
    match: ["delivered"],
    timestampOn: (d) => d.deliveredAt,
  },
];

export function buildPackageTimeline(
  view: ApiPharmacyPackageView,
): TimelineStep[] {
  const pkg = view.package;
  const delivery = view.delivery;

  // Failed delivery short-circuit: anything beyond pick-up is marked
  // failed; the descriptor surfaces ONLY the failure reason enum, not
  // any address / contact / medical info.
  if (delivery?.status === "failed") {
    return [
      ...PACKAGE_STAGES.map<TimelineStep>((s) => ({
        id: s.id,
        label: s.label,
        state: s.match.includes(pkg.status)
          ? ("done" as TimelineStepState)
          : ("pending" as TimelineStepState),
        timestamp: formatTs(s.timestampOn?.(pkg)),
      })),
      {
        id: "delivery_failed",
        label: "Delivery failed",
        state: "failed",
        timestamp: formatTs(delivery.failedAt),
        description: delivery.failureReason ?? undefined,
      },
    ];
  }

  if (pkg.status === "returned") {
    return [
      {
        id: "package_returned",
        label: "Package returned to pharmacy",
        state: "failed",
        timestamp: formatTs(pkg.updatedAt),
      },
    ];
  }

  const packageSteps: TimelineStep[] = PACKAGE_STAGES.map((s) => ({
    id: s.id,
    label: s.label,
    state: s.match.includes(pkg.status)
      ? ("done" as TimelineStepState)
      : ("pending" as TimelineStepState),
    timestamp: formatTs(s.timestampOn?.(pkg)),
  }));

  const deliverySteps: TimelineStep[] = delivery
    ? DELIVERY_STAGES.map((s) => ({
        id: s.id,
        label: s.label,
        state: s.match.includes(delivery.status)
          ? ("done" as TimelineStepState)
          : ("pending" as TimelineStepState),
        timestamp: formatTs(s.timestampOn?.(delivery)),
      }))
    : [
        {
          id: "delivery_pending",
          label: "Carrier not yet assigned",
          state: "pending",
        },
      ];

  // Mark the first pending step as `current` so the UI has a clear
  // "you are here" marker even when no in-flight timestamp is set.
  const merged = [...packageSteps, ...deliverySteps];
  const firstPendingIdx = merged.findIndex((s) => s.state === "pending");
  if (firstPendingIdx >= 0) {
    merged[firstPendingIdx] = {
      ...merged[firstPendingIdx],
      state: "current",
    };
  }
  return merged;
}
