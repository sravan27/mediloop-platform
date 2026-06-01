import { buildAttestedUploadSnapshot } from "./attestedUploadArtifactSnapshot.ts";
import { isPrescriptionAttestedArtifactEnabled } from "./prescriptionAttestedArtifactConfig.ts";
import { prescriptionDoctorAttestationRepository } from "../repositories/prescriptionDoctorAttestationRepository.ts";
import { prescriptionDocumentAttestedArtifactRepository } from "../repositories/prescriptionDocumentAttestedArtifactRepository.ts";
import { prescriptionDocumentRepository } from "../repositories/prescriptionDocumentRepository.ts";
import { prescriptionOcrRepository } from "../repositories/prescriptionOcrRepository.ts";
import { PrescriptionRepository } from "../repositories/prescriptionRepository.ts";
import { PrescriptionSnapshotRepository } from "../repositories/prescriptionSnapshotRepository.ts";
import { postgresService } from "../../../shared/services/postgresService.ts";
import type { PrescriptionDocumentAttestedArtifactRow } from "../types/attestedUploadArtifact.types.ts";
import { parsePrescriptionTrustProviderId } from "../trust/types/prescriptionTrustProvider.types.ts";

export class AttestedUploadArtifactBuilderError extends Error {
  constructor(
    message: string,
    readonly code: string,
  ) {
    super(message);
    this.name = "AttestedUploadArtifactBuilderError";
  }
}

async function loadPatientDisplayName(patientId: string): Promise<string | null> {
  const result = await postgresService.query(
    `SELECT full_name FROM auth.users WHERE id = $1::uuid LIMIT 1`,
    [patientId],
  );
  const name = result.rows[0]?.full_name;
  return typeof name === "string" && name.trim() ? name.trim() : null;
}

async function loadPrescriberDisplayName(
  matchedDoctorId: string | null,
): Promise<string | null> {
  if (!matchedDoctorId) return null;
  const result = await postgresService.query(
    `SELECT full_name, professional_title
       FROM auth.users
      WHERE id = $1::uuid
      LIMIT 1`,
    [matchedDoctorId],
  );
  if (!result.rows.length) return null;
  const row = result.rows[0] as Record<string, unknown>;
  const title = typeof row.professional_title === "string"
    ? row.professional_title.trim()
    : "";
  const name = typeof row.full_name === "string" ? row.full_name.trim() : "";
  if (title && name) return `${title} ${name}`;
  return name || title || null;
}

export const attestedUploadArtifactBuilderService = {
  isEnabled(): boolean {
    return isPrescriptionAttestedArtifactEnabled();
  },

  async buildAndPersist(input: {
    prescriptionDocumentId: string;
    attestationId: string;
    trustProvider?: string | null;
  }): Promise<PrescriptionDocumentAttestedArtifactRow> {
    if (!isPrescriptionAttestedArtifactEnabled()) {
      throw new AttestedUploadArtifactBuilderError(
        "Attested artifact builder is disabled",
        "feature_disabled",
      );
    }

    const attestation = await prescriptionDoctorAttestationRepository.getById(
      input.attestationId,
    );
    if (!attestation) {
      throw new AttestedUploadArtifactBuilderError(
        "Attestation not found",
        "attestation_not_found",
      );
    }
    if (attestation.prescriptionDocumentId !== input.prescriptionDocumentId) {
      throw new AttestedUploadArtifactBuilderError(
        "Attestation does not belong to document",
        "attestation_document_mismatch",
      );
    }
    if (attestation.status !== "attested" || !attestation.attestedAt) {
      throw new AttestedUploadArtifactBuilderError(
        "Attestation is not completed",
        "attestation_not_completed",
      );
    }

    const existing = await prescriptionDocumentAttestedArtifactRepository
      .getActiveByDocumentId(input.prescriptionDocumentId);
    if (existing && existing.attestationId === input.attestationId) {
      return existing;
    }

    const document = await prescriptionDocumentRepository.getById(
      input.prescriptionDocumentId,
    );
    if (!document) {
      throw new AttestedUploadArtifactBuilderError(
        "Document not found",
        "document_not_found",
      );
    }

    const trustProvider = parsePrescriptionTrustProviderId(
      input.trustProvider ?? attestation.provider,
    );

    const ocr = await prescriptionOcrRepository.getOcrResultByDocumentId(
      document.id,
    );

    let signedSnapshot = null;
    if (document.prescriptionId) {
      const prescriptionRepo = new PrescriptionRepository();
      const prescription = await prescriptionRepo.findById(document.prescriptionId);
      if (prescription?.status === "signed") {
        const snapshotRepo = new PrescriptionSnapshotRepository();
        signedSnapshot = await snapshotRepo.findByPrescriptionId(
          document.prescriptionId,
        );
      }
    }

    const [patientDisplayName, prescriberDisplayName] = await Promise.all([
      loadPatientDisplayName(document.patientId),
      loadPrescriberDisplayName(attestation.matchedDoctorId),
    ]);

    const built = await buildAttestedUploadSnapshot({
      document,
      attestation,
      trustProvider,
      patientDisplayName,
      prescriberDisplayName,
      ocr,
      signedSnapshot,
    });

    await prescriptionDocumentAttestedArtifactRepository.supersedeActiveForDocument(
      document.id,
    );

    const artifact = await prescriptionDocumentAttestedArtifactRepository
      .insertArtifact({
        prescriptionDocumentId: document.id,
        attestationId: attestation.id,
        contentSource: built.contentSource,
        snapshotJson: built.snapshot,
        snapshotHash: built.snapshotHash,
        verificationReference: built.verificationReference,
        verificationPath: built.verificationPath,
      });

    await prescriptionDocumentRepository.insertTrustEvent({
      prescriptionDocumentId: document.id,
      eventType: "ATTESTED_DIGITAL_ARTIFACT_CREATED",
      actorType: "system",
      provider: trustProvider,
      metadata: {
        artifactId: artifact.id,
        contentSource: built.contentSource,
        verificationReference: built.verificationReference,
      },
    });

    return artifact;
  },
};
