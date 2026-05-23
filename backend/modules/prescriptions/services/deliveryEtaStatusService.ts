/**
 * Compare estimated arrival vs SLA promisedBy for ETA status (traffic-independent).
 */

import type { DeliveryEtaStatus } from "../types/deliveryRouting.ts";

/** Minutes before promisedBy when ETA is considered at-risk. */
export const ETA_AT_RISK_BUFFER_MS = 15 * 60 * 1000;

export function computeEtaVsPromisedStatus(input: {
  estimatedArrivalAt: string | null;
  promisedBy: string | null;
  now?: number;
}): DeliveryEtaStatus {
  if (!input.estimatedArrivalAt || !input.promisedBy) return "unavailable";

  const eta = Date.parse(input.estimatedArrivalAt);
  const promised = Date.parse(input.promisedBy);
  if (!Number.isFinite(eta) || !Number.isFinite(promised)) {
    return "unavailable";
  }

  if (eta > promised) return "breached";

  if (promised - eta <= ETA_AT_RISK_BUFFER_MS) return "at_risk";

  return "on_track";
}

export function formatEtaLabel(
  remainingDurationSeconds: number | null,
  etaConfidence: "estimated" | "unavailable",
): string | null {
  if (etaConfidence === "unavailable" || remainingDurationSeconds == null) {
    return "ETA not available yet";
  }
  const minutes = Math.max(1, Math.round(remainingDurationSeconds / 60));
  return `Courier arriving in approximately ${minutes} minute${
    minutes === 1 ? "" : "s"
  }`;
}

export function formatEstimatedArrivalLabel(
  estimatedArrivalAt: string | null,
  etaConfidence: "estimated" | "unavailable",
): string | null {
  if (etaConfidence === "unavailable" || !estimatedArrivalAt) {
    return null;
  }
  try {
    return `Estimated arrival: ${
      new Date(estimatedArrivalAt).toLocaleString("en-GB", {
        hour: "2-digit",
        minute: "2-digit",
        day: "numeric",
        month: "short",
      })
    }`;
  } catch {
    return null;
  }
}

export function remainingSecondsFromArrival(
  estimatedArrivalAt: string | null,
  now?: number,
): number | null {
  if (!estimatedArrivalAt) return null;
  const eta = Date.parse(estimatedArrivalAt);
  if (!Number.isFinite(eta)) return null;
  const t = now ?? Date.now();
  return Math.max(0, Math.round((eta - t) / 1000));
}
