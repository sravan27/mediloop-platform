/**
 * Frontend PR 2 — pure timeline builder for `ApiOrderStatus`.
 *
 * Separates the "given a status snapshot, what timeline should we
 * show?" logic from the component that renders it, so we can unit
 * test the state machine without React.
 *
 * Stages
 * ----------------------------------------------------------------------
 *   1. created                       — order opened, items being assembled
 *   2. awaiting_payment              — patient owes
 *   3. paid                          — payment cleared
 *   4. preparing / packaged          — pharmacy is packing
 *   5. out_for_delivery              — courier picked up
 *   6. delivered                     — done
 *
 * `cancelled` and `partially_delivered` are handled as "failed" /
 * "failed-ish" markers on the relevant stage.
 */

import type {
  ApiOrderStatus,
  PharmacyOrderStatus,
} from "@/services/ordersApi";
import type { TimelineStep, TimelineStepState } from "@/components/prescriptions/StatusTimeline";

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
  /** Status values that count this stage as `done`. */
  match: PharmacyOrderStatus[];
  /** Field on the status payload that, when set, is shown next to
   *  the stage as a friendly timestamp.            */
  timestampField?: keyof ApiOrderStatus;
}

const STAGES: StageDef[] = [
  {
    id: "created",
    label: "Order opened",
    match: STAGE_ORDER, // any non-cancelled status implies created
    timestampField: "createdAt",
  },
  {
    id: "awaiting_payment",
    label: "Awaiting payment",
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
    label: "Preparing your order",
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

/**
 * Compute the per-stage state for a given order snapshot.
 *
 * Rules:
 *   - cancelled → every stage from "awaiting_payment" downward is
 *     marked `failed`; created stays `done` (the order did exist).
 *   - partially_delivered → "delivered" stage rendered as `failed`
 *     to flag the discrepancy, prior stages stay `done`.
 *   - happy path → all stages whose `match` array includes the
 *     current status are `done`; the FIRST non-matching stage is
 *     `current` (so the UI shows where progress is right now); the
 *     rest stay `pending`.
 */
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
