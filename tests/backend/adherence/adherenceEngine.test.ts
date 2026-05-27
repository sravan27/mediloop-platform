/**
 * Adherence PR 12 — AdherenceEngine end-to-end orchestration tests.
 *
 * Hits the engine through dependency-injected fake repositories so
 * we cover the real glue (build → score → persist → emit) without
 * a database.
 *
 * Coverage:
 *   1. happy path: 30-day plan, one fulfilled refill, normal timing
 *      → snapshot persisted, snapshot_created emitted, risk=green.
 *   2. PRN medication (frequency_per_day=null) → unscored snapshot,
 *      no severe risk, NO score in the row.
 *   3. missing consumption inputs → unscored snapshot, components
 *      empty, NO severe risk.
 *   4. no fulfilled refills yet → unscored ("no_completed_cycle").
 *   5. consecutive low cycles increment + flip severe at 2nd in-a-row.
 *   6. sweep path with 20-day overdue → severe via the delay rule,
 *      `adherence.cycle_late` ALSO emitted.
 *   7. idempotency: ON CONFLICT replay returns createdNew=false and
 *      emits NO additional outbox events.
 *   8. plan not found → null returned, nothing persisted/emitted.
 *   9. plan cancelled → unscored snapshot (plan_inactive).
 *  10. components_present is exactly `['timing','completion']` for
 *      scored snapshots (Choice 1.A — no pretending dose/clinical
 *      were measured).
 *  11. delivery handler missing recurringPlanId → null, no work done.
 *  12. policy lookup contributes bufferBreakdown to components_json.
 */

import {
  assert,
  assertEquals,
  assertExists,
} from "https://deno.land/std@0.224.0/assert/mod.ts";
import { AdherenceEngine } from "../../../backend/modules/adherence/services/adherenceEngine.ts";
import type {
  PrescriptionItem,
  RecurringPrescriptionPlan,
  RefillRequest,
} from "../../../backend/modules/prescriptions/types/index.ts";
import type {
  AdherenceSnapshot,
  CreateAdherenceSnapshot,
  MedicationRefillPolicy,
} from "../../../backend/modules/adherence/types/index.ts";
import type { OutboxRecord } from "../../../backend/modules/shared/events/outbox.types.ts";
import type { QueryRunner } from "../../../backend/shared/services/transaction.ts";

const testOpts = { sanitizeResources: false, sanitizeOps: false } as const;

const PLAN_ID = "11111111-1111-4111-8111-111111111111";
const ITEM_ID = "22222222-2222-4222-8222-222222222222";
const PATIENT_ID = "33333333-3333-4333-8333-333333333333";
const RX_ID = "55555555-5555-4555-8555-555555555555";
const OUTBOX_ID = "66666666-6666-4666-8666-666666666666";
function plan(p: Partial<RecurringPrescriptionPlan> = {}): RecurringPrescriptionPlan {
  return {
    id: PLAN_ID,
    prescriptionId: RX_ID,
    prescriptionItemId: ITEM_ID,
    patientId: PATIENT_ID,
    cycleType: "days_supply",
    cycleDays: 30,
    totalAllowedRefills: 6,
    refillsUsed: 1,
    startDate: "2026-01-01",
    endDate: null,
    nextEligibleRefillDate: "2026-01-25",
    status: "active",
    requiresDoctorApprovalEachTime: true,
    notes: null,
    createdAt: "2026-01-01T08:00:00.000Z",
    updatedAt: "2026-01-01T08:00:00.000Z",
    ...p,
  };
}

function item(p: Partial<PrescriptionItem> = {}): PrescriptionItem {
  return {
    id: ITEM_ID,
    prescriptionId: RX_ID,
    medicationCode: "CIS-1234567",
    medicationCodeSystem: "CIS",
    medicationName: "Test Med 50mg",
    activeSubstance: null,
    dosageForm: null,
    strength: null,
    prescribedQuantity: 30,
    unit: "tablet",
    boxSize: 30,
    doseAmount: 1,
    doseUnit: null,
    frequencyPerDay: 1,
    durationDays: null,
    route: null,
    substitutionAllowed: true,
    genericGroupCode: null,
    isControlledOrSecured: false,
    instructions: null,
    createdAt: "2026-01-01T08:00:00.000Z",
    ...p,
  };
}

