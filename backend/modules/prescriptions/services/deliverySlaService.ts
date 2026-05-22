/**
 * SLA promised-by computation and status for delivery operational views.
 */

import type {
  DeliveryServiceLevel,
  DeliverySlaStatus,
} from "../types/deliveryGovernance.ts";
import type { DeliveryStatus } from "../types/statuses.ts";

const EXPRESS_MS = 4 * 60 * 60 * 1000;
const STANDARD_MS = 24 * 60 * 60 * 1000;
const AT_RISK_RATIO = 0.75;

export function computePromisedBy(
  serviceLevel: DeliveryServiceLevel | null,
  anchorAt: string,
  scheduledAt?: string | null,
): string | null {
  if (!serviceLevel) return null;
  const anchor = Date.parse(anchorAt);
  if (!Number.isFinite(anchor)) return null;

  switch (serviceLevel) {
    case "express_4h":
      return new Date(anchor + EXPRESS_MS).toISOString();
    case "standard_24h":
      return new Date(anchor + STANDARD_MS).toISOString();
    case "same_day": {
      const end = new Date(anchor);
      end.setUTCHours(23, 59, 59, 999);
      return end.toISOString();
    }
    case "scheduled":
      if (scheduledAt && Number.isFinite(Date.parse(scheduledAt))) {
        return new Date(scheduledAt).toISOString();
      }
      return new Date(anchor + STANDARD_MS).toISOString();
    default:
      return null;
  }
}

export function computeSlaStatus(input: {
  promisedBy: string | null;
  deliveryStatus: DeliveryStatus;
  deliveredAt: string | null;
  now?: number;
}): DeliverySlaStatus | null {
  if (!input.promisedBy) return null;
  const promised = Date.parse(input.promisedBy);
  if (!Number.isFinite(promised)) return null;

  const now = input.now ?? Date.now();
  const terminal = ["delivered", "failed", "returned_to_pharmacy"].includes(
    input.deliveryStatus,
  );

  if (terminal) {
    const doneAt = input.deliveredAt
      ? Date.parse(input.deliveredAt)
      : now;
    return doneAt <= promised ? "on_track" : "breached";
  }

  if (now > promised) return "breached";

  const windowStart = promised - STANDARD_MS;
  const totalWindow = promised - windowStart;
  if (totalWindow > 0) {
    const elapsed = now - windowStart;
    if (elapsed / totalWindow >= AT_RISK_RATIO) return "at_risk";
  }

  return "on_track";
}

export function defaultServiceLevelFromMetadata(
  metadata: Record<string, unknown>,
): DeliveryServiceLevel {
  const raw = metadata.serviceLevel ?? metadata.deliveryServiceLevel;
  if (
    raw === "express_4h" ||
    raw === "same_day" ||
    raw === "standard_24h" ||
    raw === "scheduled"
  ) {
    return raw;
  }
  return "standard_24h";
}
