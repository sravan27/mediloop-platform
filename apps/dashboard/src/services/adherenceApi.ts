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

// ---------------------------------------------------------------------------
// Frontend / Backend PR 9 — dose confirmation scaffold (patient input).
//
// Patient-side write:
//   POST /api/adherence/dose-confirmations
// Patient + prescriber-of-record + superadmin read:
//   GET  /api/adherence/plans/:planId/dose-confirmations
//
// Phase B/C invariant: these rows do NOT contribute to
// `adherenceScore` yet — the engine's `dose_confirmation_score`
// slot stays inactive until Phase C wiring lands. The UI must
// surface that clearly (see `lib/adherence/adherenceCopy.ts`).
// ---------------------------------------------------------------------------

/** Wire action allowed by the backend service. `no_response` is
 *  intentionally excluded — it's reserved for a future cron sweep. */
export type DoseConfirmationAction =
  | "taken"
  | "skipped"
  | "snoozed"
  | "side_effect"
  | "paused_by_doctor"
  | "ran_out"
  | "other";

/** Backend writes `'patient_app'` for everything submitted through
 *  this route. Other sources (`smart_pillbox_*`, `caregiver`, etc.)
 *  are scaffolded in the DB but not exposed yet. */
export type DoseConfirmationSource =
  | "patient_app"
  | "smart_pillbox_ble"
  | "smart_pillbox_nfc"
  | "caregiver"
  | "dispensing_robot";

export interface ApiDoseConfirmation {
  id: string;
  recurringPlanId: string;
  prescriptionItemId: string;
  patientId: string;
  animalId: string | null;
  scheduledAt: string | null;
  confirmedAt: string | null;
  action: DoseConfirmationAction | "no_response";
  note: string | null;
  source: DoseConfirmationSource;
  createdAt: string;
}

export interface CreateDoseConfirmationBody {
  recurringPlanId: string;
  action: DoseConfirmationAction;
  note?: string | null;
  scheduledAt?: string | null;
  confirmedAt?: string | null;
}

/** Patient writes a dose confirmation. The backend resolves
 *  `prescriptionItemId`, `patientId`, and `animalId` from the plan,
 *  and forces `source = "patient_app"`. Cross-patient writes are
 *  collapsed to a 404 `plan_not_found` by the backend. */
export async function createDoseConfirmation(
  body: CreateDoseConfirmationBody,
): Promise<ApiDoseConfirmation> {
  const payload = await fetchJson<{ doseConfirmation: ApiDoseConfirmation }>(
    `${MEDILOOP_API_BASE}/api/adherence/dose-confirmations`,
    {
      method: "POST",
      body: JSON.stringify(body),
    },
  );
  return payload.doseConfirmation;
}

/** Newest-first timeline of dose confirmations for a plan. Patient
 *  + prescriber-of-record + superadmin only. Pharmacist / delivery
 *  roles get a 404 from the backend. `limit` is clamped to [1, 200]
 *  server-side; default 50. */
export async function listDoseConfirmations(
  planId: string,
  options: { limit?: number } = {},
): Promise<ApiDoseConfirmation[]> {
  const url = new URL(
    `${MEDILOOP_API_BASE}/api/adherence/plans/${
      encodeURIComponent(planId)
    }/dose-confirmations`,
  );
  if (options.limit != null) {
    url.searchParams.set("limit", String(options.limit));
  }
  const body = await fetchJson<{ doseConfirmations: ApiDoseConfirmation[] }>(
    url.toString(),
    { method: "GET" },
  );
  return body.doseConfirmations;
}
