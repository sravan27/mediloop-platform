/**
 * Frontend PR 1 — central, audited copy bank for everything the UI says
 * about a patient's medication-adherence signal.
 *
 * Why this file exists
 * ----------------------------------------------------------------------
 * Phase 12's adherence engine produces a quantitative score
 * (`adherence_risk_level ∈ {green, orange, red, unscored}`) derived from
 * *refill behaviour only*. It is a behavioural signal, not a clinical
 * judgement, and the words we wrap around it matter a lot:
 *
 *   - "low refill activity" is OK.
 *   - "non-compliant patient" is **NOT OK** — it implies a clinical
 *     accusation that the data cannot support.
 *
 * Centralising the wording in one bank gives us:
 *   1. A single review surface for medical / legal sign-off.
 *   2. A unit-testable "banned words" guard that fails CI if any
 *      accusatory term ever slips back into the strings.
 *   3. A clean i18n hook later (next phase wires this to `react-i18next`
 *      keys — for now the values are inline English so the PR stays
 *      small).
 *
 * Nothing in this file talks to the network. It is pure data + a couple
 * of pure helpers. Tests live alongside it in `adherenceCopy.test.ts`.
 */

import type { RecurringPlanStatus } from "@/services/prescriptionsApi";
import type {
  AdherenceComponentKey,
  AdherenceUnscoredReason,
} from "@/services/adherenceApi";
import type { RefillRequestStatus } from "@/services/recurringApi";

/**
 * Risk level enum, kept in lock-step with
 * `backend/modules/adherence/types/index.ts > AdherenceRiskLevel`.
 *
 * `unscored` is the explicit "we didn't have enough data" state — it
 * exists deliberately so the UI never has to guess "is missing data the
 * same as green?". It is not.
 */
export type AdherenceRiskLevel = "green" | "orange" | "red" | "unscored";

export interface AdherenceCopyEntry {
  /** Short label for badges (≤ 24 chars). Avoid clinical accusations. */
  label: string;
  /** One-line description for tooltips / detail strips. */
  shortDescription: string;
  /**
   * Visual semantic — maps onto the existing Mediloop badge variants.
   * We deliberately do not encode a colour here; the badge component
   * decides the actual paint.
   */
  intent: "neutral" | "info" | "warning" | "critical";
}

/**
 * The full bank of risk-level copy. Keep the wording defensive:
 *
 *   - Describe *the data*, never *the patient*.
 *   - No words from `BANNED_TERMS` (enforced by the unit test).
 *   - Prefer "estimate" / "signal" over "score" in user-facing copy.
 */
export const ADHERENCE_RISK_COPY: Record<
  AdherenceRiskLevel,
  AdherenceCopyEntry
> = {
  green: {
    label: "Refills on track",
    shortDescription:
      "Recent refills line up with the expected schedule.",
    intent: "neutral",
  },
  orange: {
    label: "Refill timing variable",
    shortDescription:
      "Recent refills came earlier or later than expected.",
    intent: "warning",
  },
  red: {
    label: "Refill activity low",
    shortDescription:
      "Recent cycles show fewer refills than expected. Consider a follow-up.",
    intent: "critical",
  },
  unscored: {
    label: "Not enough data",
    shortDescription:
      "Not enough refill history yet to produce an estimate.",
    intent: "info",
  },
};

/**
 * Stable wording for the recurring-plan strip on the prescription
 * detail page. We treat each lifecycle status as a *neutral fact*; the
 * UI handles the "next refill" date separately.
 */
export const RECURRING_PLAN_COPY: Record<
  RecurringPlanStatus,
  { label: string; intent: AdherenceCopyEntry["intent"] }
> = {
  active: { label: "Active plan", intent: "neutral" },
  paused: { label: "Plan paused", intent: "info" },
  ended: { label: "Plan ended", intent: "info" },
  cancelled: { label: "Plan cancelled", intent: "info" },
};

/**
 * Banned terminology that may never appear in any user-facing string in
 * this bank. The unit test scans every entry of every const above and
 * fails if it spots any of these — that includes substring matches, so
 * "non-compliant", "noncompliant", "non compliant" are all caught by
 * the single token "non-compliant" plus a lower-case scan.
 *
 * If a term is medically necessary somewhere (e.g. an internal admin
 * report), it must NOT come from this bank — that's by design.
 */
export const BANNED_TERMS = [
  "non-compliant",
  "noncompliant",
  "non compliant",
  "non-adherent",
  "nonadherent",
  "non adherent",
  "patient refuses",
  "missed doses",
  "missed dose",
  "skipped doses",
  "patient failed",
  "treatment failure",
  "drug seeking",
  "addict",
  "abuser",
  "delinquent",
] as const;

// ---------------------------------------------------------------------------
// PR 3 — extended bank
// ---------------------------------------------------------------------------

