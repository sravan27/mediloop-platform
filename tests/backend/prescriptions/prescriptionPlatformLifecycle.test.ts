/**
 * Prescription platform stabilization — full lifecycle integration.
 *
 * Exercises the real service orchestrators wired through a shared
 * in-memory store (see tests/utils/prescriptionPlatformStore.ts).
 * One happy-path run from doctor draft through delivery completion.
 */

import {
  assert,
  assertEquals,
  assertExists,
} from "https://deno.land/std@0.224.0/assert/mod.ts";
import {
  buildPlatformHarness,
  PLATFORM_IDS,
  PlatformStore,
  runPlatformLifecycle,
  seedRecurringPlan,
  snapshotRecurringPlan,
} from "../../utils/prescriptionPlatformStore.ts";

const testOpts = { sanitizeResources: false, sanitizeOps: false } as const;

Deno.test(
  "platform lifecycle: draft → sign → pharmacy → paid → package → delivered",
  testOpts,
  async () => {
    const store = new PlatformStore();
    const planBefore = seedRecurringPlan(store);
    const planSnapshot = snapshotRecurringPlan(planBefore);

    const harness = buildPlatformHarness(store);
    await runPlatformLifecycle(harness);

    assertEquals(store.rx?.status, "sent_to_pharmacy");
    assertEquals(store.inbox?.status, "preparing");
    assertEquals(store.order?.status, "paid");
    assertExists(store.order?.paidAt);
    assertEquals(store.pkg?.status, "delivered");
    assertEquals(store.delivery?.status, "delivered");

    const stageNames = store.stages.map((s) => s.name);
    assert(stageNames.includes("create_draft"));
    assert(stageNames.includes("sign"));
    assert(stageNames.includes("stripe_paid"));
    assert(stageNames.includes("delivery_complete"));

    const outboxTypes = store.outbox.map((e) => e.eventType);
    assert(outboxTypes.includes("prescription.signed"));
    assert(outboxTypes.includes("pharmacy.order_assembled"));
    assert(outboxTypes.some((t) => t.includes("payment") || t === "order.paid"));
    assert(outboxTypes.includes("package.sealed"));
    assert(outboxTypes.includes("delivery.completed"));

    // Refill plan must remain untouched by the dispensing lifecycle.
    assertEquals(store.recurringPlan, planSnapshot);
    assertEquals(store.refillRequests.length, 0);
  },
);

Deno.test(
  "platform lifecycle: lock-for-payment emits order.payment_requested",
  testOpts,
  async () => {
    const store = new PlatformStore();
    const harness = buildPlatformHarness(store);

    await harness.prescriptionService.createDraft(harness.actors.doctor, {
      countryCode: "FR",
      patientId: PLATFORM_IDS.PATIENT_ID,
      prescriptionType: "normal",
      recurrenceType: "recurring",
    });
    await harness.prescriptionService.addItem(
      harness.actors.doctor,
      PLATFORM_IDS.RX_ID,
      {
        medicationCode: "MED-EXACT",
        medicationCodeSystem: "CIS",
        medicationName: "Doliprane 1000mg",
        prescribedQuantity: 30,
        unit: "tablet",
      },
    );
    await harness.prescriptionService.validate(
      harness.actors.doctor,
      PLATFORM_IDS.RX_ID,
    );
    await harness.prescriptionService.sign(
      harness.actors.doctor,
      PLATFORM_IDS.RX_ID,
    );
    await harness.routingService.routeToPharmacy(
      harness.actors.patient,
      PLATFORM_IDS.RX_ID,
      { pharmacyTenantId: PLATFORM_IDS.PHARMACY_TENANT },
    );
    await harness.inboxService.accept(
      harness.actors.pharmacist,
      PLATFORM_IDS.INBOX_ID,
    );
    await harness.preparationService.startPreparation(
      harness.actors.pharmacist,
      PLATFORM_IDS.INBOX_ID,
    );
    await harness.assemblyService.assembleOrder(
      harness.actors.pharmacist,
      PLATFORM_IDS.INBOX_ID,
      {
        items: [{
          prescriptionItemId: PLATFORM_IDS.RX_ITEM_ID,
          fulfilmentKind: "exact",
          quantity: 30,
        }],
      },
    );

    store.outbox.length = 0;
    await harness.paymentService.lockForPayment(
      harness.actors.pharmacist,
      PLATFORM_IDS.INBOX_ID,
      {},
    );

    const paymentEvents = store.outbox.filter((e) =>
      e.eventType === "order.payment_requested"
    );
    assert(paymentEvents.length >= 1, "expected order.payment_requested outbox row");
    assertEquals(
      paymentEvents[0].payload.orderId,
      PLATFORM_IDS.ORDER_ID,
    );
  },
);
