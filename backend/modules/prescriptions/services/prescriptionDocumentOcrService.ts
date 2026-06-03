import { prescriptionDocumentRepository } from "../repositories/prescriptionDocumentRepository.ts";
import { prescriptionOcrRepository } from "../repositories/prescriptionOcrRepository.ts";
import {
  PrescriptionDoctorLookupSource,
  PrescriptionDoctorMatchStatus,
  PrescriptionOcrStatus,
} from "../types/prescriptionTrust.types.ts";
import { getPrescriptionOcrProvider } from "../ocr/prescriptionOcrProviderRegistry.ts";
import { sanitizeOcrDbText } from "../ocr/prescriptionOcrExtraction.ts";
import { rawOcrTextForStorage } from "../ocr/prescriptionOcrPrivacy.ts";
import { allowsThirdPartyOcr } from "../ocr/prescriptionOcrPatientPreference.ts";
import { doctorDirectoryLookupService } from "./doctorDirectoryLookupService.ts";
import {
  classifyOcrFailure,
  logOcrFailure,
} from "../ocr/sanitizeOcrClientError.ts";

export class PrescriptionDocumentOcrServiceError extends Error {
  constructor(
    message: string,
    readonly status: number,
    readonly code: string,
  ) {
    super(message);
    this.name = "PrescriptionDocumentOcrServiceError";
  }
}

/** Patient may confirm doctor email or skip attestation after OCR finishes or fails. */
function ocrAllowsPatientDoctorSteps(ocrStatus: string): boolean {
  return (
    ocrStatus === PrescriptionOcrStatus.COMPLETED ||
    ocrStatus === PrescriptionOcrStatus.FAILED ||
    ocrStatus === PrescriptionOcrStatus.SKIPPED
  );
}

async function runDoctorLookup(input: {
  documentId: string;
  ocrResultId: string | null;
  email: string;
  name?: string | null;
  lookupSource: PrescriptionDoctorLookupSource;
}) {
  let matchStatus = PrescriptionDoctorMatchStatus.NOT_FOUND;
  let matchedDoctorId: string | null = null;
  let matchedDoctorName: string | null = null;
  let matchedDoctorEmail: string | null = null;

  try {
    const match = await doctorDirectoryLookupService.lookupByEmail(input.email);
    if (match) {
      matchStatus = PrescriptionDoctorMatchStatus.FOUND;
      matchedDoctorId = match.id;
      matchedDoctorName = match.fullName;
      matchedDoctorEmail = match.email;
    }
  } catch (err) {
    console.warn("[prescriptionDocumentOcrService] doctor lookup failed:", err);
  }

  const lookup = await prescriptionOcrRepository.insertDoctorEmailLookup({
    prescriptionDocumentId: input.documentId,
    ocrResultId: input.ocrResultId,
    lookupSource: input.lookupSource,
    inputEmail: input.email,
    inputName: input.name ?? null,
    matchedDoctorId,
    matchedDoctorName,
    matchedDoctorEmail,
    matchStatus,
  });

  await prescriptionDocumentRepository.insertTrustEvent({
    prescriptionDocumentId: input.documentId,
    eventType: matchStatus === PrescriptionDoctorMatchStatus.FOUND
      ? "DOCTOR_DIRECTORY_MATCH_FOUND"
      : "DOCTOR_DIRECTORY_MATCH_NOT_FOUND",
    actorType: "system",
    actorEmail: input.email,
    metadata: {
      lookupId: lookup.id,
      lookupSource: input.lookupSource,
      matchedDoctorId,
      matchedDoctorName,
    },
  });

  return lookup;
}

