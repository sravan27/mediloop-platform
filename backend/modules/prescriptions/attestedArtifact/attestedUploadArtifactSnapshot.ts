import { formatDosageSummary } from "../dosage/structuredDosage.ts";
import {
  buildVerificationReference,
  prescriptionBarcodesEnabled,
} from "../document/prescriptionDocumentVerification.ts";
import {
  BARCODE_PAYLOAD_VERSION,
  QR_PAYLOAD_VERSION,
} from "../types/documentVerification.ts";
import type { PrescriptionSignedSnapshot } from "../types/signedSnapshot.ts";
import type {
  AttestedUploadContentSource,
  AttestedUploadProfessionalIdType,
  AttestedUploadSnapshotV1,
} from "../types/attestedUploadArtifact.types.ts";
import type { PrescriptionDoctorAttestationRow } from "../types/prescriptionTrust.types.ts";
import type { PrescriptionOcrResultRow } from "../types/prescriptionTrust.types.ts";
import type { PrescriptionDocumentRow } from "../types/prescriptionTrust.types.ts";
import {
  isQualifiedPrescriptionTrustSignature,
} from "../trust/qualifiedPrescriptionTrustSignature.ts";
import type { PrescriptionTrustProviderId } from "../trust/types/prescriptionTrustProvider.types.ts";

export const UPLOAD_DOCUMENT_VERIFY_PATH_PREFIX =
  "/api/prescriptions/upload-document-verify/";

export function buildUploadDocumentReference(documentId: string): string {
  return `UP-${documentId.slice(0, 8).toUpperCase()}`;
}

export function buildUploadDocumentVerificationPath(
  verificationReference: string,
): string {
  return `${UPLOAD_DOCUMENT_VERIFY_PATH_PREFIX}${verificationReference}`;
}

export function resolveAttestedUploadContentSource(input: {
  hasLinkedSignedSnapshot: boolean;
  ocr: PrescriptionOcrResultRow | null;
}): AttestedUploadContentSource {
  if (input.hasLinkedSignedSnapshot) return "linked_e_prescription";
  if (ocrHasPrescriberHints(input.ocr)) return "ocr_hints_only";
  return "attestation_metadata_only";
}

export function ocrHasPrescriberHints(
  ocr: PrescriptionOcrResultRow | null,
): boolean {
  return Boolean(
    ocr?.extractedDoctorEmail ||
      ocr?.extractedDoctorName ||
      ocr?.extractedRpps,
  );
}

export function resolveAttestedUploadSigningLevel(
  providerId: PrescriptionTrustProviderId,
  attestation: PrescriptionDoctorAttestationRow,
): AttestedUploadSnapshotV1["trust"]["signingLevel"] {
  if (providerId === "email_link") return "email_confirmation";

  const signature = attestation.attestationMetadata?.providerSignature;
  if (isQualifiedPrescriptionTrustSignature(signature)) {
    return signature.sandbox ? "qualified_sandbox" : "qualified_production";
  }

  if (providerId === "mock") return "qualified_sandbox";
  return "qualified_production";
}

export function resolveAttestedUploadProfessionalId(input: {
  signedSnapshot: PrescriptionSignedSnapshot | null;
  ocr: PrescriptionOcrResultRow | null;
  attestation: PrescriptionDoctorAttestationRow;
}): {
  professionalId: string | null;
  professionalIdType: AttestedUploadProfessionalIdType | null;
} {
  const fromSnapshot =
    input.signedSnapshot?.snapshot.documentVerification?.doctorProfessionalId;
  if (fromSnapshot) {
    return {
      professionalId: fromSnapshot,
      professionalIdType: mapProfessionalIdType(
        input.signedSnapshot?.snapshot.documentVerification
          ?.doctorProfessionalIdType ?? null,
      ),
    };
  }

  if (input.ocr?.extractedRpps) {
    return { professionalId: input.ocr.extractedRpps, professionalIdType: "RPPS" };
  }

  const signature = input.attestation.attestationMetadata?.providerSignature;
  if (isQualifiedPrescriptionTrustSignature(signature) && signature.profile) {
    const profile = signature.profile;
    const rpps = profile.rpps ?? profile.RPPS;
    if (typeof rpps === "string" && rpps.trim()) {
      return { professionalId: rpps.trim(), professionalIdType: "RPPS" };
    }
    const license = profile.licenseNumber ?? profile.professionalId;
    if (typeof license === "string" && license.trim()) {
      return {
        professionalId: license.trim(),
        professionalIdType: "LU_PROFESSIONAL_ID",
      };
    }
  }

  return { professionalId: null, professionalIdType: null };
}

function mapProfessionalIdType(
  value: string | null,
): AttestedUploadProfessionalIdType | null {
  if (value === "RPPS" || value === "ADELI") return "RPPS";
  if (value === "LU_PROFESSIONAL_ID") return "LU_PROFESSIONAL_ID";
  if (value === "OTHER") return "OTHER";
  return null;
}

