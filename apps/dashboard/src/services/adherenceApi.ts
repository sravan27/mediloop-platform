/**
 * Frontend PR 3 — typed read-only client for the adherence model.
 *
 *   GET /api/adherence/plans/:planId/latest
 *   GET /api/adherence/plans/:planId/snapshots
 *
 * Wire types mirror `AdherenceSnapshot` + `AdherenceComponentsJson`
 * from `backend/modules/adherence/types/index.ts`. Keep them in
 * lock-step with the backend source.
 *
 * Privacy contract reminder: the page that renders these shapes
 * MUST go through `lib/adherence/adherenceCopy.ts` for any
 * user-facing wording. Never invent labels here.
 */

import { buildAuthHeaders, MEDILOOP_API_BASE } from "@/lib/activeContext";
import { PrescriptionsApiError } from "@/services/prescriptionsApi";

export type AdherenceRiskLevel = "green" | "orange" | "red" | "unscored";

export type AdherenceComponentKey =
  | "timing"
  | "completion"
  | "dose_confirmation"
  | "clinical_signal";

export type AdherenceTriggerEvent =
  | "delivery.completed"
  | "refill.fulfilled"
  | "sweep"
  | "manual";

export type AdherenceUnscoredReason =
  | "prn_medication"
  | "no_completed_cycle"
  | "missing_consumption_inputs"
  | "plan_inactive";

export interface AdherenceComponentsJson {
  componentsPresent: AdherenceComponentKey[];
  components: {
    timing?: {
      expectedDaysSupply: number;
      actualDaysBetweenRefills: number;
      ratio: number;
      rawScore: number;
      normalisedScore: number;
      classification:
        | "normal"
        | "possible_underuse"
        | "high_adherence_risk"
        | "possible_early_overuse"
        | "significant_anomaly";
    };
    completion?: {
      completedRefills: number;
      expectedRefills: number;
      rawScore: number;
      normalisedScore: number;
    };
    dose_confirmation?: {
      confirmedDoses: number;
      expectedDoses: number;
      rawScore: number;
      normalisedScore: number;
    };
    clinical_signal?: Record<string, unknown>;
  };
  weightsApplied: Partial<Record<AdherenceComponentKey, number>>;
  unscoredReason?: AdherenceUnscoredReason;
}

export interface ApiAdherenceSnapshot {
  id: string;
  recurringPlanId: string;
  prescriptionId: string;
  prescriptionItemId: string;
  patientId: string;
  animalId: string | null;
  triggeredByEvent: AdherenceTriggerEvent;
  triggeredByOutboxId: string | null;
  consecutiveLowCycles: number;
  refillTimingScore: number | null;
  refillCompletionScore: number | null;
  doseConfirmationScore: number | null;
  clinicalSignalScore: number | null;
  adherenceScore: number | null;
  adherenceRiskLevel: AdherenceRiskLevel;
  componentsJson: AdherenceComponentsJson;
  isPrn: boolean;
  severeRiskTriggered: boolean;
  windowStartDate: string | null;
  windowEndDate: string | null;
  createdAt: string;
}

// ---------------------------------------------------------------------------
// Internal fetch helper
// ---------------------------------------------------------------------------

async function fetchJson<T>(input: string, init?: RequestInit): Promise<T> {
  const res = await fetch(input, {
    ...init,
    headers: buildAuthHeaders(
      init?.method && init.method !== "GET"
        ? {
            "Content-Type": "application/json",
            ...(init?.headers as Record<string, string>),
          }
        : (init?.headers as Record<string, string>),
    ),
  });
  const data = (await res.json().catch(() => ({}))) as T & {
    error?: string;
    code?: string;
  };
  if (!res.ok) {
    const code = (data.code as string | undefined) ?? "request_failed";
    const message = data.error ?? res.statusText ?? "Request failed.";
    throw new PrescriptionsApiError(res.status, code, message);
  }
  return data as T;
}

// ---------------------------------------------------------------------------
// Endpoints
// ---------------------------------------------------------------------------

/** Latest snapshot for a plan, or `null` if none has been computed yet. */
export async function getLatestSnapshot(
  planId: string,
): Promise<ApiAdherenceSnapshot | null> {
  const body = await fetchJson<{ snapshot: ApiAdherenceSnapshot | null }>(
    `${MEDILOOP_API_BASE}/api/adherence/plans/${
      encodeURIComponent(planId)
    }/latest`,
    { method: "GET" },
  );
  return body.snapshot;
}

/** Historical snapshots (newest first). `limit` capped at 50 by the backend. */
export async function listSnapshotHistory(
  planId: string,
  options: { limit?: number } = {},
): Promise<ApiAdherenceSnapshot[]> {
  const url = new URL(
    `${MEDILOOP_API_BASE}/api/adherence/plans/${
      encodeURIComponent(planId)
    }/snapshots`,
  );
  if (options.limit != null) {
    url.searchParams.set("limit", String(options.limit));
  }
  const body = await fetchJson<{ snapshots: ApiAdherenceSnapshot[] }>(
    url.toString(),
    { method: "GET" },
  );
  return body.snapshots;
}
