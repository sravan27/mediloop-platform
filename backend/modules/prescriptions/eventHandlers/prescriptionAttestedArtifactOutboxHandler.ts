import { OutboxRepository } from "../../shared/events/outboxRepository.ts";
import type {
  OutboxEventHandler,
  OutboxRecord,
} from "../../shared/events/outbox.types.ts";
import {
  AttestedUploadArtifactBuilderError,
  attestedUploadArtifactBuilderService,
} from "../attestedArtifact/attestedUploadArtifactBuilderService.ts";
import {
  attestedUploadArtifactPdfService,
  buildAttestedUploadVerificationUrl,
} from "../attestedArtifact/attestedUploadArtifactPdfService.ts";
import { isPrescriptionAttestedArtifactEnabled } from "../attestedArtifact/prescriptionAttestedArtifactConfig.ts";
import { prescriptionDocumentRepository } from "../repositories/prescriptionDocumentRepository.ts";

const REQUESTED_EVENT = "prescription.document_attested_artifact_requested";

export interface PrescriptionAttestedArtifactOutboxHandlerOptions {
  builder?: typeof attestedUploadArtifactBuilderService;
  pdfService?: typeof attestedUploadArtifactPdfService;
  outbox?: OutboxRepository;
}

export function createPrescriptionAttestedArtifactOutboxHandler(
  options: PrescriptionAttestedArtifactOutboxHandlerOptions = {},
): OutboxEventHandler {
  const builder = options.builder ?? attestedUploadArtifactBuilderService;
  const pdfService = options.pdfService ?? attestedUploadArtifactPdfService;
  const outbox = options.outbox ?? new OutboxRepository();

  return {
    name: "prescription-attested-artifact-builder",
    supports(record: OutboxRecord): boolean {
      return record.eventType === REQUESTED_EVENT;
    },
    async handle(record: OutboxRecord): Promise<void> {
      if (!isPrescriptionAttestedArtifactEnabled()) {
        console.info(
          "[prescription-attested-artifact-builder] feature disabled — skipping",
          record.id,
        );
        return;
      }

      const documentId = String(record.payload.prescriptionDocumentId ?? "");
      const attestationId = String(record.payload.attestationId ?? "");
      const patientId = String(record.payload.patientId ?? "");
      const trustProvider = record.payload.trustProvider;

      if (!documentId || !attestationId) {
        throw new Error(
          `[prescription-attested-artifact-builder] missing documentId or attestationId on ${record.id}`,
        );
      }

      try {
        const artifact = await builder.buildAndPersist({
          prescriptionDocumentId: documentId,
          attestationId,
          trustProvider: typeof trustProvider === "string"
            ? trustProvider
            : null,
        });

        if (pdfService.isEnabled() && patientId) {
          try {
            await pdfService.renderAndStore({
              artifact,
              patientId,
              verificationUrl: buildAttestedUploadVerificationUrl(
                artifact.verificationReference,
              ),
            });
          } catch (pdfErr) {
            console.warn(
              "[prescription-attested-artifact-builder] PDF render/upload failed",
              {
                documentId,
                artifactId: artifact.id,
                message: pdfErr instanceof Error ? pdfErr.message : String(pdfErr),
              },
            );
          }
        }

        await outbox.appendEvent({
          eventType: "prescription.document_attested_artifact_ready",
          aggregateType: "prescription_document",
          aggregateId: documentId,
          payload: {
            prescriptionDocumentId: documentId,
            patientId,
            attestationId,
            artifactId: artifact.id,
            verificationReference: artifact.verificationReference,
            contentSource: artifact.contentSource,
          },
        });
      } catch (err) {
        const message = err instanceof Error ? err.message : "artifact_build_failed";
        const code = err instanceof AttestedUploadArtifactBuilderError
          ? err.code
          : "artifact_build_failed";

        await prescriptionDocumentRepository.insertTrustEvent({
          prescriptionDocumentId: documentId,
          eventType: "ATTESTED_DIGITAL_ARTIFACT_FAILED",
          actorType: "system",
          metadata: { attestationId, error: message, code },
        });

        await outbox.appendEvent({
          eventType: "prescription.document_attested_artifact_failed",
          aggregateType: "prescription_document",
          aggregateId: documentId,
          payload: {
            prescriptionDocumentId: documentId,
            patientId,
            attestationId,
            error: message,
            code,
            sourceOutboxEventId: record.id,
          },
        });

        console.warn(
          "[prescription-attested-artifact-builder] build failed",
          { documentId, attestationId, code, message },
        );
      }
    },
  };
}
