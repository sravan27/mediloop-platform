/**
 * Shared secured-artifact minting for manual secure() and refill-on-approve.
 */

import { OutboxRepository } from "../../shared/events/outboxRepository.ts";
import type { QueryRunner } from "../../../shared/services/transaction.ts";
import { logFhirAuditEvent } from "../../fhir/fhir.audit.ts";
import { SecuredPrescriptionArtifactRepository } from "../repositories/securedPrescriptionArtifactRepository.ts";
import { PrescriptionVerificationTokenRepository } from "../repositories/prescriptionVerificationTokenRepository.ts";
import { PrescriptionRepository } from "../repositories/prescriptionRepository.ts";
import type { PrescriptionActor } from "./prescriptionService.ts";
import type { Prescription, PrescriptionItem } from "../types/prescription.ts";
import type {
  Jurisdiction,
  OfficialSubmissionStatus,
} from "../types/statuses.ts";
import type { PrescriptionSigner } from "./signing/PrescriptionSigner.ts";

export interface SecuredMintPrepared {
  isReSecure: boolean;
  jurisdiction: Jurisdiction;
  officialSubmissionStatus: OfficialSubmissionStatus;
  payloadHash: string;
  expiresAt: string;
  opaqueToken: string;
  tokenHash: string;
  verificationUrl: string;
  canonical: Record<string, unknown>;
  manifest: Awaited<ReturnType<PrescriptionSigner["sign"]>>;
}

export interface SecuredMintTransactionResult {
  canonicalArtifactId: string;
  verificationUrl: string;
  verificationToken: string;
  payloadHash: string;
  jurisdiction: Jurisdiction;
  officialSubmissionStatus: OfficialSubmissionStatus;
  isReSecure: boolean;
}

export interface SecuredMintRefillContext {
  refillRequestId: string;
  recurringPlanId: string;
}

