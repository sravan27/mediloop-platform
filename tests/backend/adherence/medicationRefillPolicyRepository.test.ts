/**
 * Adherence PR 12 — MedicationRefillPolicyRepository tests.
 *
 * Driven by a fake `Querier` so we can assert on the exact SQL +
 * params without a database. The repo's responsibility surface:
 *
 *   - findApplicable: prefers drug_code rows over generic_group_code.
 *   - findApplicable: returns null when BOTH match keys are null.
 *   - upsert: requires at least one match key.
 *   - upsert: routes to the drug_code conflict target when drugCode set.
 *   - upsert: routes to the generic_group_code conflict target otherwise.
 *   - rowToPolicy: maps NULL columns to nulls (not undefined).
 */

import {
  assert,
  assertEquals,
  assertRejects,
  assertStringIncludes,
} from "https://deno.land/std@0.224.0/assert/mod.ts";
import { MedicationRefillPolicyRepository } from "../../../backend/modules/adherence/repositories/medicationRefillPolicyRepository.ts";

const testOpts = { sanitizeResources: false, sanitizeOps: false } as const;
const test = (name: string, fn: () => Promise<void> | void) =>
  Deno.test({ ...testOpts, name, fn });

interface FakeCall {
  sql: string;
  params?: unknown[];
}
function makeRepo(
  rowsFor: (call: FakeCall) => Record<string, unknown>[],
): { repo: MedicationRefillPolicyRepository; calls: FakeCall[] } {
  const calls: FakeCall[] = [];
  const db = {
    query(sql: string, params?: unknown[]) {
      calls.push({ sql, params });
      return Promise.resolve({ rows: rowsFor({ sql, params }) });
    },
  };
  return {
    repo: new MedicationRefillPolicyRepository(db as never),
    calls,
  };
}

function policyRow(p: Partial<Record<string, unknown>> = {}): Record<string, unknown> {
  return {
    id: "p-1",
    generic_group_code: "atc-1",
    drug_code: null,
    reminder_buffer_days: null,
    doctor_approval_buffer_days: null,
    pharmacy_preparation_buffer_days: null,
    delivery_buffer_days: null,
    safety_margin_days: null,
    is_controlled_substance: false,
    is_cold_chain: false,
    notes: null,
    created_at: "2026-01-01T00:00:00Z",
    updated_at: "2026-01-01T00:00:00Z",
    ...p,
  };
}

// ---------------------------------------------------------------------------

test("findApplicable — returns null when both match keys are null", async () => {
  const { repo, calls } = makeRepo(() => [policyRow()]);
  const out = await repo.findApplicable({
    drugCode: null,
    genericGroupCode: null,
  });
  assertEquals(out, null);
  // Short-circuit before any SQL.
  assertEquals(calls.length, 0);
});

test("findApplicable — single SELECT covering both match keys", async () => {
  const { repo, calls } = makeRepo(() => [policyRow({ drug_code: "drug-1" })]);
  await repo.findApplicable({
    drugCode: "drug-1",
    genericGroupCode: "atc-1",
  });
  assertEquals(calls.length, 1);
  // The query prioritises drug_code over generic_group_code at the ORDER BY.
  assertStringIncludes(calls[0].sql, "ORDER BY priority ASC");
  // Both params forwarded.
  assertEquals(calls[0].params, ["drug-1", "atc-1"]);
});

test("findApplicable — null row → null result", async () => {
  const { repo } = makeRepo(() => []);
  const out = await repo.findApplicable({ drugCode: "missing" });
  assertEquals(out, null);
});

test("findApplicable — maps NULL columns to nulls", async () => {
  const { repo } = makeRepo(() => [
    policyRow({
      reminder_buffer_days: null,
      doctor_approval_buffer_days: 2,
      pharmacy_preparation_buffer_days: null,
    }),
  ]);
  const out = await repo.findApplicable({ genericGroupCode: "atc-1" });
  assert(out !== null);
  assertEquals(out!.reminderBufferDays, null);
  assertEquals(out!.doctorApprovalBufferDays, 2);
  assertEquals(out!.pharmacyPreparationBufferDays, null);
});

test("upsert — requires at least one match key", async () => {
  const { repo } = makeRepo(() => [policyRow()]);
  await assertRejects(
    () => repo.upsert({ reminderBufferDays: 10 }),
    Error,
    "drugCode OR genericGroupCode",
  );
});

test("upsert — routes to drug_code conflict target when drugCode set", async () => {
  const { repo, calls } = makeRepo(() => [policyRow({ drug_code: "drug-1" })]);
  await repo.upsert({
    drugCode: "drug-1",
    reminderBufferDays: 12,
    isControlledSubstance: true,
  });
  assertEquals(calls.length, 1);
  assertStringIncludes(calls[0].sql, "ON CONFLICT (drug_code)");
});

test("upsert — routes to generic_group_code conflict target otherwise", async () => {
  const { repo, calls } = makeRepo(() =>
    [policyRow({ generic_group_code: "atc-1" })]
  );
  await repo.upsert({
    genericGroupCode: "atc-1",
    safetyMarginDays: 3,
  });
  assertStringIncludes(calls[0].sql, "ON CONFLICT (generic_group_code)");
});

test("upsert — throws when DB returns no row (should never happen)", async () => {
  const { repo } = makeRepo(() => []);
  await assertRejects(
    () => repo.upsert({ drugCode: "drug-1" }),
    Error,
    "no row",
  );
});
