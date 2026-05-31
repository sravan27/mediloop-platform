/**
 * prescriptionDocumentNotificationHandler tests.
 */

import {
  assert,
  assertEquals,
} from "https://deno.land/std@0.224.0/assert/mod.ts";
import { createPrescriptionDocumentNotificationHandler } from "../../../backend/modules/prescriptions/eventHandlers/prescriptionDocumentNotificationHandler.ts";
import type { OutboxRecord } from "../../../backend/modules/shared/events/outbox.types.ts";
import type { DomainEventType } from "../../../backend/modules/prescriptions/types/statuses.ts";

const testOpts = { sanitizeResources: false, sanitizeOps: false } as const;

const PATIENT_ID = "22222222-2222-4222-8222-222222222222";
const DOCUMENT_ID = "99999999-9999-4999-8999-999999999999";
const OUTBOX_ID = "55555555-5555-4555-8555-555555555555";

interface PersistCall {
  recipientUserId: string;
  title: string;
  body: string;
  data: Record<string, unknown>;
  event_type: string;
}

function fakeRecord(
  eventType: string,
  payload: Record<string, unknown>,
): OutboxRecord {
  return {
    id: OUTBOX_ID,
    eventType: eventType as DomainEventType,
    aggregateType: "prescription_document",
    aggregateId: DOCUMENT_ID,
    tenantId: "44444444-4444-4444-8444-444444444444",
    payload,
    metadata: {},
    correlationId: null,
    createdAt: new Date().toISOString(),
    status: "pending",
    retryCount: 0,
    nextAttemptAt: new Date().toISOString(),
    lastError: null,
    publishedAt: null,
  };
}

Deno.test({
  ...testOpts,
  name: "supports — only doctor attestation events",
  fn() {
    const handler = createPrescriptionDocumentNotificationHandler();
    assert(handler.supports(fakeRecord("prescription.doctor_attested", {})));
    assert(
      handler.supports(fakeRecord("prescription.doctor_attestation_declined", {})),
    );
    assert(!handler.supports(fakeRecord("prescription.signed", {})));
  },
});

Deno.test({
  ...testOpts,
  name: "prescription.doctor_attested — persists in-app notification for patient",
  async fn() {
    const persistCalls: PersistCall[] = [];
    const handler = createPrescriptionDocumentNotificationHandler({
      resolveScope: async () => ({
        kind: "personal_health",
        scope_tenant_id: "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa",
        scope_membership_id: "bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb",
      }),
      persist: async (params) => {
        persistCalls.push({
          recipientUserId: params.recipientUserId,
          title: params.title,
          body: params.body,
          data: params.data,
          event_type: params.event_type,
        });
        return {
          id: "notif-1",
          ws: { success: true, reason: "no_connections" },
        };
      },
    });

    await handler.handle(
      fakeRecord("prescription.doctor_attested", {
        patientId: PATIENT_ID,
        prescriptionDocumentId: DOCUMENT_ID,
      }),
    );

    assertEquals(persistCalls.length, 1);
    assertEquals(persistCalls[0].recipientUserId, PATIENT_ID);
    assertEquals(persistCalls[0].event_type, "prescription.doctor_attested");
    assertEquals(
      persistCalls[0].data.prescriptionDocumentId,
      DOCUMENT_ID,
    );
  },
});

Deno.test({
  ...testOpts,
  name: "prescription.doctor_attestation_declined — persists decline notification",
  async fn() {
    const persistCalls: PersistCall[] = [];
    const handler = createPrescriptionDocumentNotificationHandler({
      resolveScope: async () => ({
        kind: "personal_health",
        scope_tenant_id: "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa",
        scope_membership_id: "bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb",
      }),
      persist: async (params) => {
        persistCalls.push({
          recipientUserId: params.recipientUserId,
          title: params.title,
          body: params.body,
          data: params.data,
          event_type: params.event_type,
        });
        return {
          id: "notif-2",
          ws: { success: true, reason: "no_connections" },
        };
      },
    });

    await handler.handle(
      fakeRecord("prescription.doctor_attestation_declined", {
        patientId: PATIENT_ID,
        prescriptionDocumentId: DOCUMENT_ID,
      }),
    );

    assertEquals(persistCalls.length, 1);
    assertEquals(
      persistCalls[0].event_type,
      "prescription.doctor_attestation_declined",
    );
  },
});

Deno.test({
  ...testOpts,
  name: "no personal_health scope — skips without error",
  async fn() {
    const persistCalls: PersistCall[] = [];
    const handler = createPrescriptionDocumentNotificationHandler({
      resolveScope: async () => null,
      persist: async (params) => {
        persistCalls.push({
          recipientUserId: params.recipientUserId,
          title: params.title,
          body: params.body,
          data: params.data,
          event_type: params.event_type,
        });
        return {
          id: null,
          ws: { success: true, reason: "no_connections" },
        };
      },
    });

    await handler.handle(
      fakeRecord("prescription.doctor_attested", {
        patientId: PATIENT_ID,
        prescriptionDocumentId: DOCUMENT_ID,
      }),
    );

    assertEquals(persistCalls.length, 0);
  },
});