/**
 * Wording for the individual sub-scores that feed `adherence_score`.
 * The detail page renders each as its own line, with the numeric value
 * to the right. We deliberately avoid the term "compliance" everywhere.
 */
export const ADHERENCE_COMPONENT_COPY: Record<
  AdherenceComponentKey,
  { label: string; hint: string }
> = {
  timing: {
    label: "Refill timing",
    hint: "How closely recent refills matched the expected schedule.",
  },
  completion: {
    label: "Refill completion",
    hint: "Share of expected refill cycles that produced a fulfilled order.",
  },
  dose_confirmation: {
    label: "Dose confirmation",
    hint: "Reserved for future device + patient-app confirmation data.",
  },
  clinical_signal: {
    label: "Clinical signal",
    hint: "Reserved for future wearable correlation data.",
  },
};

/**
 * Why a snapshot is `unscored`. Each reason explains *the data*, never
 * *the patient*.
 */
export const ADHERENCE_UNSCORED_REASON_COPY: Record<
  AdherenceUnscoredReason,
  string
> = {
  prn_medication:
    "This is an as-needed (PRN) medication — refill timing isn't a meaningful indicator.",
  no_completed_cycle:
    "No completed refill cycle yet — there isn't enough history to estimate.",
  missing_consumption_inputs:
    "Some inputs needed to estimate were missing on this cycle.",
  plan_inactive: "The plan is paused, ended, or cancelled.",
};

/**
 * Stable wording for the refill-request lifecycle in the patient + doctor
 * timeline. Status enums are role-neutral and non-accusatory.
 */
export const REFILL_REQUEST_COPY: Record<
  RefillRequestStatus,
  { label: string; intent: AdherenceCopyEntry["intent"] }
> = {
  pending_doctor_approval: {
    label: "Awaiting prescriber approval",
    intent: "info",
  },
  approved: { label: "Approved", intent: "neutral" },
  rejected: { label: "Not approved this cycle", intent: "warning" },
  sent_to_pharmacy: { label: "Sent to pharmacy", intent: "neutral" },
  cancelled: { label: "Cancelled", intent: "info" },
  fulfilled: { label: "Fulfilled", intent: "neutral" },
};

// ---------------------------------------------------------------------------
// PR 9 — patient dose-confirmation copy bank.
//
// Wording is deliberately supportive and observational. A dose log is
// patient self-reported context, not a clinical audit. Nothing here
// uses BANNED_TERMS — the accusation-guard test scans this bank too.
// ---------------------------------------------------------------------------

/** Wire-allowed dose-confirmation actions (must mirror the backend). */
export type DoseConfirmationAction =
  | "taken"
  | "skipped"
  | "snoozed"
  | "side_effect"
  | "paused_by_doctor"
  | "ran_out"
  | "other";

/** Display label + short hint per action. Used by the radio group on
 *  the patient log card, the patient + prescriber timelines, and the
 *  accusation-guard test. */
export const DOSE_CONFIRMATION_ACTION_COPY: Record<
  DoseConfirmationAction,
  { label: string; hint: string }
> = {
  taken: {
    label: "I took it",
    hint: "Logged as taken at the scheduled time.",
  },
  skipped: {
    label: "I chose to skip it",
    hint: "A skipped dose helps your care team see how the routine is going.",
  },
  snoozed: {
    label: "Reminded me later",
    hint: "You snoozed this dose and plan to take it shortly.",
  },
  side_effect: {
    label: "I had a side effect",
    hint:
      "A short note can help your prescriber adjust the plan if needed.",
  },
  paused_by_doctor: {
    label: "My doctor paused this treatment",
    hint:
      "Use this if a clinician asked you to pause this dose for now.",
  },
  ran_out: {
    label: "I ran out of medication",
    hint:
      "Running out happens — flagging it helps the team plan the next refill.",
  },
  other: {
    label: "Something else",
    hint: "Use the note field below to add a short reason.",
  },
};

export const DOSE_CONFIRMATION_HEADING_COPY = {
  title: "Log how this dose went",
  body:
    "This helps you and your care team understand your treatment routine.",
  /** Strict, mandatory phrasing — surfaced near every dose confirmation
   *  surface so users always see the score caveat. */
  scoreDisclaimer:
    "Dose confirmations are not included in the adherence score yet.",
  prescriberTimelineTitle: "Patient-reported dose log",
  prescriberTimelineHint:
    "Self-reported by the patient. Read-only for clinicians; not part of the adherence score yet.",
  emptyPatient:
    "No dose logs yet. You can log how a dose went whenever you want.",
  emptyPrescriber:
    "No patient-reported dose entries on this plan yet.",
  successToast: "Saved — thanks for logging this dose.",
} as const;