function refill(p: Partial<RefillRequest> = {}): RefillRequest {
  return {
    id: "rr-" + Math.random().toString(36).slice(2, 10),
    recurringPlanId: PLAN_ID,
    prescriptionItemId: ITEM_ID,
    patientId: PATIENT_ID,
    triggeredBy: "system",
    status: "fulfilled",
    pharmacyTenantId: null,
    resultingOrderId: null,
    doctorDecisionUserId: null,
    doctorDecisionAt: null,
    doctorRejectionReason: null,
    createdAt: "2026-01-31T00:00:00.000Z",
    updatedAt: "2026-01-31T00:00:00.000Z",
    ...p,
  };
}

function outboxRecord(payload: Record<string, unknown> = {}): OutboxRecord {
  return {
    id: OUTBOX_ID,
    eventType: "delivery.completed",
    aggregateType: "delivery",
    aggregateId: "delivery-1",
    tenantId: null,
    payload,
    metadata: {},
    correlationId: null,
    status: "publishing",
    retryCount: 0,
    nextAttemptAt: "2026-02-01T00:00:00.000Z",
    lastError: null,
    createdAt: "2026-02-01T00:00:00.000Z",
    publishedAt: null,
  };
}

interface Calls {
  snapshotsCreated: CreateAdherenceSnapshot[];
  snapshotsListForPlan: number;
  outbox: Array<{
    eventType: string;
    aggregateId: string;
    payload: Record<string, unknown>;
  }>;
  tx: number;
}

function makeEngine(opts: {
  thePlan?: RecurringPrescriptionPlan | null;
  theItem?: PrescriptionItem | null;
  thePrescription?: { id: string; animalId: string | null } | null;
  refills?: RefillRequest[];
  policy?: MedicationRefillPolicy | null;
  previousSnapshots?: AdherenceSnapshot[];
  /** When set, the snapshot repo's create() returns createdNew=false
   *  (idempotency replay). */
  createdNew?: boolean;
}): { engine: AdherenceEngine; calls: Calls } {
  const calls: Calls = {
    snapshotsCreated: [],
    snapshotsListForPlan: 0,
    outbox: [],
    tx: 0,
  };

  const snapshotRepo = {
    create: (input: CreateAdherenceSnapshot) => {
      calls.snapshotsCreated.push(input);
      const snapshot: AdherenceSnapshot = {
        id: "snap-" + Math.random().toString(36).slice(2, 10),
        recurringPlanId: input.recurringPlanId,
        prescriptionId: input.prescriptionId,
        prescriptionItemId: input.prescriptionItemId,
        patientId: input.patientId,
        animalId: input.animalId,
        triggeredByEvent: input.triggeredByEvent,
        triggeredByOutboxId: input.triggeredByOutboxId,
        consecutiveLowCycles: input.consecutiveLowCycles,
        refillTimingScore: input.refillTimingScore,
        refillCompletionScore: input.refillCompletionScore,
        doseConfirmationScore: input.doseConfirmationScore,
        clinicalSignalScore: input.clinicalSignalScore,
        adherenceScore: input.adherenceScore,
        adherenceRiskLevel: input.adherenceRiskLevel,
        componentsJson: input.componentsJson,
        isPrn: input.isPrn,
        severeRiskTriggered: input.severeRiskTriggered,
        windowStartDate: input.windowStartDate,
        windowEndDate: input.windowEndDate,
        createdAt: "2026-02-01T00:00:00.000Z",
      };
      return Promise.resolve({
        snapshot,
        createdNew: opts.createdNew ?? true,
      });
    },
    listForPlan: () => {
      calls.snapshotsListForPlan++;
      return Promise.resolve(opts.previousSnapshots ?? []);
    },
    findByOutboxId: () => Promise.resolve(null),
    latestForPlan: () => Promise.resolve(null),
  } as unknown as ConstructorParameters<typeof AdherenceEngine>[0];

  const policyRepo = {
    findApplicable: () => Promise.resolve(opts.policy ?? null),
    listAll: () => Promise.resolve([]),
    upsert: () => Promise.reject(new Error("unused")),
  } as unknown as ConstructorParameters<typeof AdherenceEngine>[1];

  const planRepo = {
    findById: () =>
      Promise.resolve(opts.thePlan === undefined ? plan() : opts.thePlan),
  } as unknown as ConstructorParameters<typeof AdherenceEngine>[2];

  const refillRepo = {
    listByPlan: () => Promise.resolve(opts.refills ?? []),
  } as unknown as ConstructorParameters<typeof AdherenceEngine>[3];

  const prescriptionRepo = {
    findItemById: () =>
      Promise.resolve(opts.theItem === undefined ? item() : opts.theItem),
    findById: () =>
      Promise.resolve(
        opts.thePrescription === undefined
          ? { id: RX_ID, animalId: null } as unknown
          : opts.thePrescription as unknown,
      ),
  } as unknown as ConstructorParameters<typeof AdherenceEngine>[4];

  const outbox = {
    appendEvent: (input: {
      eventType: string;
      aggregateId: string;
      payload?: Record<string, unknown>;
    }) => {
      calls.outbox.push({
        eventType: input.eventType,
        aggregateId: input.aggregateId,
        payload: input.payload ?? {},
      });
      return Promise.resolve(undefined as unknown);
    },
  } as unknown as ConstructorParameters<typeof AdherenceEngine>[5];

  const txRunner = (async <T>(fn: (r: QueryRunner) => Promise<T>) => {
    calls.tx++;
    return await fn({} as QueryRunner);
  }) as unknown as ConstructorParameters<typeof AdherenceEngine>[6];

  const engine = new AdherenceEngine(
    snapshotRepo,
    policyRepo,
    planRepo,
    refillRepo,
    prescriptionRepo,
    outbox,
    txRunner,
  );

  return { engine, calls };
}

