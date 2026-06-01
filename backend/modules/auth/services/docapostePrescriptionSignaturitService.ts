import { config } from "../../../shared/config/env.ts";
import { kvStore } from "../../../shared/services/kvStore.ts";
import { prescriptionDoctorAttestationRepository } from "../../prescriptions/repositories/prescriptionDoctorAttestationRepository.ts";
import { prescriptionDocumentRepository } from "../../prescriptions/repositories/prescriptionDocumentRepository.ts";
import { completeDocapostePrescriptionSignatureFromSignaturit } from "../../prescriptions/trust/adapters/docapostePrescriptionTrustAdapter.ts";
import { parsePrescriptionTrustProviderId } from "../../prescriptions/trust/types/prescriptionTrustProvider.types.ts";
import {
  assertDocapostePrescriptionSignaturitReady,
  getDocaposteSignaturitConfig,
} from "./docaposteSignaturitConfig.ts";
import {
  createDocaposteSignaturitClient,
  type DocaposteSignaturitClient,
} from "./docaposteSignaturitClient.ts";

const SIGNATURIT_LOOKUP_TTL_MS = 7 * 24 * 60 * 60 * 1000;

export class DocapostePrescriptionSignaturitError extends Error {
  constructor(
    message: string,
    readonly status: number,
    readonly code: string,
  ) {
    super(message);
    this.name = "DocapostePrescriptionSignaturitError";
  }
}

type SignaturitAttestationLookup = {
  attestationId: string;
  token: string;
  doctorEmail: string;
};

function readSignaturitMetadata(
  attestationMetadata: Record<string, unknown> | null | undefined,
): { signatureRequestId?: string; signUrl?: string } | null {
  if (!attestationMetadata || typeof attestationMetadata !== "object") return null;
  const signaturit = attestationMetadata.signaturit;
  if (!signaturit || typeof signaturit !== "object") return null;
  const record = signaturit as Record<string, unknown>;
  return {
    signatureRequestId: typeof record.signatureRequestId === "string"
      ? record.signatureRequestId
      : undefined,
    signUrl: typeof record.signUrl === "string" ? record.signUrl : undefined,
  };
}

async function storeSignaturitLookup(
  signatureRequestId: string,
  lookup: SignaturitAttestationLookup,
) {
  await kvStore.set(["signaturit_prescription", signatureRequestId], lookup, {
    expireIn: SIGNATURIT_LOOKUP_TTL_MS,
  });
}

async function resolveAttestationLookup(
  signatureRequestId: string,
): Promise<SignaturitAttestationLookup | null> {
  return await kvStore.get<SignaturitAttestationLookup>([
    "signaturit_prescription",
    signatureRequestId,
  ]);
}

function buildAttestationText(input: {
  doctorEmail: string;
  patientName: string;
  token: string;
}): string {
  return [
    "Mediloop — Attestation de prescription papier",
    "",
    `Prescripteur: ${input.doctorEmail}`,
    `Patient: ${input.patientName}`,
    `Référence: ${input.token}`,
    `Date: ${new Date().toISOString()}`,
    "",
    "Ce document est signé via Signaturit pour confirmer l'identité du prescripteur",
    "avant l'attestation Mediloop. Il ne remplace pas une ordonnance sécurisée CPAM.",
  ].join("\n");
}

export async function initiateDocapostePrescriptionAttestationSigning(
  token: string,
  client: DocaposteSignaturitClient = createDocaposteSignaturitClient(),
): Promise<string> {
  assertDocapostePrescriptionSignaturitReady();

  const attestation = await prescriptionDoctorAttestationRepository.getByToken(token);
  if (!attestation) {
    throw new DocapostePrescriptionSignaturitError(
      "Attestation link not found",
      404,
      "attestation_not_found",
    );
  }

  if (parsePrescriptionTrustProviderId(attestation.provider) !== "docaposte") {
    throw new DocapostePrescriptionSignaturitError(
      "This attestation does not use Docaposte / Signaturit",
      409,
      "provider_mismatch",
    );
  }

  const existing = readSignaturitMetadata(
    attestation.attestationMetadata as Record<string, unknown> | null,
  );
  if (existing?.signUrl) {
    return existing.signUrl;
  }

  const document = await prescriptionDocumentRepository.getById(
    attestation.prescriptionDocumentId,
  );
  const patientName = document?.patientId ? "Mediloop patient" : "Mediloop patient";

  const frontendBase = (Deno.env.get("FRONTEND_URL") ?? config.FRONTEND_URL).replace(
    /\/$/,
    "",
  );
  const callbackUrl =
    `${frontendBase}/prescription-attest?token=${encodeURIComponent(token)}&signaturit_signed=1`;

  const created = await client.createUrlSignatureRequest({
    doctorEmail: attestation.doctorEmail,
    doctorName: attestation.doctorEmail.split("@")[0] || "Prescriber",
    attestationToken: token,
    attestationId: attestation.id,
    callbackUrl,
    attestationText: buildAttestationText({
      doctorEmail: attestation.doctorEmail,
      patientName,
      token,
    }),
  });

  await prescriptionDoctorAttestationRepository.updateAttestationMetadata(
    attestation.id,
    {
      signaturit: {
        signatureRequestId: created.signatureRequestId,
        signUrl: created.signUrl,
        createdAt: new Date().toISOString(),
      },
    },
  );
  await prescriptionDoctorAttestationRepository.updateExternalSession({
    id: attestation.id,
    externalReference: created.signatureRequestId,
  });

  await storeSignaturitLookup(created.signatureRequestId, {
    attestationId: attestation.id,
    token,
    doctorEmail: attestation.doctorEmail,
  });

  return created.signUrl;
}

export async function handleDocaposteSignaturitWebhook(
  payload: Record<string, unknown>,
): Promise<{ ok: true; signatureRequestId: string } | null> {
  assertDocapostePrescriptionSignaturitReady();

  const document = payload.document;
  const documentRecord = document && typeof document === "object"
    ? document as Record<string, unknown>
    : null;
  const signatureRequestId = String(
    payload.id ??
      documentRecord?.signature?.id ??
      documentRecord?.id ??
      payload.signature_id ??
      "",
  ).trim();
  if (!signatureRequestId) return null;

  const eventType = String(payload.type ?? payload.event ?? "").toLowerCase();
  const status = String(documentRecord?.status ?? payload.status ?? "").toLowerCase();
  const isSigned = eventType.includes("signed") ||
    eventType.includes("completed") ||
    status === "signed" ||
    status === "completed";
  if (!isSigned) return null;

  const lookup = await resolveAttestationLookup(signatureRequestId);
  if (!lookup) return null;

  await completeDocapostePrescriptionSignatureFromSignaturit({
    attestationId: lookup.attestationId,
    doctorEmail: lookup.doctorEmail,
    sessionId: signatureRequestId,
    verificationId: `SIG-${signatureRequestId.slice(0, 8).toUpperCase()}`,
    profile: {
      email: lookup.doctorEmail,
      signaturitSignatureRequestId: signatureRequestId,
    },
    externalReference: signatureRequestId,
  });

  return { ok: true, signatureRequestId };
}

export function getDocaposteSignaturitWebhookUrl(): string {
  return getDocaposteSignaturitConfig().webhookUrl;
}