export function buildAttestedUploadClinicalBlock(
  signedSnapshot: PrescriptionSignedSnapshot,
): AttestedUploadSnapshotV1["clinical"] {
  const snap = signedSnapshot.snapshot;
  return {
    prescriptionId: snap.prescriptionId,
    signedSnapshotId: signedSnapshot.id,
    items: snap.items.map((item) => ({
      medicationDisplay: item.medicationName,
      dosageSummary: formatDosageSummary(item) || null,
      quantity: `${item.prescribedQuantity} ${item.unit}`.trim(),
    })),
    jurisdiction: snap.countryCode,
    signedAt: snap.signedAt,
  };
}

export async function buildAttestedUploadSnapshot(input: {
  document: PrescriptionDocumentRow;
  attestation: PrescriptionDoctorAttestationRow;
  trustProvider: PrescriptionTrustProviderId;
  patientDisplayName: string | null;
  prescriberDisplayName: string | null;
  ocr: PrescriptionOcrResultRow | null;
  signedSnapshot: PrescriptionSignedSnapshot | null;
}): Promise<{
  snapshot: AttestedUploadSnapshotV1;
  contentSource: AttestedUploadContentSource;
  snapshotHash: string;
  verificationReference: string;
  verificationPath: string;
}> {
  const contentSource = resolveAttestedUploadContentSource({
    hasLinkedSignedSnapshot: input.signedSnapshot != null,
    ocr: input.ocr,
  });

  const attestedAt = input.attestation.attestedAt ??
    new Date().toISOString();

  const { professionalId, professionalIdType } =
    resolveAttestedUploadProfessionalId({
      signedSnapshot: input.signedSnapshot,
      ocr: input.ocr,
      attestation: input.attestation,
    });

  const signature = input.attestation.attestationMetadata?.providerSignature;
  const providerSignature = isQualifiedPrescriptionTrustSignature(signature)
    ? signature
    : null;

  const snapshotWithoutVerification: Omit<
    AttestedUploadSnapshotV1,
    "documentVerification"
  > = {
    schemaVersion: 1,
    documentId: input.document.id,
    attestationId: input.attestation.id,
    attestedAt,
    patient: { displayName: input.patientDisplayName },
    prescriber: {
      displayName: input.prescriberDisplayName?.trim() ||
        input.ocr?.extractedDoctorName?.trim() ||
        null,
      email: input.attestation.doctorEmail,
      professionalId,
      professionalIdType,
    },
    trust: {
      provider: input.trustProvider,
      signingLevel: resolveAttestedUploadSigningLevel(
        input.trustProvider,
        input.attestation,
      ),
      providerVerificationId: providerSignature?.verificationId ?? null,
      providerSignedAt: providerSignature?.signedAt ?? null,
    },
    originalDocument: {
      sha256: input.document.originalFileHash,
      mimeType: input.document.mimeType,
    },
    ...(input.signedSnapshot
      ? { clinical: buildAttestedUploadClinicalBlock(input.signedSnapshot) }
      : {}),
  };

  const contentHash = await hashAttestedUploadSnapshot(
    snapshotWithoutVerification as AttestedUploadSnapshotV1,
  );
  const verificationReference = buildVerificationReference(contentHash);
  const verificationPath = buildUploadDocumentVerificationPath(
    verificationReference,
  );
  const uploadReference = buildUploadDocumentReference(input.document.id);
  const barcodesEnabled = prescriptionBarcodesEnabled();

  const snapshot: AttestedUploadSnapshotV1 = {
    ...snapshotWithoutVerification,
    documentVerification: {
      uploadReference,
      verificationReference,
      verificationPath,
      qrPayloadVersion: Number(QR_PAYLOAD_VERSION),
      barcodePayloadVersion: Number(BARCODE_PAYLOAD_VERSION),
      prescriptionBarcodePayload: barcodesEnabled ? uploadReference : null,
      professionalIdBarcodePayload: barcodesEnabled && professionalId
        ? professionalId
        : null,
    },
  };

  const snapshotHash = await hashAttestedUploadSnapshot(snapshot);

  return {
    snapshot,
    contentSource,
    snapshotHash,
    verificationReference,
    verificationPath,
  };
}

export async function hashAttestedUploadSnapshot(
  snapshot: AttestedUploadSnapshotV1,
): Promise<string> {
  const canonical = stableStringify(snapshot);
  const bytes = new TextEncoder().encode(canonical);
  const digest = await crypto.subtle.digest("SHA-256", bytes);
  return bufferToHex(digest);
}

function stableStringify(value: unknown): string {
  if (value === null || typeof value !== "object") {
    return JSON.stringify(value);
  }
  if (Array.isArray(value)) {
    return "[" + value.map(stableStringify).join(",") + "]";
  }
  const obj = value as Record<string, unknown>;
  const keys = Object.keys(obj).sort();
  return "{" + keys.map((k) =>
    JSON.stringify(k) + ":" + stableStringify(obj[k])
  ).join(",") + "}";
}

function bufferToHex(buffer: ArrayBuffer): string {
  return Array.from(new Uint8Array(buffer))
    .map((b) => b.toString(16).padStart(2, "0"))
    .join("");
}
