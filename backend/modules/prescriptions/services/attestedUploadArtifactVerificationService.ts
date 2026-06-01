import { recordAuditEvent } from "../../auth/services/auditEventService.ts";
import { postgresService } from "../../../shared/services/postgresService.ts";
import { r2PresignedGetUrl } from "../../../shared/services/r2StorageService.ts";
import {
  buildUploadDocumentVerificationPath,
} from "../attestedArtifact/attestedUploadArtifactSnapshot.ts";
import { prescriptionDoctorAttestationRepository } from "../repositories/prescriptionDoctorAttestationRepository.ts";
import { prescriptionDocumentAttestedArtifactRepository } from "../repositories/prescriptionDocumentAttestedArtifactRepository.ts";
import { prescriptionDocumentRepository } from "../repositories/prescriptionDocumentRepository.ts";
import type {
  AttestedUploadArtifactAuthorizedView,
  PrescriptionDocumentAttestedArtifactRow,
  PublicAttestedUploadVerificationResult,
} from "../types/attestedUploadArtifact.types.ts";
import type { PrescriptionDocumentRow } from "../types/prescriptionTrust.types.ts";
import { PrescriptionServiceError } from "./errors.ts";
import type { PrescriptionActor } from "./prescriptionService.ts";

const PHARMACY_ROLES: ReadonlySet<string> = new Set([
  "pharmacist",
  "pharmacy_owner",
]);

const PHARMACY_INBOX_STATUSES: ReadonlySet<string> = new Set([
  "received",
  "accepted",
  "preparing",
  "ready",
]);

function apiBaseUrl(): string {
  return (
    Deno.env.get("MEDILOOP_PUBLIC_API_BASE") ??
    Deno.env.get("PUBLIC_API_BASE") ??
    "http://localhost:8000"
  );
}

function buildVerificationUrl(verificationReference: string): string {
  const base = apiBaseUrl().replace(/\/$/, "");
  return `${base}${buildUploadDocumentVerificationPath(verificationReference)}`;
}

function mapPublicResult(
  verificationReference: string,
  artifact: PrescriptionDocumentAttestedArtifactRow | null,
): PublicAttestedUploadVerificationResult {
  if (!artifact || artifact.status !== "active") {
    return {
      valid: false,
      verificationReference,
      attestedAt: null,
      uploadReference: "",
      snapshotHashPrefix: null,
      trustProvider: null,
      signingLevel: null,
      contentSource: null,
      linkedPrescriptionId: null,
    };
  }

  const snapshot = artifact.snapshotJson;
  return {
    valid: true,
    verificationReference,
    attestedAt: snapshot.attestedAt,
    uploadReference: snapshot.documentVerification.uploadReference,
    snapshotHashPrefix: artifact.snapshotHash.slice(0, 32),
    trustProvider: snapshot.trust.provider,
    signingLevel: snapshot.trust.signingLevel,
    contentSource: artifact.contentSource,
    linkedPrescriptionId: snapshot.clinical?.prescriptionId ?? null,
  };
}

async function mapAuthorizedView(
  artifact: PrescriptionDocumentAttestedArtifactRow,
): Promise<AttestedUploadArtifactAuthorizedView> {
  const verificationUrl = buildVerificationUrl(artifact.verificationReference);
  let pdfDownloadUrl: string | null = null;
  if (artifact.renderedPdfR2Key) {
    try {
      pdfDownloadUrl = await r2PresignedGetUrl(artifact.renderedPdfR2Key, 3600);
    } catch {
      pdfDownloadUrl = null;
    }
  }
  return {
    artifact: {
      id: artifact.id,
      prescriptionDocumentId: artifact.prescriptionDocumentId,
      attestationId: artifact.attestationId,
      contentSource: artifact.contentSource,
      status: artifact.status,
      snapshotHash: artifact.snapshotHash,
      verificationReference: artifact.verificationReference,
      verificationPath: artifact.verificationPath,
      snapshot: artifact.snapshotJson,
      createdAt: artifact.createdAt,
    },
    verificationUrl,
    qrPayload: verificationUrl,
    pdfDownloadUrl,
  };
}