/**
 * Discreet wording for the §11.2 severe-risk signal. By design this is
 * NEVER rendered as an alert / push / banner — it sits inside the
 * detail page as a small, neutral panel the doctor can act on if they
 * want to. The patient-facing surface omits it entirely.
 */
export const SEVERE_RISK_COPY = {
  label: "Refill pattern signal",
  shortDescription:
    "Recent cycles show fewer refills than expected. A follow-up conversation may help.",
  patientHidden: true,
} as const;

/** Friendly note for the case where only refill-behaviour components
 *  made it into `componentsPresent`. */
export const REFILL_ONLY_NOTE =
  "Score based on refill behaviour only — no dose-confirmation data available.";

/** Builder for the "components present" caption shown next to the
 *  aggregate score. Returns a sentence we know contains no banned
 *  terms (covered by the copy-guard test). */
export function describeComponentsPresent(
  present: AdherenceComponentKey[],
): string {
  if (!present.length) {
    return "No scored components on this snapshot yet.";
  }
  const refillOnly = present.length === 2 &&
    present.includes("timing") &&
    present.includes("completion");
  if (refillOnly) return REFILL_ONLY_NOTE;
  const labels = present.map((p) => ADHERENCE_COMPONENT_COPY[p].label);
  return `Score combines: ${labels.join(", ")}.`;
}

/**
 * Convenience: look up the entry, fall back to `unscored` if the
 * backend ever returns an unexpected value (forward-compat).
 */
export function getAdherenceCopy(
  level: AdherenceRiskLevel | string | null | undefined,
): AdherenceCopyEntry {
  if (level && level in ADHERENCE_RISK_COPY) {
    return ADHERENCE_RISK_COPY[level as AdherenceRiskLevel];
  }
  return ADHERENCE_RISK_COPY.unscored;
}

/**
 * Returns the list of (key, offendingTerm) tuples for any entry whose
 * label / shortDescription / hint contains a banned term. Used by the
 * unit test; exported so a future Storybook addon can lint freeform
 * copy.
 *
 * The default bank is the union of every static const above. Pass an
 * explicit `bank` to lint a custom map of strings.
 */
export function findBannedTerms(
  bank?: Record<
    string,
    { label?: string; shortDescription?: string; hint?: string }
  >,
): Array<{ key: string; term: string }> {
  const offences: Array<{ key: string; term: string }> = [];
  const target = bank ?? {
    ...Object.fromEntries(
      Object.entries(ADHERENCE_RISK_COPY).map(([k, v]) => [`risk.${k}`, v]),
    ),
    ...Object.fromEntries(
      Object.entries(RECURRING_PLAN_COPY).map(([k, v]) => [
        `plan.${k}`,
        { label: v.label },
      ]),
    ),
    ...Object.fromEntries(
      Object.entries(ADHERENCE_COMPONENT_COPY).map(([k, v]) => [
        `component.${k}`,
        v,
      ]),
    ),
    ...Object.fromEntries(
      Object.entries(ADHERENCE_UNSCORED_REASON_COPY).map(([k, v]) => [
        `unscored.${k}`,
        { label: v },
      ]),
    ),
    ...Object.fromEntries(
      Object.entries(REFILL_REQUEST_COPY).map(([k, v]) => [
        `refill.${k}`,
        { label: v.label },
      ]),
    ),
    ...Object.fromEntries(
      Object.entries(DOSE_CONFIRMATION_ACTION_COPY).map(([k, v]) => [
        `dose.${k}`,
        v,
      ]),
    ),
    doseHeadings: {
      label: DOSE_CONFIRMATION_HEADING_COPY.title,
      shortDescription: DOSE_CONFIRMATION_HEADING_COPY.body,
      hint:
        `${DOSE_CONFIRMATION_HEADING_COPY.scoreDisclaimer} ${DOSE_CONFIRMATION_HEADING_COPY.prescriberTimelineHint} ${DOSE_CONFIRMATION_HEADING_COPY.prescriberTimelineTitle} ${DOSE_CONFIRMATION_HEADING_COPY.emptyPatient} ${DOSE_CONFIRMATION_HEADING_COPY.emptyPrescriber} ${DOSE_CONFIRMATION_HEADING_COPY.successToast}`,
    },
    severeRisk: {
      label: SEVERE_RISK_COPY.label,
      shortDescription: SEVERE_RISK_COPY.shortDescription,
    },
    refillOnlyNote: { label: REFILL_ONLY_NOTE },
  };
  for (const [key, entry] of Object.entries(target)) {
    const haystack = `${entry.label ?? ""} ${entry.shortDescription ?? ""} ${
      entry.hint ?? ""
    }`.toLowerCase();
    for (const term of BANNED_TERMS) {
      if (haystack.includes(term.toLowerCase())) {
        offences.push({ key, term });
      }
    }
  }
  return offences;
}
