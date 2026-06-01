import { assertEquals } from "https://deno.land/std@0.224.0/assert/mod.ts";
import { createPrescriptionAttestedArtifactOutboxHandler } from "../../../backend/modules/prescriptions/eventHandlers/prescriptionAttestedArtifactOutboxHandler.ts";
import type { OutboxRecord } from "../../../backend/modules/shared/events/outbox.types.ts";

const testOpts = { sanitizeResources: false, sanitizeOps: false } as const;

const DOCUMENT_ID = "99999999-9999-4999-8999-999999999999";
const ATTESTATION_ID = "11111111-1111-4111-8111-111111111111";
const PATIENT_ID = "22222222-2222-4222-8222-222222222222";

const ORIGINAL_ENV = Deno.env.get("PRESCRIPTION_ATTESTED_ARTIFACT_ENABLED");

function restoreEnv() {
  if (ORIGINAL_ENV == null) {
    Deno.env.delete("PRESCRIPTION_ATTESTED_ARTIFACT_ENABLED");
  } else {
    Deno.env.set("PRESCRIPTION_ATTESTED_ARTIFACT_ENABLED", ORIGINAL_ENV);
  }
}

function fakeRecord(): OutboxRecord {
  return {
    id: "outbox-1",
    eventType: "prescription.document_attested_artifact_requested",
    aggregateType: "prescription_document",
    aggregateId: DOCUMENT_ID,
    payload: {
      prescriptionDocumentId: DOCUMENT_ID,
      attestationId: ATTESTATION_ID,
      patientId: PATIENT_ID,
      trustProvider: "email_link",
    },
    metadata: {},
    correlationId: null,
    tenantId: null,
    status: "pending",
    retryCount: 0,
    nextAttemptAt: "2026-06-01T12:00:00.000Z",
    lastError: null,
    createdAt: "2026-06-01T12:00:00.000Z",
    publishedAt: null,
  };
}

Deno.test({
  name: "handler appends ready event after successful build",
  ...testOpts,
  fn: async () => {
    Deno.env.set("PRESCRIPTION_ATTESTED_ARTIFACT_ENABLED", "1");
    try {
      const appended: Array<{ eventType: string; payload: Record<string, unknown> }> =
        [];

      const handler = createPrescriptionAttestedArtifactOutboxHandler({
        builder: {
          isEnabled: () => true,
          buildAndPersist: async () => ({
            id: "artifact-1",
            prescriptionDocumentId: DOCUMENT_ID,
            attestationId: ATTESTATION_ID,
            contentSource: "attestation_metadata_only",
            snapshotJson: { schemaVersion: 1 } as never,
            snapshotHash: "hash",
            verificationReference: "verify-ref",
            verificationPath: "/api/prescriptions/upload-document-verify/verify-ref",
            renderedPdfR2Key: null,
            status: "active",
            createdAt: "2026-06-01T12:00:00.000Z",
          }),
        },
        outbox: {
          appendEvent: async (event: { eventType: string; payload: unknown }) => {
            appended.push({
              eventType: event.eventType,
              payload: event.payload as Record<string, unknown>,
            });
          },
        } as never,
      });

      await handler.handle(fakeRecord());

      assertEquals(appended.length, 1);
      assertEquals(
        appended[0].eventType,
        "prescription.document_attested_artifact_ready",
      );
      assertEquals(appended[0].payload.artifactId, "artifact-1");
    } finally {
      restoreEnv();
    }
  },
});

Deno.test({
  name: "handler appends failed event when build throws",
  ...testOpts,
  fn: async () => {
    Deno.env.set("PRESCRIPTION_ATTESTED_ARTIFACT_ENABLED", "1");
    try {
      const appended: string[] = [];
      let trustEventType = "";

      const { prescriptionDocumentRepository } = await import(
        "../../../backend/modules/prescriptions/repositories/prescriptionDocumentRepository.ts"
      );
      const originalTrustEvent = prescriptionDocumentRepository.insertTrustEvent;
      prescriptionDocumentRepository.insertTrustEvent = async (input) => {
        trustEventType = input.eventType;
        return {
          id: "evt-1",
          prescriptionDocumentId: DOCUMENT_ID,
          eventType: input.eventType,
          actorType: input.actorType,
          actorId: null,
          actorEmail: null,
          provider: null,
          metadata: input.metadata ?? null,
          createdAt: "2026-06-01T12:00:00.000Z",
        };
      };

      const handler = createPrescriptionAttestedArtifactOutboxHandler({
        builder: {
          isEnabled: () => true,
          buildAndPersist: async () => {
            throw new Error("boom");
          },
        },
        outbox: {
          appendEvent: async (event: { eventType: string; payload: unknown }) => {
            appended.push(event.eventType);
          },
        } as never,
      });

      await handler.handle(fakeRecord());

      assertEquals(trustEventType, "ATTESTED_DIGITAL_ARTIFACT_FAILED");
      assertEquals(appended, ["prescription.document_attested_artifact_failed"]);

      prescriptionDocumentRepository.insertTrustEvent = originalTrustEvent;
    } finally {
      restoreEnv();
    }
  },
});