async function loadUserEmail(userId: string): Promise<string | null> {
  const result = await postgresService.query(
    `SELECT email FROM auth.users WHERE id = $1::uuid LIMIT 1`,
    [userId],
  );
  const email = result.rows[0]?.email;
  return typeof email === "string" && email.trim()
    ? email.trim().toLowerCase()
    : null;
}

async function pharmacistCanAccessDocument(
  actor: PrescriptionActor,
  document: PrescriptionDocumentRow,
): Promise<boolean> {
  if (!actor.tenantId || !PHARMACY_ROLES.has(actor.role.toLowerCase())) {
    return false;
  }

  const result = await postgresService.query(
    `SELECT 1
       FROM pharmacy_prescription_inbox
      WHERE pharmacy_tenant_id = $1::uuid
        AND status = ANY($4::text[])
        AND (
          ($2::uuid IS NOT NULL AND prescription_id = $2::uuid)
          OR patient_id = $3::uuid
        )
      LIMIT 1`,
    [
      actor.tenantId,
      document.prescriptionId,
      document.patientId,
      [...PHARMACY_INBOX_STATUSES],
    ],
  );
  return result.rows.length > 0;
}

async function doctorCanAccessDocument(
  actor: PrescriptionActor,
  documentId: string,
): Promise<boolean> {
  const attestation = await prescriptionDoctorAttestationRepository
    .getLatestByDocumentId(documentId);
  if (!attestation || attestation.status !== "attested") return false;

  if (
    attestation.matchedDoctorId &&
    attestation.matchedDoctorId === actor.userId
  ) {
    return true;
  }

  const userEmail = await loadUserEmail(actor.userId);
  if (!userEmail) return false;
  return attestation.doctorEmail.trim().toLowerCase() === userEmail;
}

async function assertCanReadArtifact(
  actor: PrescriptionActor,
  document: PrescriptionDocumentRow,
): Promise<void> {
  const role = actor.role.toLowerCase();

  if (role === "patient" || role === "superadmin") {
    if (document.patientId === actor.userId) return;
  }

  if (role === "doctor" && await doctorCanAccessDocument(actor, document.id)) {
    return;
  }

  if (await pharmacistCanAccessDocument(actor, document)) {
    return;
  }

  throw PrescriptionServiceError.notFound(
    "attested_artifact_not_found",
    "Attested artifact not found.",
  );
}

export class AttestedUploadArtifactVerificationService {
  async verifyByReference(
    verificationReference: string,
    audit?: {
      ipAddress?: string | null;
      userAgent?: string | null;
      requestId?: string | null;
    },
  ): Promise<PublicAttestedUploadVerificationResult> {
    const ref = verificationReference.trim();
    const artifact = ref
      ? await prescriptionDocumentAttestedArtifactRepository
        .getByVerificationReference(ref)
      : null;

    const result = mapPublicResult(ref, artifact);

    await recordAuditEvent({
      action: "upload_document_verify.checked",
      resourceType: "prescription_document_attested_artifact",
      resourceId: artifact?.id ?? null,
      outcome: result.valid ? "success" : "denied",
      ipAddress: audit?.ipAddress ?? null,
      userAgent: audit?.userAgent ?? null,
      requestId: audit?.requestId ?? null,
      metadata: {
        verificationReference: ref,
        valid: result.valid,
        contentSource: result.contentSource,
      },
    });

    return result;
  }

  async getForDocument(
    actor: PrescriptionActor,
    documentId: string,
  ): Promise<AttestedUploadArtifactAuthorizedView> {
    const document = await prescriptionDocumentRepository.getById(documentId);
    if (!document) {
      throw PrescriptionServiceError.notFound(
        "document_not_found",
        "Uploaded prescription document not found.",
      );
    }

    await assertCanReadArtifact(actor, document);

    const artifact = await prescriptionDocumentAttestedArtifactRepository
      .getActiveByDocumentId(documentId);
    if (!artifact) {
      throw PrescriptionServiceError.notFound(
        "attested_artifact_not_found",
        "No active attested digital artifact exists for this upload.",
      );
    }

    return await mapAuthorizedView(artifact);
  }
}

export const attestedUploadArtifactVerificationService =
  new AttestedUploadArtifactVerificationService();
