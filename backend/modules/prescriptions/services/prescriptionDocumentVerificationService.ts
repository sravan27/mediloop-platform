import { postgresService } from "../../../shared/services/postgresService.ts";
import {
  buildDocumentVerificationMetadata,
  buildPrescriptionReference,
  buildQrPayload,
  buildVerificationReference,
  buildVerificationUrl,
  prescriptionBarcodesEnabled,
} from "../document/prescriptionDocumentVerification.ts";
import { loadPrescriberSigningAssets } from "../document/prescriberSigningAssets.ts";
import { PrescriptionRepository } from "../repositories/prescriptionRepository.ts";
import { PrescriptionSnapshotRepository } from "../repositories/prescriptionSnapshotRepository.ts";
import type {
  PrescriptionDocumentVerificationMetadata,
  PublicDocumentVerificationResult,
} from "../types/documentVerification.ts";
import type { PrescriptionActor } from "./prescriptionService.ts";
import { PrescriptionServiceError } from "./errors.ts";
import { isVisibleToActor } from "./visibility.ts";
import { hashSnapshot, buildSignedSnapshot } from "./signedSnapshotBuilder.ts";

function apiBaseUrl(): string {
  return (
    Deno.env.get("MEDILOOP_PUBLIC_API_BASE") ??
    Deno.env.get("PUBLIC_API_BASE") ??
    "http://localhost:8000"
  );
}

export interface PrescriptionDocumentVerificationView {
  metadata: PrescriptionDocumentVerificationMetadata;
  verificationUrl: string;
  qrPayload: string;
}

export class PrescriptionDocumentVerificationService {
  constructor(
    private readonly rxRepo: PrescriptionRepository = new PrescriptionRepository(),
    private readonly snapshotRepo: PrescriptionSnapshotRepository =
      new PrescriptionSnapshotRepository(),
  ) {}

  async getForPrescription(
    actor: PrescriptionActor,
    prescriptionId: string,
  ): Promise<PrescriptionDocumentVerificationView> {
    const rx = await this.rxRepo.findById(prescriptionId);
    if (!rx) {
      throw PrescriptionServiceError.notFound(
        "prescription_not_found",
        "Prescription does not exist.",
      );
    }
    if (!isVisibleToActor(rx, actor)) {
      throw PrescriptionServiceError.notFound(
        "prescription_not_found",
        "Prescription does not exist.",
      );
    }
    if (rx.status === "draft" || rx.status === "clinically_validated") {
      throw PrescriptionServiceError.conflict(
        "prescription_not_signed",
        "Document verification is available after signing.",
        { currentStatus: rx.status },
      );
    }

    const snapshotRow = await this.snapshotRepo.findByPrescriptionId(
      prescriptionId,
    );
    if (!snapshotRow) {
      throw PrescriptionServiceError.notFound(
        "signed_snapshot_not_found",
        "Signed snapshot not found for this prescription.",
      );
    }

    let metadata = snapshotRow.snapshot.documentVerification;
    if (!metadata) {
      const items = await this.rxRepo.listItems(prescriptionId);
      const base = buildSignedSnapshot(rx, items, snapshotRow.signedAt);
      const contentHash = await hashSnapshot(base);
      const assets = await loadPrescriberSigningAssets(rx.prescriberUserId);
      metadata = buildDocumentVerificationMetadata({
        prescription: rx,
        signedAt: snapshotRow.signedAt,
        snapshotHash: contentHash,
        prescriberAssets: assets,
      });
    }

    const verificationUrl = buildVerificationUrl(
      apiBaseUrl(),
      metadata.verificationReference,
    );
    const qrPayload = buildQrPayload(apiBaseUrl(), metadata);

    return { metadata, verificationUrl, qrPayload };
  }

  async verifyByReference(
    verificationReference: string,
  ): Promise<PublicDocumentVerificationResult> {
    const snapshotRow = await this.snapshotRepo.findByVerificationReference(
      verificationReference,
    );
    if (!snapshotRow) {
      return {
        valid: false,
        verificationReference,
        prescriptionReference: "",
        signedAt: null,
        jurisdictionCountry: null,
        signingProvider: null,
        signingLevel: null,
        prescriptionStatus: null,
        snapshotHash: null,
        securedVerificationAvailable: false,
      };
    }

    const rx = await this.rxRepo.findById(snapshotRow.prescriptionId);
    const meta = snapshotRow.snapshot.documentVerification;
    const prescriptionReference = meta?.prescriptionReference ??
      buildPrescriptionReference(snapshotRow.prescriptionId);

    const secured = await postgresService.query(
      `SELECT 1
         FROM secured_prescription_artifacts
        WHERE prescription_id = $1::uuid
          AND status = 'valid'
        LIMIT 1`,
      [snapshotRow.prescriptionId],
    );

    return {
      valid: true,
      verificationReference,
      prescriptionReference,
      signedAt: snapshotRow.signedAt,
      jurisdictionCountry: meta?.jurisdictionCountry ?? null,
      signingProvider: meta?.signingProvider ?? null,
      signingLevel: meta?.signingLevel ?? null,
      prescriptionStatus: rx?.status ?? null,
      snapshotHash: snapshotRow.snapshotHash,
      securedVerificationAvailable: secured.rows.length > 0,
    };
  }
}

export const prescriptionDocumentVerificationService =
  new PrescriptionDocumentVerificationService();

export { prescriptionBarcodesEnabled };
