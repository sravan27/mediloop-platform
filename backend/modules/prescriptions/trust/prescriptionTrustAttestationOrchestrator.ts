import { OutboxRepository } from "../../shared/events/outboxRepository.ts";
import { prescriptionDoctorAttestationRepository } from "../repositories/prescriptionDoctorAttestationRepository.ts";
import { prescriptionDocumentRepository } from "../repositories/prescriptionDocumentRepository.ts";
import {
  PrescriptionTrustStatus,
  type PrescriptionDoctorAttestationRow,
} from "../types/prescriptionTrust.types.ts";
import { isPrescriptionAttestedArtifactEnabled } from "../attestedArtifact/prescriptionAttestedArtifactConfig.ts";
import type { PrescriptionTrustProviderId } from "./types/prescriptionTrustProvider.types.ts";
export {
  hasMockProviderSignature,
  hasQualifiedProviderSignature,
} from "./qualifiedPrescriptionTrustSignature.ts";

export async function finalizeDoctorAttestation(input: {
  attestation: PrescriptionDoctorAttestationRow;
  providerId: PrescriptionTrustProviderId;
  metadata?: Record<string, unknown> | null;
}): Promise<PrescriptionDoctorAttestationRow> {
  const updated = await prescriptionDoctorAttestationRepository.markAttested(
    input.attestation.id,
    {
      ...(input.metadata ?? {}),
      trustProvider: input.providerId,
    },
  );
  if (!updated) {
    throw new Error("Attestation is no longer active");
  }

  await prescriptionDocumentRepository.updateTrustStatus(
    input.attestation.prescriptionDocumentId,
    PrescriptionTrustStatus.DOCTOR_ATTESTED,
  );

  await prescriptionDocumentRepository.insertTrustEvent({
    prescriptionDocumentId: input.attestation.prescriptionDocumentId,
    eventType: "DOCTOR_ATTESTED",
    actorType: "doctor",
    actorEmail: input.attestation.doctorEmail,
    provider: input.providerId,
    metadata: {
      attestationId: input.attestation.id,
      externalSessionId: input.attestation.externalSessionId,
    },
  });

  const document = await prescriptionDocumentRepository.getById(
    input.attestation.prescriptionDocumentId,
  );
  if (document) {
    const outbox = new OutboxRepository();
    await outbox.appendEvent({
      eventType: "prescription.doctor_attested",
      aggregateType: "prescription_document",
      aggregateId: input.attestation.prescriptionDocumentId,
      payload: {
        prescriptionDocumentId: input.attestation.prescriptionDocumentId,
        patientId: document.patientId,
        attestationId: input.attestation.id,
        trustProvider: input.providerId,
      },
    });
    if (isPrescriptionAttestedArtifactEnabled()) {
      await outbox.appendEvent({
        eventType: "prescription.document_attested_artifact_requested",
        aggregateType: "prescription_document",
        aggregateId: input.attestation.prescriptionDocumentId,
        payload: {
          prescriptionDocumentId: input.attestation.prescriptionDocumentId,
          patientId: document.patientId,
          attestationId: input.attestation.id,
          trustProvider: input.providerId,
        },
      });
    }
  }

  return updated;
}

export async function finalizeDoctorAttestationDecline(input: {
  attestation: PrescriptionDoctorAttestationRow;
  providerId: PrescriptionTrustProviderId;
  metadata?: Record<string, unknown> | null;
}): Promise<PrescriptionDoctorAttestationRow> {
  const updated = await prescriptionDoctorAttestationRepository.markDeclined(
    input.attestation.id,
    {
      ...(input.metadata ?? {}),
      trustProvider: input.providerId,
    },
  );
  if (!updated) {
    throw new Error("Attestation is no longer active");
  }

  await prescriptionDocumentRepository.insertTrustEvent({
    prescriptionDocumentId: input.attestation.prescriptionDocumentId,
    eventType: "DOCTOR_ATTESTATION_DECLINED",
    actorType: "doctor",
    actorEmail: input.attestation.doctorEmail,
    provider: input.providerId,
    metadata: { attestationId: input.attestation.id },
  });

  const document = await prescriptionDocumentRepository.getById(
    input.attestation.prescriptionDocumentId,
  );
  if (document) {
    const outbox = new OutboxRepository();
    await outbox.appendEvent({
      eventType: "prescription.doctor_attestation_declined",
      aggregateType: "prescription_document",
      aggregateId: input.attestation.prescriptionDocumentId,
      payload: {
        prescriptionDocumentId: input.attestation.prescriptionDocumentId,
        patientId: document.patientId,
        attestationId: input.attestation.id,
        trustProvider: input.providerId,
      },
    });
  }

  return updated;
}