export async function mintSecuredPrescriptionInTransaction(
  deps: {
    rxRepo: PrescriptionRepository;
    artifactRepo: SecuredPrescriptionArtifactRepository;
    tokenRepo: PrescriptionVerificationTokenRepository;
    outbox: OutboxRepository;
    auditFn: typeof logFhirAuditEvent;
  },
  input: {
    actor: PrescriptionActor;
    rx: Prescription;
    prescriptionId: string;
    prepared: SecuredMintPrepared;
    runner: QueryRunner;
    refillContext?: SecuredMintRefillContext;
  },
): Promise<SecuredMintTransactionResult> {
  const { actor, rx, prescriptionId, prepared, runner, refillContext } = input;
  const {
    isReSecure,
    jurisdiction,
    officialSubmissionStatus,
    payloadHash,
    expiresAt,
    opaqueToken,
    tokenHash,
    verificationUrl,
    canonical,
    manifest,
  } = prepared;

  if (!isReSecure) {
    const updated = await deps.rxRepo.markMediloopSecured(
      prescriptionId,
      { jurisdiction, officialSubmissionStatus },
      runner,
    );
    if (!updated) {
      throw new Error("concurrent_status_change");
    }
  }

  const canonicalArtifact = await deps.artifactRepo.insert({
    prescriptionId,
    artifactType: "canonical_payload",
    payloadHash,
    signatureAlgorithm: manifest.signatureAlgorithm,
    signedByUserId: actor.userId,
    signedByMembershipId: actor.membershipId,
    professionalTenantId: actor.tenantId,
    jurisdiction,
    expiresAt,
    metadata: { canonical, ...(refillContext
      ? {
        refillRequestId: refillContext.refillRequestId,
        recurringPlanId: refillContext.recurringPlanId,
      }
      : {}) },
  }, runner);

  const supersededIds = await deps.artifactRepo.supersedeActiveArtifacts(
    prescriptionId,
    canonicalArtifact.id,
    runner,
  );
  if (supersededIds.length > 0) {
    await deps.tokenRepo.revokeByArtifactIds(supersededIds, runner);
    await deps.outbox.appendEvent({
      eventType: "prescription.secured_superseded",
      aggregateType: "prescription",
      aggregateId: prescriptionId,
      tenantId: actor.tenantId,
      payload: {
        prescriptionId,
        supersededArtifactIds: supersededIds,
        supersededByArtifactId: canonicalArtifact.id,
        refillRequestId: refillContext?.refillRequestId ?? null,
      },
      metadata: { membershipId: actor.membershipId, requestId: actor.requestId },
      correlationId: actor.requestId ?? null,
    }, runner);
  }

  await deps.artifactRepo.insert({
    prescriptionId,
    artifactType: "signature_manifest",
    payloadHash,
    signatureAlgorithm: manifest.signatureAlgorithm,
    signedByUserId: actor.userId,
    signedByMembershipId: actor.membershipId,
    professionalTenantId: actor.tenantId,
    jurisdiction,
    expiresAt,
    metadata: { manifest },
  }, runner);

  const qrArtifact = await deps.artifactRepo.insert({
    prescriptionId,
    artifactType: "verification_qr",
    payloadHash: tokenHash,
    signatureAlgorithm: null,
    signedByUserId: actor.userId,
    signedByMembershipId: actor.membershipId,
    professionalTenantId: actor.tenantId,
    jurisdiction,
    expiresAt,
    metadata: {
      verificationUrlPath: `/api/prescriptions/verify/${opaqueToken}`,
      note: "QR encodes URL only — no PHI in token. Not an official national QR.",
      ...(refillContext
        ? { refillRequestId: refillContext.refillRequestId }
        : {}),
    },
  }, runner);

  await deps.tokenRepo.insert({
    prescriptionId,
    artifactId: qrArtifact.id,
    tokenHash,
    expiresAt,
  }, runner);

  const securedEventType = refillContext
    ? "refill.secured_artifact_created"
    : "prescription.secured_created";

  await deps.outbox.appendEvent({
    eventType: securedEventType,
    aggregateType: refillContext ? "refill_request" : "prescription",
    aggregateId: refillContext?.refillRequestId ?? prescriptionId,
    tenantId: actor.tenantId,
    payload: {
      prescriptionId,
      payloadHash,
      jurisdiction,
      officialSubmissionStatus,
      canonicalArtifactId: canonicalArtifact.id,
      reSecured: isReSecure,
      ...(refillContext ?? {}),
    },
    metadata: { membershipId: actor.membershipId, requestId: actor.requestId },
    correlationId: actor.requestId ?? null,
  }, runner);

  const auditPurpose = refillContext
    ? "prescription.secured_refill_artifact_created"
    : (isReSecure ? "prescription.secured_recreated" : "prescription.secured_created");

  await deps.auditFn({
    actorUserId: actor.userId,
    tenantId: actor.tenantId,
    patientId: rx.patientId,
    prescriptionId,
    actorTenantId: actor.tenantId,
    actorRole: actor.role,
    purpose: auditPurpose,
    resourceType: refillContext ? "RefillRequest" : "Prescription",
    resourceId: refillContext?.refillRequestId ?? prescriptionId,
    action: "update",
    outcome: "success",
    ipAddress: actor.ipAddress,
    userAgent: actor.userAgent,
    metadata: {
      payloadHash,
      jurisdiction,
      supersededCount: supersededIds.length,
      canonicalArtifactId: canonicalArtifact.id,
      recurringPlanId: refillContext?.recurringPlanId ?? null,
    },
  }, { runner, propagateErrors: true });

  await deps.auditFn({
    actorUserId: actor.userId,
    tenantId: actor.tenantId,
    prescriptionId,
    actorTenantId: actor.tenantId,
    actorRole: actor.role,
    purpose: "prescription.verification_token_created",
    resourceType: "PrescriptionVerificationToken",
    resourceId: qrArtifact.id,
    action: "create",
    outcome: "success",
    ipAddress: actor.ipAddress,
    userAgent: actor.userAgent,
    metadata: { tokenHashPrefix: tokenHash.slice(0, 8) },
  }, { runner, propagateErrors: true });

  return {
    canonicalArtifactId: canonicalArtifact.id,
    verificationUrl,
    verificationToken: opaqueToken,
    payloadHash,
    jurisdiction,
    officialSubmissionStatus,
    isReSecure,
  };
}

export function verificationBaseUrlForMint(): string {
  return (
    Deno.env.get("MEDILOOP_PUBLIC_API_BASE") ??
      Deno.env.get("PUBLIC_API_BASE") ??
      ""
  );
}

export function generateOpaqueVerificationToken(): string {
  const bytes = new Uint8Array(32);
  crypto.getRandomValues(bytes);
  let binary = "";
  for (const b of bytes) binary += String.fromCharCode(b);
  const b64 = btoa(binary);
  return b64.replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
}