// ---------------------------------------------------------------------------
// 1. Happy path
// ---------------------------------------------------------------------------

Deno.test({
  ...testOpts,
  name: "happy path — one fulfilled refill, normal timing, score green",
  fn: async () => {
    const fulfilled = refill({
      updatedAt: "2026-01-31T00:00:00.000Z",
      status: "fulfilled",
    });
    const { engine, calls } = makeEngine({ refills: [fulfilled] });

    // Anchor "now" so the elapsed-time math is deterministic: 30
    // days after the plan started + one fulfilled refill = 1/1
    // refills expected (100%) and 30/30 timing (100%).
    const result = await engine.buildSnapshotForDelivery({
      outboxRecord: outboxRecord({ recurringPlanId: PLAN_ID }),
      now: "2026-01-31",
    });

    assertExists(result);
    assertEquals(result!.createdNew, true);
    assertEquals(calls.snapshotsCreated.length, 1);
    const snap = calls.snapshotsCreated[0];
    assertEquals(snap.adherenceRiskLevel, "green");
    assertEquals(snap.componentsJson.componentsPresent, ["timing", "completion"]);
    // snapshot_created event emitted (severe + cycle_late should be silent).
    const snapshotCreated = calls.outbox.filter((o) =>
      o.eventType === "adherence.snapshot_created"
    );
    assertEquals(snapshotCreated.length, 1);
    assertEquals(
      calls.outbox.find((o) =>
        o.eventType === "adherence.severe_risk_detected"
      ),
      undefined,
    );
    assertEquals(
      calls.outbox.find((o) => o.eventType === "adherence.cycle_late"),
      undefined,
    );
  },
});

// ---------------------------------------------------------------------------
// 2. PRN
// ---------------------------------------------------------------------------

Deno.test({
  ...testOpts,
  name: "PRN medication (frequencyPerDay=null) → unscored snapshot, no severe",
  fn: async () => {
    const { engine, calls } = makeEngine({
      theItem: item({ frequencyPerDay: null }),
    });

    const out = await engine.buildSnapshotForDelivery({
      outboxRecord: outboxRecord({ recurringPlanId: PLAN_ID }),
    });

    assertExists(out);
    const snap = calls.snapshotsCreated[0];
    assertEquals(snap.isPrn, true);
    assertEquals(snap.adherenceRiskLevel, "unscored");
    assertEquals(snap.componentsJson.unscoredReason, "prn_medication");
    assertEquals(snap.refillTimingScore, null);
    assertEquals(snap.severeRiskTriggered, false);
  },
});

// ---------------------------------------------------------------------------
// 3. Missing consumption inputs
// ---------------------------------------------------------------------------

Deno.test({
  ...testOpts,
  name: "missing prescribedQuantity → unscored snapshot, no severe",
  fn: async () => {
    const { engine, calls } = makeEngine({
      theItem: item({ prescribedQuantity: 0 }),
    });
    await engine.buildSnapshotForDelivery({
      outboxRecord: outboxRecord({ recurringPlanId: PLAN_ID }),
    });
    const snap = calls.snapshotsCreated[0];
    assertEquals(
      snap.componentsJson.unscoredReason,
      "missing_consumption_inputs",
    );
    assertEquals(snap.adherenceRiskLevel, "unscored");
    assertEquals(snap.componentsJson.componentsPresent, []);
  },
});

