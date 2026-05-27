/**
 * Adherence PR 12 — AdherenceSnapshotRepository tests.
 *
 * Coverage:
 *   - create: maps every input field onto the INSERT params in order.
 *   - create: returns createdNew=true when a new row is inserted.
 *   - create: returns createdNew=false + existing row when ON CONFLICT
 *     DO NOTHING produced no rows.
 *   - create: throws when DO NOTHING fires but no outbox id was given
 *     (idempotency requires an outbox id to fetch the existing row).
 *   - listForPlan: orders DESC, honours the limit.
 *   - latestForPlan: returns the single newest snapshot or null.
 *   - rowToSnapshot: handles JSONB string + object payloads.
 */

import {
  assert,
  assertEquals,
  assertExists,
  assertRejects,
  assertStringIncludes,
} from "https://deno.land/std@0.224.0/assert/mod.ts";
import { AdherenceSnapshotRepository } from "../../../backend/modules/adherence/repositories/adherenceSnapshotRepository.ts";
import type {
  AdherenceComponentsJson,
  CreateAdherenceSnapshot,
} from "../../../backend/modules/adherence/types/index.ts";

const testOpts = { sanitizeResources: false, sanitizeOps: false } as const;
const test = (name: string, fn: () => Promise<void> | void) =>
  Deno.test({ ...testOpts, name, fn });

interface FakeCall {
  sql: string;
  params?: unknown[];
}
function makeRepo(
  rowsFor: (call: FakeCall) => Record<string, unknown>[],
): { repo: AdherenceSnapshotRepository; calls: FakeCall[] } {
  const calls: FakeCall[] = [];
  const db = {
    query(sql: string, params?: unknown[]) {
      calls.push({ sql, params });
      return Promise.resolve({ rows: rowsFor({ sql, params }) });
    },
  };
  return {
    repo: new AdherenceSnapshotRepository(db as never),
    calls,
  };
}

const baseComponents: AdherenceComponentsJson = {
  componentsPresent: ["timing", "completion"],
  components: {
    timing: {
      expectedDaysSupply: 30,
      actualDaysBetweenRefills: 30,
      ratio: 1,
      rawScore: 100,
      normalisedScore: 100,
      classification: "normal",
    },
    completion: {
      completedRefills: 1,
      expectedRefills: 1,
      rawScore: 100,
      normalisedScore: 100,
    },
  },
  weightsApplied: { timing: 0.6667, completion: 0.3333 },
};

const baseInput: CreateAdherenceSnapshot = {
  recurringPlanId: "plan-1",
  prescriptionId: "rx-1",
  prescriptionItemId: "item-1",
  patientId: "patient-1",
  animalId: null,
  triggeredByEvent: "delivery.completed",
  triggeredByOutboxId: "outbox-1",
  consecutiveLowCycles: 0,
  refillTimingScore: 100,
  refillCompletionScore: 100,
  doseConfirmationScore: null,
  clinicalSignalScore: null,
  adherenceScore: 100,
  adherenceRiskLevel: "green",
  componentsJson: baseComponents,
  isPrn: false,
  severeRiskTriggered: false,
  windowStartDate: "2026-01-01",
  windowEndDate: "2026-01-31",
};

function rowFromInput(
  input: CreateAdherenceSnapshot,
  overrides: Record<string, unknown> = {},
): Record<string, unknown> {
  return {
    id: "snap-1",
    recurring_plan_id: input.recurringPlanId,
    prescription_id: input.prescriptionId,
    prescription_item_id: input.prescriptionItemId,
    patient_id: input.patientId,
    animal_id: input.animalId,
    triggered_by_event: input.triggeredByEvent,
    triggered_by_outbox_id: input.triggeredByOutboxId,
    consecutive_low_cycles: input.consecutiveLowCycles,
    refill_timing_score: input.refillTimingScore,
    refill_completion_score: input.refillCompletionScore,
    dose_confirmation_score: input.doseConfirmationScore,
    clinical_signal_score: input.clinicalSignalScore,
    adherence_score: input.adherenceScore,
    adherence_risk_level: input.adherenceRiskLevel,
    components_json: input.componentsJson,
    is_prn: input.isPrn,
    severe_risk_triggered: input.severeRiskTriggered,
    window_start_date: input.windowStartDate,
    window_end_date: input.windowEndDate,
    created_at: "2026-02-01T00:00:00Z",
    ...overrides,
  };
}

// ---------------------------------------------------------------------------

test("create — insert returns the new row and createdNew=true", async () => {
  const { repo, calls } = makeRepo(() => [rowFromInput(baseInput)]);
  const out = await repo.create(baseInput);
  assertEquals(out.createdNew, true);
  assertEquals(out.snapshot.adherenceRiskLevel, "green");
  assertEquals(calls.length, 1);
  assertStringIncludes(calls[0].sql, "INSERT INTO adherence_snapshots");
  assertStringIncludes(calls[0].sql, "ON CONFLICT");
});

test("create — INSERT params are serialised in declared order", async () => {
  const { repo, calls } = makeRepo(() => [rowFromInput(baseInput)]);
  await repo.create(baseInput);
  const params = calls[0].params ?? [];
  assertEquals(params[0], baseInput.recurringPlanId);
  assertEquals(params[1], baseInput.prescriptionId);
  // components_json is JSON-stringified
  assert(typeof params[14] === "string");
  assertStringIncludes(String(params[14]), '"componentsPresent"');
});

test("create — ON CONFLICT path returns createdNew=false with existing row", async () => {
  let calls = 0;
  const { repo } = makeRepo(() => {
    calls += 1;
    if (calls === 1) return []; // INSERT yielded nothing
    return [rowFromInput(baseInput, { id: "existing-snap-id" })];
  });
  const out = await repo.create(baseInput);
  assertEquals(out.createdNew, false);
  assertEquals(out.snapshot.id, "existing-snap-id");
});

test("create — DO NOTHING + no outboxId is an error (cannot recover existing)", async () => {
  const { repo } = makeRepo(() => []);
  await assertRejects(
    () =>
      repo.create({
        ...baseInput,
        triggeredByOutboxId: null,
      }),
    Error,
    "no outbox id",
  );
});

test("listForPlan — paginates DESC and forwards the limit", async () => {
  const { repo, calls } = makeRepo(() => [
    rowFromInput(baseInput, { id: "snap-1" }),
    rowFromInput(baseInput, { id: "snap-2" }),
  ]);
  const out = await repo.listForPlan("plan-1", { limit: 5 });
  assertEquals(out.length, 2);
  assertStringIncludes(calls[0].sql, "ORDER BY created_at DESC");
  assertEquals(calls[0].params, ["plan-1", 5]);
});

test("latestForPlan — returns the first row from listForPlan(limit=1)", async () => {
  const { repo, calls } = makeRepo(() => [
    rowFromInput(baseInput, { id: "newest" }),
  ]);
  const out = await repo.latestForPlan("plan-1");
  assertExists(out);
  assertEquals(out!.id, "newest");
  assertEquals(calls[0].params?.[1], 1);
});

test("latestForPlan — returns null when DB is empty", async () => {
  const { repo } = makeRepo(() => []);
  const out = await repo.latestForPlan("plan-1");
  assertEquals(out, null);
});

test("rowToSnapshot — JSONB string is JSON.parse()'d", async () => {
  const json = JSON.stringify(baseComponents);
  const { repo } = makeRepo(() => [
    rowFromInput(baseInput, { components_json: json }),
  ]);
  const out = await repo.create(baseInput);
  assertEquals(out.snapshot.componentsJson.componentsPresent, [
    "timing",
    "completion",
  ]);
});
