/**
 * Adherence PR 12 — refillBufferResolver pure-function tests.
 *
 * Coverage:
 *   - No policy row → pure defaults (5d global min, summed 6d wins).
 *   - Explicit `reminderBufferDays` override on the policy wins outright.
 *   - Sub-day-count overrides replace ONLY the corresponding default.
 *   - `is_controlled_substance` bumps the buffer when no sub-day override is set.
 *   - `is_cold_chain` bumps the buffer (and stacks with controlled).
 *   - Flags do NOT bump when a sub-day override is also set (override wins).
 *   - Global-minimum floor wins when the sum is < 5.
 *   - matchedBy: drug_code > generic_group_code > default.
 *   - breakdown surfaces every component for explainability.
 */

import {
  assert,
  assertEquals,
} from "https://deno.land/std@0.224.0/assert/mod.ts";
import {
  COLD_CHAIN_BUMP_DAYS,
  CONTROLLED_SUBSTANCE_BUMP_DAYS,
  DEFAULT_BUFFER,
  resolveRefillBuffer,
} from "../../../backend/modules/adherence/services/refillBufferResolver.ts";
import type { MedicationRefillPolicy } from "../../../backend/modules/adherence/types/index.ts";
function policy(
  partial: Partial<MedicationRefillPolicy> = {},
): MedicationRefillPolicy {
  return {
    id: "policy-id",
    genericGroupCode: null,
    drugCode: null,
    reminderBufferDays: null,
    doctorApprovalBufferDays: null,
    pharmacyPreparationBufferDays: null,
    deliveryBufferDays: null,
    safetyMarginDays: null,
    isControlledSubstance: false,
    isColdChain: false,
    notes: null,
    createdAt: "2026-01-01T00:00:00Z",
    updatedAt: "2026-01-01T00:00:00Z",
    ...partial,
  };
}

Deno.test("resolveRefillBuffer — null policy → defaults, 6 days, matchedBy=default", () => {
  const r = resolveRefillBuffer(null);
  // 5 global vs 2+1+1+2 = 6. Sum wins.
  assertEquals(r.bufferDays, 6);
  assertEquals(r.matchedBy, "default");
  assertEquals(r.policyId, null);
  assertEquals(r.breakdown.controlledSubstanceBumpDays, 0);
  assertEquals(r.breakdown.coldChainBumpDays, 0);
});

Deno.test("resolveRefillBuffer — explicit reminderBufferDays wins outright", () => {
  const r = resolveRefillBuffer(policy({
    drugCode: "CIS-1234567",
    reminderBufferDays: 10,
    doctorApprovalBufferDays: 99, // ignored when whole-buffer override is set
  }));
  assertEquals(r.bufferDays, 10);
  assertEquals(r.matchedBy, "drug_code");
});

Deno.test("resolveRefillBuffer — sub-day override replaces only that field", () => {
  const r = resolveRefillBuffer(policy({
    genericGroupCode: "ATC-N02BE01",
    deliveryBufferDays: 5, // 2 + 1 + 5 + 2 = 10
  }));
  assertEquals(r.bufferDays, 10);
  assertEquals(r.matchedBy, "generic_group_code");
  assertEquals(r.breakdown.deliveryBufferDays, 5);
  assertEquals(
    r.breakdown.doctorApprovalBufferDays,
    DEFAULT_BUFFER.doctorApprovalBufferDays,
  );
});

Deno.test("resolveRefillBuffer — controlled-substance flag bumps when no sub-day override", () => {
  const r = resolveRefillBuffer(policy({
    drugCode: "controlled-1",
    isControlledSubstance: true,
  }));
  assertEquals(r.bufferDays, 6 + CONTROLLED_SUBSTANCE_BUMP_DAYS);
  assertEquals(r.breakdown.controlledSubstanceBumpDays, CONTROLLED_SUBSTANCE_BUMP_DAYS);
});

Deno.test("resolveRefillBuffer — cold-chain flag bumps when no sub-day override", () => {
  const r = resolveRefillBuffer(policy({
    drugCode: "cold-1",
    isColdChain: true,
  }));
  assertEquals(r.bufferDays, 6 + COLD_CHAIN_BUMP_DAYS);
  assertEquals(r.breakdown.coldChainBumpDays, COLD_CHAIN_BUMP_DAYS);
});

Deno.test("resolveRefillBuffer — controlled + cold-chain bumps stack", () => {
  const r = resolveRefillBuffer(policy({
    drugCode: "both-1",
    isControlledSubstance: true,
    isColdChain: true,
  }));
  assertEquals(
    r.bufferDays,
    6 + CONTROLLED_SUBSTANCE_BUMP_DAYS + COLD_CHAIN_BUMP_DAYS,
  );
});

Deno.test("resolveRefillBuffer — flag bumps SUPPRESSED when sub-day override is set", () => {
  const r = resolveRefillBuffer(policy({
    drugCode: "explicit-override",
    isControlledSubstance: true,
    deliveryBufferDays: 7, // explicit override → bump is suppressed
  }));
  // 2 (doctor) + 1 (pharmacy) + 7 (delivery) + 2 (safety) + 0 (bump) = 12
  assertEquals(r.bufferDays, 12);
  assertEquals(r.breakdown.controlledSubstanceBumpDays, 0);
});

Deno.test("resolveRefillBuffer — global-minimum floor wins when sum < 5", () => {
  const r = resolveRefillBuffer(policy({
    drugCode: "tiny-buffer",
    doctorApprovalBufferDays: 0,
    pharmacyPreparationBufferDays: 0,
    deliveryBufferDays: 0,
    safetyMarginDays: 0,
  }));
  assertEquals(r.bufferDays, DEFAULT_BUFFER.globalMinimumBufferDays);
});

Deno.test("resolveRefillBuffer — matchedBy=drug_code takes precedence in the row's identity", () => {
  // Even when both codes are present, the row's preferred match
  // surface is "drug_code" because that's the most specific.
  const r = resolveRefillBuffer(policy({
    drugCode: "drug-1",
    genericGroupCode: "atc-1",
    reminderBufferDays: 8,
  }));
  assertEquals(r.matchedBy, "drug_code");
});

Deno.test("resolveRefillBuffer — breakdown is complete + serializable", () => {
  const r = resolveRefillBuffer(null);
  // Spot-check JSON-roundtrip (the engine dumps this into components_json).
  const round = JSON.parse(JSON.stringify(r.breakdown));
  assert("globalMinimumBufferDays" in round);
  assert("doctorApprovalBufferDays" in round);
  assert("pharmacyPreparationBufferDays" in round);
  assert("deliveryBufferDays" in round);
  assert("safetyMarginDays" in round);
});