// ---------------------------------------------------------------------------
// 4. No fulfilled refills yet
// ---------------------------------------------------------------------------

Deno.test({
  ...testOpts,
  name: "no fulfilled refills yet → unscored (no_completed_cycle)",
  fn: async () => {
    const { engine, calls } = makeEngine({ refills: [] });
    await engine.buildSnapshotForDelivery({
      outboxRecord: outboxRecord({ recurringPlanId: PLAN_ID }),
    });
    const snap = calls.snapshotsCreated[0];
    assertEquals(snap.componentsJson.unscoredReason, "no_completed_cycle");
  },
});

// ---------------------------------------------------------------------------
// 5. Consecutive low cycles
// ---------------------------------------------------------------------------

Deno.test({
  ...testOpts,
  name: "consecutive low cycles increment + flip severe on the 2nd in a row",
  fn: async () => {
    // Force a bad timing score with a 90-day gap on a 30-day supply.
    const fulfilled = refill({
      updatedAt: "2026-04-01T00:00:00.000Z",
      status: "fulfilled",
    });
    const previous = {
      id: "prev",
      recurringPlanId: PLAN_ID,
      prescriptionId: RX_ID,
      prescriptionItemId: ITEM_ID,
      patientId: PATIENT_ID,
      animalId: null,
      triggeredByEvent: "delivery.completed",
      triggeredByOutboxId: "prev-outbox",
      consecutiveLowCycles: 1,
      refillTimingScore: 30,
      refillCompletionScore: 30,
      doseConfirmationScore: null,
      clinicalSignalScore: null,
      adherenceScore: 30,
      adherenceRiskLevel: "red",
      componentsJson: { componentsPresent: ["timing", "completion"], components: {}, weightsApplied: {} },
      isPrn: false,
      severeRiskTriggered: false,
      windowStartDate: "2026-01-01",
      windowEndDate: "2026-02-01",
      createdAt: "2026-02-01T00:00:00.000Z",
    } as unknown as AdherenceSnapshot;

    const { engine, calls } = makeEngine({
      thePlan: plan({ startDate: "2026-01-01" }),
      refills: [fulfilled],
      previousSnapshots: [previous],
    });

    await engine.buildSnapshotForDelivery({
      outboxRecord: outboxRecord({ recurringPlanId: PLAN_ID }),
      now: "2026-04-01", // 91 days after startDate
    });

    const snap = calls.snapshotsCreated[0];
    assertEquals(snap.consecutiveLowCycles, 2);
    assertEquals(snap.severeRiskTriggered, true);
    const severe = calls.outbox.find((o) =>
      o.eventType === "adherence.severe_risk_detected"
    );
    assertExists(severe);
    assertEquals(severe!.payload.consecutiveLowCycles, 2);
  },
});

// ---------------------------------------------------------------------------
// 6. Sweep path: cycle_late + severe via 14d delay
// ---------------------------------------------------------------------------

Deno.test({
  ...testOpts,
  name: "sweep path — 20 days overdue → cycle_late + severe via delay rule",
  fn: async () => {
    const { engine, calls } = makeEngine({
      // No fulfilled refills, so the snapshot is unscored — but the
      // sweep severe-rule fires on `daysOverdue >= 14` regardless.
      thePlan: plan({
        startDate: "2025-12-01",
        nextEligibleRefillDate: "2026-01-01",
      }),
      refills: [],
    });

    await engine.buildSnapshotForSweep({
      planId: PLAN_ID,
      triggeredAt: "2026-01-21", // 20 days overdue
    });

    const snap = calls.snapshotsCreated[0];
    assertEquals(snap.triggeredByEvent, "sweep");
    assertEquals(snap.severeRiskTriggered, true);
    assert(
      calls.outbox.some((o) => o.eventType === "adherence.cycle_late"),
      "cycle_late event missing",
    );
    assert(
      calls.outbox.some((o) =>
        o.eventType === "adherence.severe_risk_detected"
      ),
      "severe_risk_detected event missing",
    );
  },
});

// ---------------------------------------------------------------------------
// 7. Idempotency replay
// ---------------------------------------------------------------------------

