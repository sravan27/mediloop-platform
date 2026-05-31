import { prescriptionDoctorAttestationRepository } from "../repositories/prescriptionDoctorAttestationRepository.ts";
import { prescriptionDocumentRepository } from "../repositories/prescriptionDocumentRepository.ts";
import { prescriptionOcrRepository } from "../repositories/prescriptionOcrRepository.ts";
import { r2UrlForKey } from "../../../shared/services/r2StorageService.ts";
import {
  finalizeDoctorAttestation,
  finalizeDoctorAttestationDecline,
} from "../trust/prescriptionTrustAttestationOrchestrator.ts";
import { getPrescriptionTrustProvider } from "../trust/prescriptionTrustProviderRegistry.ts";
import {
  getConfiguredPrescriptionTrustProviderId,
  parsePrescriptionTrustProviderId,
  type PrescriptionTrustProviderId,
} from "../trust/types/prescriptionTrustProvider.types.ts";
import { resolvePrescriptionTrustProviderId } from "../trust/prescriptionTrustJurisdiction.ts";
import type { CountryCode } from "../types/statuses.ts";
import { normalizeSupportedCountryCode } from "./jurisdictionHints.ts";
import {
  PrescriptionDoctorAttestationStatus,
  PrescriptionTrustStatus,
  type PrescriptionDoctorEmailLookupRow,
} from "../types/prescriptionTrust.types.ts";

const DEFAULT_EXPIRY_HOURS = Number(
  Deno.env.get("PRESCRIPTION_ATTESTATION_EXPIRY_HOURS") || "72",
);

export class PrescriptionDoctorAttestationServiceError extends Error {
  constructor(
    message: string,
    readonly status: number,
    readonly code: string,
  ) {
    super(message);
    this.name = "PrescriptionDoctorAttestationServiceError";
  }
}

function generateAttestationToken(): string {
  const array = new Uint8Array(32);
  crypto.getRandomValues(array);
  return Array.from(array, (byte) => byte.toString(16).padStart(2, "0")).join(
    "",
  );
}

function isExpired(expiresAt: string): boolean {
  return new Date(expiresAt).getTime() <= Date.now();
}

async function getPatientDisplayName(patientId: string): Promise<string> {
  const { postgresService } = await import(
    "../../../shared/services/postgresService.ts"
  );
  const result = await postgresService.query(
    `SELECT full_name FROM auth.users WHERE id = $1::uuid LIMIT 1`,
    [patientId],
  );
  const name = result.rows[0]?.full_name;
  return typeof name === "string" && name.trim() ? name.trim() : "A Mediloop patient";
}

function serviceErrorFromUnknown(err: unknown): PrescriptionDoctorAttestationServiceError {
  if (err instanceof PrescriptionDoctorAttestationServiceError) return err;
  const message = err instanceof Error ? err.message : "Attestation failed";
  if (message.includes("not configured")) {
    return new PrescriptionDoctorAttestationServiceError(message, 501, "provider_not_configured");
  }
  if (message.includes("signature")) {
    return new PrescriptionDoctorAttestationServiceError(message, 409, "signature_required");
  }
  return new PrescriptionDoctorAttestationServiceError(message, 500, "attestation_failed");
}

async function reloadAttestation(id: string) {
  const row = await prescriptionDoctorAttestationRepository.getById(id);
  if (!row) {
    throw new PrescriptionDoctorAttestationServiceError(
      "Attestation not found",
      404,
      "attestation_not_found",
    );
  }
  return row;
}

async function buildDocumentPreviewForAttestation(
  attestation: Awaited<ReturnType<typeof prescriptionDoctorAttestationRepository.getByToken>>,
) {
  if (!attestation) return null;

  const document = await prescriptionDocumentRepository.getById(
    attestation.prescriptionDocumentId,
  );
  if (!document) return null;

  const viewUrl = await r2UrlForKey(document.originalFileKey);
  const ocr = await prescriptionOcrRepository.getOcrResultByDocumentId(document.id);

  return {
    mimeType: document.mimeType,
    fileHash: document.originalFileHash,
    viewUrl,
    documentViewPath: `/api/prescriptions/attestations/document/${encodeURIComponent(attestation.token)}`,
    ocrExtract: {
      doctorName: ocr?.extractedDoctorName ?? null,
      doctorEmail: ocr?.extractedDoctorEmail ?? null,
      rpps: ocr?.extractedRpps ?? null,
      patientName: ocr?.extractedPatientName ?? null,
    },
  };
}

async function assertAttestationTokenAllowsDocumentAccess(token: string) {
  const attestation = await prescriptionDoctorAttestationRepository.getByToken(token);
  if (!attestation) {
    throw new PrescriptionDoctorAttestationServiceError(
      "Attestation link not found",
      404,
      "attestation_not_found",
    );
  }

  if (
    isExpired(attestation.expiresAt) &&
    (attestation.status === PrescriptionDoctorAttestationStatus.PENDING ||
      attestation.status === PrescriptionDoctorAttestationStatus.OPENED)
  ) {
    throw new PrescriptionDoctorAttestationServiceError(
      "Attestation link has expired",
      410,
      "attestation_expired",
    );
  }

  return attestation;
}

