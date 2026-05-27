/**
 * Adherence PR 12 — AdherenceSweepService tests.
 *
 * Coverage:
 *   - Computes the cutoff date by shifting `asOfDate - graceDays`
 *     when calling the plan repo's `listDueForReminder` helper.
 *   - Calls the engine once per plan.
 *   - Tallies built / cycleLateEmitted / severeRiskEmitted / errors.
 *   - Skipped duplicates (engine returns createdNew=false) count
 *     into `skippedDuplicate`.
 *   - One plan failing does NOT abort the sweep.
 *   - Empty plan list → zeroes.
 */

import {
  assert,
  assertEquals,
} from "https://deno.land/std@0.224.0/assert/mod.ts";
import { AdherenceSweepService } from "../../../backend/modules/adherence/services/adherenceSweepService.ts";
import type { RecurringPrescriptionPlan } from "../../../backend/modules/prescriptions/types/index.ts";

const testOpts = { sanitizeResources: false, sanitizeOps: false } as const;
function plan(id: string): RecurringPrescriptionPlan {
  return {
    id,
    prescriptionId: "rx-" + id,
    prescriptionItemId: "item-" + id,
    patientId: "patient-" + id,
    cycleType: "days_supply",
    cycleDays: 30,
    totalAllowedRefills: 5,
    refillsUsed: 1,
    startDate: "2026-01-01",
    endDate: null,
    nextEligibleRefillDate: "2026-01-15",
    status: "active",
    requiresDoctorApprovalEachTime: true,
    notes: null,
    createdAt: "2026-01-01T08:00:00.000Z",
    updatedAt: "2026-01-01T08:00:00.000Z",
  };
}

function build(opts: {
  due: RecurringPrescriptionPlan[];
  outcomes?: Array<
    {
      createdNew?: boolean;
      cycleLateEmitted?: boolean;
      severeRiskEmitted?: boolean;
      throws?: boolean;
    }
  >;
}): { service: AdherenceSweepService; lastCutoff: { value: string | null } } {
  const lastCutoff = { value: null as string | null };
  const planRepo = {
    listDueForReminder: (cutoff: string) => {
      lastCutoff.value = cutoff;
      return Promise.resolve(opts.due);
    },
  } as unknown as ConstructorParameters<typeof AdherenceSweepService>[0];

  let idx = 0;
  const engine = {
    buildSnapshotForSweep: () => {
      const o = opts.outcomes?.[idx++] ?? { createdNew: true };
      if (o.throws) {
        return Promise.reject(new Error("simulated engine failure"));
      }
      return Promise.resolve({
        snapshot: {} as never,
        createdNew: o.createdNew ?? true,
        severeRiskEmitted: o.severeRiskEmitted ?? false,
        cycleLateEmitted: o.cycleLateEmitted ?? false,
      });
    },
    buildSnapshotForDelivery: () => Promise.resolve(null),
  } as unknown as ConstructorParameters<typeof AdherenceSweepService>[1];

  return {
    service: new AdherenceSweepService(planRepo, engine),
    lastCutoff,
  };
}

Deno.test({
  ...testOpts,
  name: "runSweep — empty due list → zero counts",
  fn: async () => {
    const { service } = build({ due: [] });
    const out = await service.runSweep({ asOfDate: "2026-02-01" });
    assertEquals(out.scanned, 0);
    assertEquals(out.built, 0);
  },
});

Deno.test({
  ...testOpts,
  name: "runSweep — applies grace shift to listDueForReminder cutoff",
  fn: async () => {
    const { service, lastCutoff } = build({ due: [] });
    await service.runSweep({ asOfDate: "2026-02-15", graceDays: 14 });
    assertEquals(lastCutoff.value, "2026-02-01");
  },
});

Deno.test({
  ...testOpts,
  name: "runSweep — counts built / cycleLate / severe / duplicate / error",
  fn: async () => {
    const { service } = build({
      due: [plan("a"), plan("b"), plan("c"), plan("d")],
      outcomes: [
        { createdNew: true, cycleLateEmitted: true, severeRiskEmitted: true },
        { createdNew: true, cycleLateEmitted: true, severeRiskEmitted: false },
        { createdNew: false },
        { throws: true },
      ],
    });
    const out = await service.runSweep({ asOfDate: "2026-02-15" });
    assertEquals(out.scanned, 4);
    assertEquals(out.built, 2);
    assertEquals(out.cycleLateEmitted, 2);
    assertEquals(out.severeRiskEmitted, 1);
    assertEquals(out.skippedDuplicate, 1);
    assertEquals(out.errors.length, 1);
    assertEquals(out.errors[0].planId, "d");
  },
});

Deno.test({
  ...testOpts,
  name: "runSweep — engine error on one plan does NOT abort the sweep",
  fn: async () => {
    const { service } = build({
      due: [plan("ok"), plan("explode"), plan("also-ok")],
      outcomes: [{ createdNew: true }, { throws: true }, { createdNew: true }],
    });
    const out = await service.runSweep({ asOfDate: "2026-02-15" });
    assertEquals(out.built, 2);
    assertEquals(out.errors.length, 1);
    assert(out.errors[0].message.includes("simulated"));
  },
});