Deno.test({
  ...testOpts,
  name: "idempotency: ON CONFLICT replay emits NO additional outbox events",
  fn: async () => {
    const { engine, calls } = makeEngine({
      refills: [refill()],
      createdNew: false, // simulate ON CONFLICT path
    });
    const out = await engine.buildSnapshotForDelivery({
      outboxRecord: outboxRecord({ recurringPlanId: PLAN_ID }),
    });
    assertExists(out);
    assertEquals(out!.createdNew, false);
    assertEquals(calls.outbox.length, 0);
  },
});

// ---------------------------------------------------------------------------
// 8. Plan missing
// ---------------------------------------------------------------------------

Deno.test({
  ...testOpts,
  name: "plan not found → null returned, nothing emitted",
  fn: async () => {
    const { engine, calls } = makeEngine({ thePlan: null });
    const out = await engine.buildSnapshotForDelivery({
      outboxRecord: outboxRecord({ recurringPlanId: PLAN_ID }),
    });
    assertEquals(out, null);
    assertEquals(calls.outbox.length, 0);
    assertEquals(calls.snapshotsCreated.length, 0);
  },
});

// ---------------------------------------------------------------------------
// 9. Plan cancelled
// ---------------------------------------------------------------------------

Deno.test({
  ...testOpts,
  name: "cancelled plan → snapshot is unscored (plan_inactive)",
  fn: async () => {
    const { engine, calls } = makeEngine({
      thePlan: plan({ status: "cancelled" }),
      refills: [refill()],
    });
    await engine.buildSnapshotForDelivery({
      outboxRecord: outboxRecord({ recurringPlanId: PLAN_ID }),
    });
    const snap = calls.snapshotsCreated[0];
    assertEquals(snap.componentsJson.unscoredReason, "plan_inactive");
    assertEquals(snap.adherenceRiskLevel, "unscored");
  },
});

// ---------------------------------------------------------------------------
// 10. Phase B renormalisation honesty
// ---------------------------------------------------------------------------

Deno.test({
  ...testOpts,
  name: "scored snapshot has componentsPresent = ['timing', 'completion'] only",
  fn: async () => {
    const { engine, calls } = makeEngine({ refills: [refill()] });
    await engine.buildSnapshotForDelivery({
      outboxRecord: outboxRecord({ recurringPlanId: PLAN_ID }),
      now: "2026-01-31",
    });
    const snap = calls.snapshotsCreated[0];
    assertEquals(snap.componentsJson.componentsPresent, ["timing", "completion"]);
    // Choice 1.A — Phase B MUST NOT pretend dose/clinical were measured.
    assertEquals(snap.doseConfirmationScore, null);
    assertEquals(snap.clinicalSignalScore, null);
  },
});

// ---------------------------------------------------------------------------
// 11. Missing recurringPlanId in payload → handler-style skip
// ---------------------------------------------------------------------------

Deno.test({
  ...testOpts,
  name: "delivery event without recurringPlanId → engine returns null",
  fn: async () => {
    const { engine, calls } = makeEngine({});
    const out = await engine.buildSnapshotForDelivery({
      outboxRecord: outboxRecord({}),
    });
    assertEquals(out, null);
    assertEquals(calls.snapshotsCreated.length, 0);
  },
});

// ---------------------------------------------------------------------------
// 12. Policy lookup contributes bufferBreakdown
// ---------------------------------------------------------------------------

Deno.test({
  ...testOpts,
  name: "components_json carries bufferBreakdown from the resolved policy",
  fn: async () => {
    const { engine, calls } = makeEngine({
      refills: [refill()],
      policy: {
        id: "pol-1",
        genericGroupCode: null,
        drugCode: "CIS-1234567",
        reminderBufferDays: 14,
        doctorApprovalBufferDays: null,
        pharmacyPreparationBufferDays: null,
        deliveryBufferDays: null,
        safetyMarginDays: null,
        isControlledSubstance: false,
        isColdChain: true,
        notes: null,
        createdAt: "2026-01-01T00:00:00Z",
        updatedAt: "2026-01-01T00:00:00Z",
      },
    });
    await engine.buildSnapshotForDelivery({
      outboxRecord: outboxRecord({ recurringPlanId: PLAN_ID }),
      now: "2026-01-31",
    });
    const snap = calls.snapshotsCreated[0];
    const bag = snap.componentsJson as unknown as Record<string, unknown>;
    const breakdown = bag.bufferBreakdown as { bufferDays: number };
    assertEquals(breakdown.bufferDays, 14);
  },
});
