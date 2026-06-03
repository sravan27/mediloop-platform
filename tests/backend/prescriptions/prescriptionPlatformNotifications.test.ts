/**
 * Notification preference gating inside the prescription payment lifecycle.
 */

import {
  assert,
  assertEquals,
} from "https://deno.land/std@0.224.0/assert/mod.ts";
import { createPaymentRequestedNotificationHandler } from "../../../backend/modules/prescriptions/eventHandlers/paymentRequestedNotificationHandler.ts";
import type { OutboxRecord } from "../../../backend/modules/shared/events/outbox.types.ts";
import { notificationQueue } from "../../../backend/modules/notifications/queues/notificationQueue.ts";
import {
  resetPreferenceRepositoryForTests,
  sendNotification,
  setPreferenceRepositoryForTests,
} from "../../../backend/modules/notifications/services/notificationService.ts";
import type { NotificationPreferenceRepository } from "../../../backend/modules/notifications/repositories/notificationPreferenceRepository.ts";
import {
  buildPlatformHarness,
  PLATFORM_IDS,
  PlatformStore,
} from "../../utils/prescriptionPlatformStore.ts";

const testOpts = { sanitizeResources: false, sanitizeOps: false } as const;

const originalAdd = notificationQueue.add;

function mockPersistResult(id: string | null = "notif-1") {
  return { id, ws: { success: false, reason: "test" as const } };
}

function paymentRequestedRecord(): OutboxRecord {
  return {
    id: "outbox-pay-1",
    eventType: "order.payment_requested",
    aggregateType: "pharmacy_order",
    aggregateId: PLATFORM_IDS.ORDER_ID,
    tenantId: PLATFORM_IDS.PHARMACY_TENANT,
    payload: {
      orderId: PLATFORM_IDS.ORDER_ID,
      patientId: PLATFORM_IDS.PATIENT_ID,
      pharmacyTenantId: PLATFORM_IDS.PHARMACY_TENANT,
      amount: 75,
      currencyCode: "EUR",
      checkoutUrl: "https://stripe.test/cs_lifecycle",
    },
    metadata: {},
    correlationId: "corr-pay",
    status: "pending",
    retryCount: 0,
    nextAttemptAt: "2026-05-14T00:00:00Z",
    lastError: null,
    createdAt: "2026-05-14T00:00:00Z",
    publishedAt: null,
  };
}

Deno.test(
  "notifications: payment-requested handler persists order_payment in-app payload",
  testOpts,
  async () => {
    const persistCalls: Array<{ data: Record<string, unknown> }> = [];
    const handler = createPaymentRequestedNotificationHandler({
      persist: async (params) => {
        persistCalls.push({ data: params.data });
        return mockPersistResult("notif-1");
      },
      resolveScope: async () => ({
        kind: "personal_health",
        scope_tenant_id: "tenant-ph",
        scope_membership_id: "mem-ph",
      }),
      sendEmail: async () => true,
    });

    await handler.handle(paymentRequestedRecord());
    assert(persistCalls.length >= 1);
    assertEquals(persistCalls[0].data.category, "order_payment");
    assertEquals(persistCalls[0].data.kind, "order.payment_request");
  },
);

Deno.test(
  "notifications: order_payment opt-out suppresses enqueue during lifecycle",
  testOpts,
  async () => {
    const store = new PlatformStore();
    const harness = buildPlatformHarness(store);

    const prefs = {
      loadForUser: () =>
        Promise.resolve([
          {
            id: "pref-all",
            userId: PLATFORM_IDS.PATIENT_ID,
            category: "order_payment",
            channel: "all",
            isEnabled: false,
            muteSensitivePreviews: true,
            quietHoursStart: null,
            quietHoursEnd: null,
            timezone: null,
            createdAt: "2026-01-01T00:00:00Z",
            updatedAt: "2026-01-01T00:00:00Z",
          },
        ]),
      loadForUsers: () => Promise.resolve(new Map()),
      upsert: () => Promise.resolve({} as never),
      deleteRow: () => Promise.resolve(false),
    } as unknown as NotificationPreferenceRepository;

    setPreferenceRepositoryForTests(prefs);

    const queueCalls: Array<{ jobType: string; data: Record<string, unknown> }> =
      [];
    notificationQueue.add = ((jobType: string, data: unknown) => {
      queueCalls.push({ jobType, data: data as Record<string, unknown> });
      return Promise.resolve({ id: "job-1" });
    }) as typeof notificationQueue.add;

    try {
      await sendNotification(
        PLATFORM_IDS.PATIENT_ID,
        {
          category: "order_payment",
          title: "Payment requested",
          body: "Your pharmacy order is ready for payment.",
        },
      );

      assertEquals(queueCalls.length, 0);

      // Lifecycle still emits the outbox row handlers subscribe to.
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
      assert(
        store.outbox.some((e) => e.eventType === "order.payment_requested"),
      );
    } finally {
      notificationQueue.add = originalAdd;
      resetPreferenceRepositoryForTests();
    }
  },
);