async function resolveJurisdictionCountryForDocument(input: {
  prescriptionId: string | null;
}): Promise<CountryCode | null> {
  if (!input.prescriptionId) return null;

  const { postgresService } = await import(
    "../../../shared/services/postgresService.ts"
  );
  const result = await postgresService.query(
    `SELECT country_code
       FROM public.prescriptions
      WHERE id = $1::uuid
      LIMIT 1`,
    [input.prescriptionId],
  );
  return normalizeSupportedCountryCode(
    result.rows[0]?.country_code as string | undefined,
  );
}

export const prescriptionDoctorAttestationService = {
  getConfiguredProviderId(): PrescriptionTrustProviderId {
    return getConfiguredPrescriptionTrustProviderId();
  },

  async requestAttestation(input: {
    documentId: string;
    patientId: string;
    confirmedLookup: PrescriptionDoctorEmailLookupRow;
    providerId?: PrescriptionTrustProviderId;
  }) {
    const document = await prescriptionDocumentRepository.getByIdForPatient(
      input.documentId,
      input.patientId,
    );
    if (!document) {
      throw new PrescriptionDoctorAttestationServiceError(
        "Document not found",
        404,
        "document_not_found",
      );
    }

    const existing = await prescriptionDoctorAttestationRepository
      .getActiveByDocumentId(input.documentId);
    if (existing) {
      return existing;
    }

    const providerId = resolvePrescriptionTrustProviderId({
      explicit: input.providerId ?? null,
      jurisdictionCountry: await resolveJurisdictionCountryForDocument({
        prescriptionId: document.prescriptionId,
      }),
    });
    const provider = getPrescriptionTrustProvider(providerId);
    const expiresAt = new Date(
      Date.now() + DEFAULT_EXPIRY_HOURS * 60 * 60 * 1000,
    );
    const token = generateAttestationToken();

    let attestation = await prescriptionDoctorAttestationRepository.insertAttestation({
      prescriptionDocumentId: input.documentId,
      doctorEmailLookupId: input.confirmedLookup.id,
      doctorEmail: input.confirmedLookup.inputEmail,
      matchedDoctorId: input.confirmedLookup.matchedDoctorId,
      token,
      requestedByPatientId: input.patientId,
      expiresAt: expiresAt.toISOString(),
      provider: provider.id,
    });

    const patientName = await getPatientDisplayName(input.patientId);
    const initiateResult = await provider.initiateAttestation({
      attestation,
      patientName,
      documentCreatedAt: document.createdAt,
      token,
      expiresAt,
    });

    if (
      initiateResult.externalSessionId ||
      initiateResult.externalReference ||
      initiateResult.metadata
    ) {
      await prescriptionDoctorAttestationRepository.updateExternalSession({
        id: attestation.id,
        externalSessionId: initiateResult.externalSessionId,
        externalReference: initiateResult.externalReference,
        attestationMetadata: initiateResult.metadata,
      });
      attestation = await reloadAttestation(attestation.id);
    }

    await prescriptionDocumentRepository.updateTrustStatus(
      input.documentId,
      PrescriptionTrustStatus.DOCTOR_ATTESTATION_REQUESTED,
    );

    await prescriptionDocumentRepository.insertTrustEvent({
      prescriptionDocumentId: input.documentId,
      eventType: "DOCTOR_ATTESTATION_REQUESTED",
      actorType: "patient",
      actorId: input.patientId,
      actorEmail: input.confirmedLookup.inputEmail,
      provider: provider.id,
      metadata: {
        attestationId: attestation.id,
        expiresAt: attestation.expiresAt,
        externalSessionId: attestation.externalSessionId,
      },
    });

    return attestation;
  },

  async validateToken(token: string) {
    const attestation = await prescriptionDoctorAttestationRepository.getByToken(
      token,
    );
    if (!attestation) {
      throw new PrescriptionDoctorAttestationServiceError(
        "Attestation link not found",
        404,
        "attestation_not_found",
      );
    }

    let currentAttestation = attestation;

    if (
      currentAttestation.status === PrescriptionDoctorAttestationStatus.PENDING ||
      currentAttestation.status === PrescriptionDoctorAttestationStatus.OPENED
    ) {
      if (isExpired(currentAttestation.expiresAt)) {
        await prescriptionDoctorAttestationRepository.markExpired(currentAttestation.id);
        throw new PrescriptionDoctorAttestationServiceError(
          "Attestation link has expired",
          410,
          "attestation_expired",
        );
      }
      await prescriptionDoctorAttestationRepository.markOpened(currentAttestation.id);
      currentAttestation = await reloadAttestation(currentAttestation.id);
    }

    const document = await prescriptionDocumentRepository.getById(
      currentAttestation.prescriptionDocumentId,
    );
    const patientName = document
      ? await getPatientDisplayName(document.patientId)
      : "A Mediloop patient";

    const provider = getPrescriptionTrustProvider(currentAttestation.provider);
    const trustFlow = provider.enrichValidation(currentAttestation);
    const documentPreview = await buildDocumentPreviewForAttestation(
      currentAttestation,
    );

    return {
      valid:
        currentAttestation.status === PrescriptionDoctorAttestationStatus.PENDING ||
        currentAttestation.status === PrescriptionDoctorAttestationStatus.OPENED,
      status: currentAttestation.status,
      doctorEmail: currentAttestation.doctorEmail,
      patientName,
      uploadedAt: document?.createdAt ?? null,
      expiresAt: currentAttestation.expiresAt,
      attestedAt: currentAttestation.attestedAt,
      declinedAt: currentAttestation.declinedAt,
      trustFlow,
      documentPreview,
    };
  },

  async getDocumentViewUrlForToken(token: string): Promise<string> {
    const attestation = await assertAttestationTokenAllowsDocumentAccess(token);
    const preview = await buildDocumentPreviewForAttestation(attestation);
    if (!preview?.viewUrl) {
      throw new PrescriptionDoctorAttestationServiceError(
        "Document is not available",
        404,
        "document_not_found",
      );
    }
    return preview.viewUrl;
  },

  async attest(token: string, metadata?: Record<string, unknown> | null) {
    let attestation = await prescriptionDoctorAttestationRepository.getByToken(token);
    if (!attestation) {
      throw new PrescriptionDoctorAttestationServiceError(
        "Attestation link not found",
        404,
        "attestation_not_found",
      );
    }

    if (isExpired(attestation.expiresAt) &&
      (attestation.status === PrescriptionDoctorAttestationStatus.PENDING ||
        attestation.status === PrescriptionDoctorAttestationStatus.OPENED)) {
      await prescriptionDoctorAttestationRepository.markExpired(attestation.id);
      throw new PrescriptionDoctorAttestationServiceError(
        "Attestation link has expired",
        410,
        "attestation_expired",
      );
    }

    const providerId = parsePrescriptionTrustProviderId(attestation.provider);
    const provider = getPrescriptionTrustProvider(providerId);

    try {
      await provider.assertCanAttest({ attestation, requestMetadata: metadata });
    } catch (err) {
      throw serviceErrorFromUnknown(err);
    }

    try {
      return await finalizeDoctorAttestation({
        attestation,
        providerId,
        metadata,
      });
    } catch (err) {
      throw new PrescriptionDoctorAttestationServiceError(
        err instanceof Error ? err.message : "Attestation failed",
        409,
        "attestation_not_active",
      );
    }
  },

  async decline(token: string, metadata?: Record<string, unknown> | null) {
    const attestation = await prescriptionDoctorAttestationRepository.getByToken(
      token,
    );
    if (!attestation) {
      throw new PrescriptionDoctorAttestationServiceError(
        "Attestation link not found",
        404,
        "attestation_not_found",
      );
    }

    if (isExpired(attestation.expiresAt) &&
      (attestation.status === PrescriptionDoctorAttestationStatus.PENDING ||
        attestation.status === PrescriptionDoctorAttestationStatus.OPENED)) {
      await prescriptionDoctorAttestationRepository.markExpired(attestation.id);
      throw new PrescriptionDoctorAttestationServiceError(
        "Attestation link has expired",
        410,
        "attestation_expired",
      );
    }

    const providerId = parsePrescriptionTrustProviderId(attestation.provider);

    try {
      return await finalizeDoctorAttestationDecline({
        attestation,
        providerId,
        metadata,
      });
    } catch (err) {
      throw new PrescriptionDoctorAttestationServiceError(
        err instanceof Error ? err.message : "Decline failed",
        409,
        "attestation_not_active",
      );
    }
  },

  async handleProviderCallback(
    providerId: PrescriptionTrustProviderId,
    payload: Record<string, unknown>,
  ) {
    const provider = getPrescriptionTrustProvider(providerId);
    if (!provider.handleCallback) {
      throw new PrescriptionDoctorAttestationServiceError(
        "Provider does not support callbacks",
        501,
        "callback_not_supported",
      );
    }

    const result = await provider.handleCallback(payload);
    if (!result) {
      throw new PrescriptionDoctorAttestationServiceError(
        "Callback could not be processed",
        400,
        "invalid_callback",
      );
    }

    if (result.outcome === "declined") {
      return await this.decline(result.token, result.metadata ?? undefined);
    }
    return await this.attest(result.token, result.metadata ?? undefined);
  },
};