export const prescriptionDocumentOcrService = {
  scheduleProcessing(documentId: string): void {
    Promise.resolve()
      .then(() => this.processDocument(documentId))
      .catch((err) => {
        console.error(
          `[prescriptionDocumentOcrService] background OCR failed for ${documentId}:`,
          err,
        );
      });
  },

  async processDocument(documentId: string): Promise<void> {
    const document = await prescriptionDocumentRepository.getById(documentId);
    if (!document) return;

    if (
      document.ocrStatus === PrescriptionOcrStatus.COMPLETED ||
      document.ocrStatus === PrescriptionOcrStatus.PROCESSING
    ) {
      return;
    }

    await prescriptionDocumentRepository.updateOcrStatus(
      documentId,
      PrescriptionOcrStatus.PROCESSING,
    );

    const allowThirdParty = await allowsThirdPartyOcr(document.patientId);
    if (!allowThirdParty) {
      await prescriptionOcrRepository.insertOcrResult({
        prescriptionDocumentId: documentId,
        provider: "disabled_by_patient",
        status: "SKIPPED",
        errorMessage: "patient_opted_out_third_party_ocr",
        processedAt: new Date().toISOString(),
      });
      await prescriptionDocumentRepository.updateOcrStatus(
        documentId,
        PrescriptionOcrStatus.SKIPPED,
      );
      await prescriptionDocumentRepository.insertTrustEvent({
        prescriptionDocumentId: documentId,
        eventType: "PRESCRIPTION_DOCUMENT_OCR_SKIPPED_BY_PREFERENCE",
        actorType: "patient",
        actorId: document.patientId,
        metadata: {
          reason: "patient_opted_out_third_party_ocr",
        },
      });
      return;
    }

    let ocrProviderId = "mock";
    try {
      const ocrProvider = getPrescriptionOcrProvider();
      ocrProviderId = ocrProvider.id;

      await prescriptionDocumentRepository.insertTrustEvent({
        prescriptionDocumentId: documentId,
        eventType: "PRESCRIPTION_DOCUMENT_OCR_STARTED",
        actorType: "system",
        provider: ocrProvider.id,
      });

      const extraction = await ocrProvider.extract({
        storageKey: document.originalFileKey,
        mimeType: document.mimeType,
      });

      const ocrResult = await prescriptionOcrRepository.insertOcrResult({
        prescriptionDocumentId: documentId,
        provider: ocrProvider.id,
        status: "COMPLETED",
        rawText: rawOcrTextForStorage(extraction.rawText),
        extractedDoctorName: sanitizeOcrDbText(extraction.extractedDoctorName),
        extractedDoctorEmail: sanitizeOcrDbText(extraction.extractedDoctorEmail),
        extractedRpps: sanitizeOcrDbText(extraction.extractedRpps),
        extractedPatientName: sanitizeOcrDbText(extraction.extractedPatientName),
        confidence: extraction.confidence,
        processedAt: new Date().toISOString(),
      });

      await prescriptionDocumentRepository.updateOcrStatus(
        documentId,
        PrescriptionOcrStatus.COMPLETED,
      );

      await prescriptionDocumentRepository.insertTrustEvent({
        prescriptionDocumentId: documentId,
        eventType: "PRESCRIPTION_DOCUMENT_OCR_COMPLETED",
        actorType: "system",
        provider: ocrProvider.id,
        metadata: {
          extractedDoctorEmail: extraction.extractedDoctorEmail,
          extractedDoctorName: extraction.extractedDoctorName,
        },
      });

      if (extraction.extractedDoctorEmail) {
        await prescriptionDocumentRepository.insertTrustEvent({
          prescriptionDocumentId: documentId,
          eventType: "DOCTOR_EMAIL_EXTRACTED",
          actorType: "system",
          actorEmail: extraction.extractedDoctorEmail,
          metadata: {
            extractedDoctorName: extraction.extractedDoctorName,
          },
        });

        await runDoctorLookup({
          documentId,
          ocrResultId: ocrResult.id,
          email: extraction.extractedDoctorEmail,
          name: extraction.extractedDoctorName,
          lookupSource: PrescriptionDoctorLookupSource.OCR_EXTRACTED,
        });
      }
    } catch (err) {
      logOcrFailure(documentId, err);
      const errorCode = classifyOcrFailure(err);
      await prescriptionOcrRepository.insertOcrResult({
        prescriptionDocumentId: documentId,
        provider: ocrProviderId,
        status: "FAILED",
        errorMessage: errorCode,
        processedAt: new Date().toISOString(),
      });
      await prescriptionDocumentRepository.updateOcrStatus(
        documentId,
        PrescriptionOcrStatus.FAILED,
      );
      await prescriptionDocumentRepository.insertTrustEvent({
        prescriptionDocumentId: documentId,
        eventType: "PRESCRIPTION_DOCUMENT_OCR_FAILED",
        actorType: "system",
        provider: ocrProviderId,
        metadata: { errorCode },
      });
    }
  },

  async confirmDoctorEmail(input: {
    documentId: string;
    patientId: string;
    lookupId?: string | null;
    email?: string | null;
  }) {
    const document = await prescriptionDocumentRepository.getByIdForPatient(
      input.documentId,
      input.patientId,
    );
    if (!document) {
      throw new PrescriptionDocumentOcrServiceError(
        "Document not found",
        404,
        "document_not_found",
      );
    }

    if (!ocrAllowsPatientDoctorSteps(document.ocrStatus)) {
      throw new PrescriptionDocumentOcrServiceError(
        "OCR must complete before confirming doctor email",
        409,
        "ocr_not_complete",
      );
    }

    let lookup = input.lookupId
      ? (await prescriptionOcrRepository.listDoctorEmailLookups(input.documentId))
        .find((row) => row.id === input.lookupId) ?? null
      : await prescriptionOcrRepository.getLatestDoctorEmailLookup(
        input.documentId,
      );

    if (!lookup && input.email) {
      doctorDirectoryLookupService.assertValidEmail(input.email);
      const ocrResult = await prescriptionOcrRepository.getOcrResultByDocumentId(
        input.documentId,
      );
      lookup = await runDoctorLookup({
        documentId: input.documentId,
        ocrResultId: ocrResult?.id ?? null,
        email: input.email.trim().toLowerCase(),
        lookupSource: PrescriptionDoctorLookupSource.PATIENT_PROVIDED,
      });
    }

    if (!lookup) {
      throw new PrescriptionDocumentOcrServiceError(
        "No doctor email lookup available",
        400,
        "lookup_not_found",
      );
    }

    const confirmed = await prescriptionOcrRepository.confirmDoctorEmailLookup(
      lookup.id,
      input.documentId,
    );
    if (!confirmed) {
      throw new PrescriptionDocumentOcrServiceError(
        "Lookup not found",
        404,
        "lookup_not_found",
      );
    }

    await prescriptionDocumentRepository.insertTrustEvent({
      prescriptionDocumentId: input.documentId,
      eventType: "DOCTOR_EMAIL_CONFIRMED",
      actorType: "patient",
      actorId: input.patientId,
      actorEmail: confirmed.inputEmail,
      metadata: {
        lookupId: confirmed.id,
        matchedDoctorId: confirmed.matchedDoctorId,
        matchStatus: confirmed.matchStatus,
      },
    });

    const { prescriptionDoctorAttestationService } = await import(
      "./prescriptionDoctorAttestationService.ts"
    );
    await prescriptionDoctorAttestationService.requestAttestation({
      documentId: input.documentId,
      patientId: input.patientId,
      confirmedLookup: confirmed,
    });

    return confirmed;
  },

  async skipDoctorAttestation(input: {
    documentId: string;
    patientId: string;
  }) {
    const document = await prescriptionDocumentRepository.getByIdForPatient(
      input.documentId,
      input.patientId,
    );
    if (!document) {
      throw new PrescriptionDocumentOcrServiceError(
        "Document not found",
        404,
        "document_not_found",
      );
    }

    if (!ocrAllowsPatientDoctorSteps(document.ocrStatus)) {
      throw new PrescriptionDocumentOcrServiceError(
        "OCR must complete before continuing",
        409,
        "ocr_not_complete",
      );
    }

    await prescriptionDocumentRepository.insertTrustEvent({
      prescriptionDocumentId: input.documentId,
      eventType: "DOCTOR_ATTESTATION_SKIPPED",
      actorType: "patient",
      actorId: input.patientId,
    });

    return document;
  },
};
