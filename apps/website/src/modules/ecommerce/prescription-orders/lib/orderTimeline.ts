import type { ApiOrderStatus, PharmacyOrderStatus } from "../api/prescriptionOrdersApi.ts";
import type { TimelineStep, TimelineStepState } from "../components/StatusTimeline.tsx";

const STAGE_ORDER: PharmacyOrderStatus[] = [
  "draft",
  "awaiting_patient_confirmation",
  "awaiting_payment",
  "paid",
  "preparing",
  "packaged",
  "ready_for_pickup",
  "out_for_delivery",
  "delivered",
];

interface StageDef {
  id: string;
  label: string;
  match: PharmacyOrderStatus[];
  timestampField?: keyof ApiOrderStatus;
}

const STAGES: StageDef[] = [
  {
    id: "created",
    label: "Prescription received by pharmacy",
    match: STAGE_ORDER,
    timestampField: "createdAt",
  },
  {
    id: "awaiting_payment",
    label: "Payment requested by pharmacy",
    match: [
      "awaiting_payment",
      "paid",
      "preparing",
      "packaged",
      "ready_for_pickup",
      "out_for_delivery",
      "delivered",
      "partially_delivered",
    ],
    timestampField: "lockedForPaymentAt",
  },
  {
    id: "paid",
    label: "Payment received",
    match: [
      "paid",
      "preparing",
      "packaged",
      "ready_for_pickup",
      "out_for_delivery",
      "delivered",
      "partially_delivered",
    ],
    timestampField: "paidAt",
  },
  {
    id: "preparing",
    label: "Awaiting pharmacy fulfilment",
    match: [
      "preparing",
      "packaged",
      "ready_for_pickup",
      "out_for_delivery",
      "delivered",
      "partially_delivered",
    ],
  },
  {
    id: "out_for_delivery",
    label: "Out for delivery",
    match: ["out_for_delivery", "delivered", "partially_delivered"],
  },
  {
    id: "delivered",
    label: "Delivered",
    match: ["delivered", "partially_delivered"],
  },
];

function formatTs(iso: string | null | undefined): string | undefined {
  if (!iso) return undefined;
  try {
    return new Date(iso).toLocaleString();
  } catch {
    return iso;
  }
}

export function buildOrderTimeline(order: ApiOrderStatus): TimelineStep[] {
  if (order.status === "cancelled") {
    return STAGES.map((s, idx) => ({
      id: s.id,
      label: s.label,
      state: idx === 0 ? "done" : ("failed" as TimelineStepState),
      timestamp: s.id === "created" ? formatTs(order.createdAt) : undefined,
      description: idx === 0
        ? undefined
        : order.cancellationReason ?? "Order cancelled.",
    }));
  }

  return STAGES.map((s) => {
    const matched = s.match.includes(order.status);
    const partial = order.status === "partially_delivered" &&
      s.id === "delivered";
    const state: TimelineStepState = partial
      ? "failed"
      : matched
      ? "done"
      : "pending";
    const ts = s.timestampField
      ? formatTs(order[s.timestampField] as string | null | undefined)
      : undefined;
    return {
      id: s.id,
      label: s.label,
      state,
      timestamp: ts,
      description: partial
        ? order.partialOrderReason ?? "Partial delivery."
        : undefined,
    };
  }).map((step, idx, arr) => {
    if (step.state !== "pending") return step;
    const firstPendingIdx = arr.findIndex((s) => s.state === "pending");
    return idx === firstPendingIdx ? { ...step, state: "current" } : step;
  });
}

export function shouldPollOrderStatus(status: PharmacyOrderStatus): boolean {
  return status === "awaiting_payment" || status === "out_for_delivery";
}
