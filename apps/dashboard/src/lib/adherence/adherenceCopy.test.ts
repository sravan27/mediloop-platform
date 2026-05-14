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
  ADHERENCE_RISK_COPY,
  BANNED_TERMS,
  findBannedTerms,
  getAdherenceCopy,
  RECURRING_PLAN_COPY,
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
});
