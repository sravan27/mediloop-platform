/* @vitest-environment node */
/**
 * Frontend PR 1 — guards for the adherence copy bank.
 *
 * These tests exist to keep medical / legal sign-off from regressing.
 * Anyone editing `adherenceCopy.ts` will trip these immediately if they
 * accidentally re-introduce accusatory language.
 */
import { describe, expect, it } from "vitest";

import {
  ADHERENCE_COMPONENT_COPY,
  ADHERENCE_RISK_COPY,
  ADHERENCE_UNSCORED_REASON_COPY,
  BANNED_TERMS,
  describeComponentsPresent,
  findBannedTerms,
  getAdherenceCopy,
  RECURRING_PLAN_COPY,
  REFILL_ONLY_NOTE,
  REFILL_REQUEST_COPY,
  SEVERE_RISK_COPY,
  type AdherenceRiskLevel,
} from "./adherenceCopy";

describe("adherenceCopy", () => {
  it("covers every risk level", () => {
    const levels: AdherenceRiskLevel[] = ["green", "orange", "red", "unscored"];
    for (const lvl of levels) {
      expect(ADHERENCE_RISK_COPY[lvl]).toBeDefined();
      expect(ADHERENCE_RISK_COPY[lvl].label.length).toBeGreaterThan(0);
      expect(ADHERENCE_RISK_COPY[lvl].label.length).toBeLessThanOrEqual(40);
    }
  });

  it("getAdherenceCopy falls back to `unscored` for unknown values", () => {
    expect(getAdherenceCopy(null)).toEqual(ADHERENCE_RISK_COPY.unscored);
    expect(getAdherenceCopy(undefined)).toEqual(ADHERENCE_RISK_COPY.unscored);
    expect(getAdherenceCopy("foo")).toEqual(ADHERENCE_RISK_COPY.unscored);
  });

  it("contains no banned accusatory language", () => {
    const offences = findBannedTerms(ADHERENCE_RISK_COPY);
    expect(offences).toEqual([]);
  });

  it("recurring-plan copy contains no banned accusatory language", () => {
    // RECURRING_PLAN_COPY entries don't have `shortDescription`, so
    // `findBannedTerms` only scans `label`. That's exactly what we
    // want — terse plan labels are the highest-risk surface.
    const offences = findBannedTerms(RECURRING_PLAN_COPY);
    expect(offences).toEqual([]);
  });

  it("findBannedTerms detects an injected violation (positive control)", () => {
    const dirtyBank = {
      green: { label: "Patient is non-compliant", shortDescription: "" },
    };
    const offences = findBannedTerms(dirtyBank);
    expect(offences.length).toBeGreaterThan(0);
    expect(offences[0]?.key).toBe("green");
  });

  it("the BANNED_TERMS list itself is non-empty", () => {
    expect(BANNED_TERMS.length).toBeGreaterThan(0);
  });

  // ---------------------------------------------------------------------------
  // PR 3 extensions
  // ---------------------------------------------------------------------------

  it("the full bank (default arg) contains no banned terms", () => {
    expect(findBannedTerms()).toEqual([]);
  });

  it("describeComponentsPresent: refill-only path returns the audited note", () => {
    expect(describeComponentsPresent(["timing", "completion"])).toBe(
      REFILL_ONLY_NOTE,
    );
  });

  it("describeComponentsPresent: empty list is the explicit no-scored-components copy", () => {
    expect(describeComponentsPresent([])).toMatch(/no scored components/i);
  });

  it("describeComponentsPresent: full set lists the components by audited label", () => {
    const out = describeComponentsPresent([
      "timing",
      "completion",
      "dose_confirmation",
    ]);
    expect(out).toContain(ADHERENCE_COMPONENT_COPY.timing.label);
    expect(out).toContain(ADHERENCE_COMPONENT_COPY.completion.label);
    expect(out).toContain(ADHERENCE_COMPONENT_COPY.dose_confirmation.label);
  });

  it("SEVERE_RISK_COPY is patient-hidden by default", () => {
    expect(SEVERE_RISK_COPY.patientHidden).toBe(true);
  });

  it("every refill-request status has a copy entry", () => {
    const expected = [
      "pending_doctor_approval",
      "approved",
      "rejected",
      "sent_to_pharmacy",
      "cancelled",
      "fulfilled",
    ] as const;
    for (const s of expected) {
      expect(REFILL_REQUEST_COPY[s]).toBeDefined();
      expect(REFILL_REQUEST_COPY[s].label.length).toBeGreaterThan(0);
    }
  });

  it("every unscored-reason has a copy entry", () => {
    const expected = [
      "prn_medication",
      "no_completed_cycle",
      "missing_consumption_inputs",
      "plan_inactive",
    ] as const;
    for (const s of expected) {
      expect(ADHERENCE_UNSCORED_REASON_COPY[s]).toBeDefined();
    }
  });
});
