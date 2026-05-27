/**
 * Adherence PR 12 — DoseConfirmationRepository tests (Phase C scaffold).
 *
 * The repo is dormant in Phase B (no route, no scoring contribution)
 * but already correctly behaves end-to-end, so we lock its surface in
 * before Phase C activates it.
 *
 * Coverage:
 *   - create: forwards all fields in declared order.
 *   - create: truncates `note` at DOSE_NOTE_MAX_LENGTH (defence in depth).
 *   - create: throws when DB returns no row.
 *   - listForPlanWindow: filters by [from, to) and ignores NULL
 *     scheduled_at rows (per the docstring contract).
 */

import {
  assert,
  assertEquals,
  assertRejects,
  assertStringIncludes,
} from "https://deno.land/std@0.224.0/assert/mod.ts";
import {
  DoseConfirmationRepository,
  DOSE_NOTE_MAX_LENGTH,
} from "../../../backend/modules/adherence/repositories/doseConfirmationRepository.ts";

const testOpts = { sanitizeResources: false, sanitizeOps: false } as const;
const test = (name: string, fn: () => Promise<void> | void) =>
  Deno.test({ ...testOpts, name, fn });

interface FakeCall {
  sql: string;
  params?: unknown[];
}
function makeRepo(
  rowsFor: (call: FakeCall) => Record<string, unknown>[],
): { repo: DoseConfirmationRepository; calls: FakeCall[] } {
  const calls: FakeCall[] = [];
  const db = {
    query(sql: string, params?: unknown[]) {
      calls.push({ sql, params });
      return Promise.resolve({ rows: rowsFor({ sql, params }) });
    },
  };
  return {
    repo: new DoseConfirmationRepository(db as never),
    calls,
  };
}

function fakeRow(p: Record<string, unknown> = {}): Record<string, unknown> {
  return {
    id: "dose-1",
    recurring_plan_id: "plan-1",
    prescription_item_id: "item-1",
    patient_id: "patient-1",
    animal_id: null,
    scheduled_at: "2026-02-01T08:00:00Z",
    confirmed_at: "2026-02-01T08:05:00Z",
    action: "taken",
    note: null,
    source: "patient_app",
    created_at: "2026-02-01T08:05:00Z",
    ...p,
  };
}

test("create — forwards all fields in declared order", async () => {
  const { repo, calls } = makeRepo(() => [fakeRow()]);
  await repo.create({
    recurringPlanId: "plan-1",
    prescriptionItemId: "item-1",
    patientId: "patient-1",
    animalId: null,
    scheduledAt: "2026-02-01T08:00:00Z",
    confirmedAt: "2026-02-01T08:05:00Z",
    action: "taken",
    note: null,
    source: "patient_app",
  });
  assertEquals(calls.length, 1);
  assertStringIncludes(calls[0].sql, "INSERT INTO dose_confirmations");
  const p = calls[0].params ?? [];
  assertEquals(p[0], "plan-1");
  assertEquals(p[6], "taken");
  assertEquals(p[8], "patient_app");
});

test("create — truncates long notes at DOSE_NOTE_MAX_LENGTH", async () => {
  const long = "x".repeat(DOSE_NOTE_MAX_LENGTH + 50);
  const { repo, calls } = makeRepo(() => [fakeRow({ note: long.slice(0, DOSE_NOTE_MAX_LENGTH) })]);
  await repo.create({
    recurringPlanId: "plan-1",
    prescriptionItemId: "item-1",
    patientId: "patient-1",
    animalId: null,
    scheduledAt: null,
    confirmedAt: null,
    action: "side_effect",
    note: long,
    source: "caregiver",
  });
  const params = calls[0].params ?? [];
  assertEquals((params[7] as string).length, DOSE_NOTE_MAX_LENGTH);
});

test("create — null note is preserved", async () => {
  const { repo, calls } = makeRepo(() => [fakeRow({ note: null })]);
  await repo.create({
    recurringPlanId: "plan-1",
    prescriptionItemId: "item-1",
    patientId: "patient-1",
    animalId: null,
    scheduledAt: null,
    confirmedAt: null,
    action: "no_response",
    note: null,
    source: "patient_app",
  });
  assertEquals(calls[0].params?.[7], null);
});

test("create — throws when DB returns no row", async () => {
  const { repo } = makeRepo(() => []);
  await assertRejects(
    () =>
      repo.create({
        recurringPlanId: "plan-1",
        prescriptionItemId: "item-1",
        patientId: "patient-1",
        animalId: null,
        scheduledAt: null,
        confirmedAt: null,
        action: "taken",
        note: null,
        source: "patient_app",
      }),
    Error,
    "no row",
  );
});

test("listForPlanWindow — sends from/to params and filters NULL scheduled_at", async () => {
  const { repo, calls } = makeRepo(() => [fakeRow()]);
  const from = "2026-02-01T00:00:00Z";
  const to = "2026-02-08T00:00:00Z";
  await repo.listForPlanWindow("plan-1", from, to);
  assert(calls[0].sql.includes("scheduled_at IS NOT NULL"));
  assertEquals(calls[0].params, ["plan-1", from, to]);
});
