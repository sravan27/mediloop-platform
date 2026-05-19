/**

 * Mediloop secured prescription layer (Level 2).

 *

 * FHIR alignment (future): MedicationRequest remains the clinical source of truth.

 * Secured artifacts may later map to DocumentReference; revocation/supersession

 * should update DocumentReference.status when that integration ships.

 */



import { postgresService } from "../../../shared/services/postgresService.ts";

import { OutboxRepository } from "../../shared/events/outboxRepository.ts";

import {

  type QueryRunner,

  withTransaction,

} from "../../../shared/services/transaction.ts";

import { logFhirAuditEvent } from "../../fhir/fhir.audit.ts";

import { PrescriptionRepository } from "../repositories/prescriptionRepository.ts";
import { refillRequestRepository } from "../repositories/refillRequestRepository.ts";

import { SecuredPrescriptionArtifactRepository } from "../repositories/securedPrescriptionArtifactRepository.ts";

import { PrescriptionVerificationTokenRepository } from "../repositories/prescriptionVerificationTokenRepository.ts";

import {

  PrescriptionVerificationAttemptRepository,

  type VerificationChannel,

} from "../repositories/prescriptionVerificationAttemptRepository.ts";

import { PrescriptionServiceError } from "./errors.ts";

import type { PrescriptionActor, WithTransactionFn } from "./prescriptionService.ts";

import { isVisibleToActor } from "./visibility.ts";

import { buildSecuredCanonicalPayload } from "./securedCanonicalBuilder.ts";

import { hashCanonicalValue, hashTokenOpaque } from "./canonicalJson.ts";

import type { PrescriptionSigner } from "./signing/PrescriptionSigner.ts";

import {

  isLocalDevSignerEnabled,

  localDevPrescriptionSigner,

} from "./signing/LocalDevPrescriptionSigner.ts";

import { computeSecuredArtifactExpiresAt } from "./securedPrescriptionExpiry.ts";

import {

  findLatestActiveCanonical,

  isSupersededArtifact,

  resolveArtifactLifecycleStatus,

} from "./securedArtifactStatus.ts";

import {

  jurisdictionFromCountryCode,

  type AuthenticatedVerificationResponse,

  type PublicVerificationResponse,

  type PublicVerificationResult,

  type SecurePrescriptionResult,

  type SecuredArtifactSummary,

  type SecuredPrescriptionArtifact,

} from "../types/securedPrescription.ts";

import {

  resolveOfficialSubmissionStatusForJurisdiction,

} from "../adapters/officialPrescriptionAdapters.ts";

import type { Prescription } from "../types/prescription.ts";



const PRESCRIBER_ROLES = new Set([

  "doctor",

  "veterinarian",

  "dentist",

  "midwife",

  "cabinet_owner",

  "doctor_owner",

]);



const PHARMACY_ROLES = new Set(["pharmacist", "pharmacy_owner"]);



const SIGNED_PDF_PLACEHOLDER_NOTE =

  "Signed PDF generation is not enabled. Future secured artifacts may include signed_pdf and a FHIR DocumentReference.";



export type WithTransactionFnType = WithTransactionFn;



export interface VerifyContext {

  ipAddress?: string | null;

  userAgent?: string | null;

}



function assertUuid(id: string, field: string): void {

  const UUID_RE =

    /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

  if (!UUID_RE.test(id.trim())) {

    throw PrescriptionServiceError.badRequest("invalid_id", `${field} must be a UUID.`);

  }

}



function generateOpaqueToken(): string {

  const bytes = new Uint8Array(32);

  crypto.getRandomValues(bytes);

  return base64UrlEncode(bytes);

}



function base64UrlEncode(bytes: Uint8Array): string {

  let binary = "";

  for (const b of bytes) binary += String.fromCharCode(b);

  const b64 = btoa(binary);

  return b64.replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");

}



function verificationBaseUrl(): string {

  return (

    Deno.env.get("MEDILOOP_PUBLIC_API_BASE") ??

    Deno.env.get("PUBLIC_API_BASE") ??

    ""

  );

}



function emptyVerification(

  result: PublicVerificationResult,

): PublicVerificationResponse {

  return {

    result,

    prescriptionStatus: null,

    issuedAt: null,

    expiresAt: null,

    prescriberOrganizationName: null,

  };

}



function toArtifactSummary(

  artifact: SecuredPrescriptionArtifact,

): SecuredArtifactSummary {

  const meta = artifact.metadata ?? {};

  return {

    id: artifact.id,

    artifactType: artifact.artifactType,

    status: resolveArtifactLifecycleStatus(artifact),

    createdAt: artifact.createdAt,

    expiresAt: artifact.expiresAt,

    revokedAt: artifact.revokedAt,

    supersededByArtifactId: typeof meta.supersededByArtifactId === "string"

      ? meta.supersededByArtifactId

      : null,

    hasSignedPdf: artifact.artifactType === "signed_pdf",

  };

}



function verificationChannelForActor(

  actor: PrescriptionActor,

): VerificationChannel {

  if (PHARMACY_ROLES.has(actor.role.toLowerCase())) {

    return "authenticated_pharmacy";

  }

  if (PRESCRIBER_ROLES.has(actor.role.toLowerCase())) {

    return "authenticated_prescriber";

  }

  return "authenticated_patient";

}



export class SecuredPrescriptionService {

  constructor(

    private readonly rxRepo: PrescriptionRepository = new PrescriptionRepository(),

    private readonly artifactRepo: SecuredPrescriptionArtifactRepository =

      new SecuredPrescriptionArtifactRepository(),

    private readonly tokenRepo: PrescriptionVerificationTokenRepository =

      new PrescriptionVerificationTokenRepository(),

    private readonly attemptRepo: PrescriptionVerificationAttemptRepository =

      new PrescriptionVerificationAttemptRepository(),

    private readonly outbox: OutboxRepository = new OutboxRepository(),

    private readonly signer: PrescriptionSigner = localDevPrescriptionSigner,

    private readonly txRunner: WithTransactionFnType = withTransaction,

    private readonly auditFn: typeof logFhirAuditEvent = logFhirAuditEvent,

  ) {}



  async secure(

    actor: PrescriptionActor,

    prescriptionId: string,

  ): Promise<SecurePrescriptionResult> {

    this.requirePrescriber(actor);

    assertUuid(prescriptionId, "prescriptionId");



    if (!isLocalDevSignerEnabled()) {

      throw PrescriptionServiceError.conflict(

        "signer_unavailable",

        "Secured prescription signing is not configured for this environment.",

      );

    }



    const rx = await this.rxRepo.findById(prescriptionId);

    if (!rx || !this.canPrescriberMutate(rx, actor)) {

      throw PrescriptionServiceError.notFound(

        "prescription_not_found",

        "Prescription not found.",

      );

    }

    if (rx.status !== "signed") {

      throw PrescriptionServiceError.conflict(

        "prescription_not_signed",

        "Only signed prescriptions can be secured.",

      );

    }



    const items = await this.rxRepo.listItems(prescriptionId);

    if (items.length === 0) {

      throw PrescriptionServiceError.conflict(

        "prescription_has_no_items",

        "Cannot secure a prescription with no items.",

      );

    }



    const isReSecure = rx.prescriptionSecurityLevel === "mediloop_secured";

    const jurisdiction = rx.jurisdiction ?? jurisdictionFromCountryCode(rx.countryCode);

    const officialSubmissionStatus = resolveOfficialSubmissionStatusForJurisdiction(

      jurisdiction,

    );

    const previousHash = await this.artifactRepo.findLatestCanonicalHash(prescriptionId);

    const canonical = buildSecuredCanonicalPayload(rx, items, previousHash);

    const payloadHash = await hashCanonicalValue(canonical);

    const signedAt = new Date().toISOString();

    const manifest = await this.signer.sign({

      payloadHash,

      prescriptionId: rx.id,

      signedAt,

    });



    const expiresAt = computeSecuredArtifactExpiresAt(rx, items, jurisdiction);

    const opaqueToken = generateOpaqueToken();

    const tokenHash = await hashTokenOpaque(opaqueToken);

    const verificationUrl = `${verificationBaseUrl()}/api/prescriptions/verify/${opaqueToken}`;



    return await this.txRunner(async (runner) => {

      if (!isReSecure) {

        const updated = await this.rxRepo.markMediloopSecured(

          prescriptionId,

          { jurisdiction, officialSubmissionStatus },

          runner,

        );

        if (!updated) {

          throw PrescriptionServiceError.conflict(

            "concurrent_status_change",

            "Prescription could not be secured — refresh and try again.",

          );

        }

      }



      const canonicalArtifact = await this.artifactRepo.insert({

        prescriptionId,

        artifactType: "canonical_payload",

        payloadHash,

        signatureAlgorithm: manifest.signatureAlgorithm,

        signedByUserId: actor.userId,

        signedByMembershipId: actor.membershipId,

        professionalTenantId: actor.tenantId,

        jurisdiction,

        expiresAt,

        metadata: { canonical },

      }, runner);



      const supersededIds = await this.artifactRepo.supersedeActiveArtifacts(

        prescriptionId,

        canonicalArtifact.id,

        runner,

      );

      if (supersededIds.length > 0) {

        await this.tokenRepo.revokeByArtifactIds(supersededIds, runner);

        await this.outbox.appendEvent({

          eventType: "prescription.secured_superseded",

          aggregateType: "prescription",

          aggregateId: prescriptionId,

          tenantId: actor.tenantId,

          payload: {

            prescriptionId,

            supersededArtifactIds: supersededIds,

            supersededByArtifactId: canonicalArtifact.id,

          },

          metadata: { membershipId: actor.membershipId, requestId: actor.requestId },

          correlationId: actor.requestId ?? null,

        }, runner);

      }



      await this.artifactRepo.insert({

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



      const qrArtifact = await this.artifactRepo.insert({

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

        },

      }, runner);



      await this.tokenRepo.insert({

        prescriptionId,

        artifactId: qrArtifact.id,

        tokenHash,

        expiresAt,

      }, runner);



      await this.outbox.appendEvent({

        eventType: "prescription.secured_created",

        aggregateType: "prescription",

        aggregateId: prescriptionId,

        tenantId: actor.tenantId,

        payload: {

          prescriptionId,

          payloadHash,

          jurisdiction,

          officialSubmissionStatus,

          canonicalArtifactId: canonicalArtifact.id,

          reSecured: isReSecure,

        },

        metadata: { membershipId: actor.membershipId, requestId: actor.requestId },

        correlationId: actor.requestId ?? null,

      }, runner);



      await this.auditFn({

        actorUserId: actor.userId,

        tenantId: actor.tenantId,

        patientId: rx.patientId,

        prescriptionId,

        actorTenantId: actor.tenantId,

        actorRole: actor.role,

        purpose: isReSecure

          ? "prescription.secured_recreated"

          : "prescription.secured_created",

        resourceType: "Prescription",

        resourceId: prescriptionId,

        action: "update",

        outcome: "success",

        ipAddress: actor.ipAddress,

        userAgent: actor.userAgent,

        metadata: { payloadHash, jurisdiction, supersededCount: supersededIds.length },

      }, { runner, propagateErrors: true });



      await this.auditFn({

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



      const artifacts = await this.artifactRepo.listByPrescriptionId(

        prescriptionId,

        runner,

      );



      return {

        prescriptionId,

        securityLevel: "mediloop_secured",

        jurisdiction,

        officialSubmissionStatus,

        payloadHash,

        verificationUrl,

        verificationToken: opaqueToken,

        artifacts,

      };

    });

  }



  async revokeArtifact(

    actor: PrescriptionActor,

    prescriptionId: string,

    artifactId: string,

  ): Promise<{ revokedArtifactIds: string[] }> {

    this.requirePrescriber(actor);

    assertUuid(prescriptionId, "prescriptionId");

    assertUuid(artifactId, "artifactId");



    const rx = await this.rxRepo.findById(prescriptionId);

    if (!rx || !this.canPrescriberMutate(rx, actor)) {

      throw PrescriptionServiceError.notFound(

        "prescription_not_found",

        "Prescription not found.",

      );

    }

    if (rx.prescriptionSecurityLevel !== "mediloop_secured") {

      throw PrescriptionServiceError.conflict(

        "not_secured",

        "Prescription does not have a secured layer.",

      );

    }



    const artifact = await this.artifactRepo.findById(artifactId);

    if (!artifact || artifact.prescriptionId !== prescriptionId) {

      throw PrescriptionServiceError.notFound(

        "artifact_not_found",

        "Secured artifact not found.",

      );

    }

    if (isSupersededArtifact(artifact)) {

      throw PrescriptionServiceError.conflict(

        "artifact_already_superseded",

        "Cannot revoke a superseded artifact.",

      );

    }



    return await this.txRunner(async (runner) => {

      const revoked = await this.artifactRepo.revokeArtifact(artifactId, runner);

      if (!revoked) {

        throw PrescriptionServiceError.notFound(

          "artifact_not_found",

          "Secured artifact not found.",

        );

      }



      const allRevoked = await this.artifactRepo.revokeAllForPrescription(

        prescriptionId,

        runner,

      );

      await this.tokenRepo.revokeByPrescriptionId(prescriptionId, runner);

      const cancelledRefillIds = await refillRequestRepository
        .cancelPendingForPrescription(prescriptionId, runner);
      if (cancelledRefillIds.length > 0) {
        await this.outbox.appendEvent({
          eventType: "prescription.secured_refill_authorizations_invalidated",
          aggregateType: "prescription",
          aggregateId: prescriptionId,
          tenantId: actor.tenantId,
          payload: {
            prescriptionId,
            cancelledRefillRequestIds: cancelledRefillIds,
            revokedArtifactIds: allRevoked,
          },
          metadata: { membershipId: actor.membershipId, requestId: actor.requestId },
          correlationId: actor.requestId ?? null,
        }, runner);
      }

      await this.outbox.appendEvent({

        eventType: "prescription.secured_revoked",

        aggregateType: "prescription",

        aggregateId: prescriptionId,

        tenantId: actor.tenantId,

        payload: {

          prescriptionId,

          artifactId,

          revokedArtifactIds: allRevoked,

        },

        metadata: { membershipId: actor.membershipId, requestId: actor.requestId },

        correlationId: actor.requestId ?? null,

      }, runner);



      await this.auditFn({

        actorUserId: actor.userId,

        tenantId: actor.tenantId,

        patientId: rx.patientId,

        prescriptionId,

        actorTenantId: actor.tenantId,

        actorRole: actor.role,

        purpose: "prescription.secured_revoked",

        resourceType: "SecuredPrescriptionArtifact",

        resourceId: artifactId,

        action: "update",

        outcome: "success",

        ipAddress: actor.ipAddress,

        userAgent: actor.userAgent,

        metadata: { revokedArtifactIds: allRevoked },

      }, { runner, propagateErrors: true });



      return { revokedArtifactIds: allRevoked };

    });

  }



  async listArtifacts(

    actor: PrescriptionActor,

    prescriptionId: string,

  ): Promise<SecuredArtifactSummary[]> {

    assertUuid(prescriptionId, "prescriptionId");

    const rx = await this.rxRepo.findById(prescriptionId);

    if (!rx || !(await this.canReadSecured(rx, actor))) {

      throw PrescriptionServiceError.notFound(

        "prescription_not_found",

        "Prescription not found.",

      );

    }

    const artifacts = await this.artifactRepo.listByPrescriptionId(prescriptionId);

    return artifacts.map(toArtifactSummary);

  }



  async verifyPublic(

    token: string,

    ctx: VerifyContext = {},

  ): Promise<PublicVerificationResponse> {

    const { result, rx, row, artifact } = await this.resolveTokenVerification(token);

    await this.logVerificationAttempt({

      result,

      prescriptionId: row?.prescriptionId ?? null,

      artifactId: row?.artifactId ?? artifact?.id ?? null,

      tokenHash: row?.tokenHash ?? null,

      channel: "public",

      actor: null,

      ctx,

    });



    if (result !== "valid" || !rx) {

      return emptyVerification(result);

    }



    const orgName = await this.lookupTenantName(rx.professionalTenantId);

    return {

      result: "valid",

      prescriptionStatus: rx.status,

      issuedAt: rx.signedAt,

      expiresAt: artifact?.expiresAt ?? rx.expiresAt ?? row?.expiresAt ?? null,

      prescriberOrganizationName: orgName,

    };

  }



  async verifyAuthenticated(

    actor: PrescriptionActor,

    prescriptionId: string,

    ctx: VerifyContext = {},

  ): Promise<AuthenticatedVerificationResponse> {

    assertUuid(prescriptionId, "prescriptionId");

    const rx = await this.rxRepo.findById(prescriptionId);

    if (!rx || !(await this.canReadSecured(rx, actor))) {

      throw PrescriptionServiceError.notFound(

        "prescription_not_found",

        "Prescription not found.",

      );

    }



    if (rx.prescriptionSecurityLevel !== "mediloop_secured") {

      const result: PublicVerificationResult = "not_found";

      await this.logVerificationAttempt({

        result,

        prescriptionId,

        artifactId: null,

        tokenHash: null,

        channel: verificationChannelForActor(actor),

        actor,

        ctx,

      });

      return this.buildAuthenticatedResponse(rx, null, result, []);

    }



    const artifacts = await this.artifactRepo.listByPrescriptionId(prescriptionId);

    const canonical = findLatestActiveCanonical(artifacts);

    const artifactStatus = canonical

      ? resolveArtifactLifecycleStatus(canonical)

      : ("not_found" as PublicVerificationResult);

    const result = artifactStatus;



    await this.logVerificationAttempt({

      result,

      prescriptionId,

      artifactId: canonical?.id ?? null,

      tokenHash: null,

      channel: verificationChannelForActor(actor),

      actor,

      ctx,

    });



    return this.buildAuthenticatedResponse(rx, canonical, result, artifacts);

  }



  private buildAuthenticatedResponse(

    rx: Prescription,

    canonical: SecuredPrescriptionArtifact | null,

    result: PublicVerificationResult,

    artifacts: SecuredPrescriptionArtifact[],

  ): AuthenticatedVerificationResponse {

    const meta = canonical?.metadata ?? {};

    const canonicalPayload = meta.canonical as { items?: unknown[] } | undefined;

    const lineItemCount = Array.isArray(canonicalPayload?.items)

      ? canonicalPayload.items.length

      : null;



    return {

      result,

      prescriptionId: rx.id,

      artifactId: canonical?.id ?? null,

      artifactStatus: canonical

        ? resolveArtifactLifecycleStatus(canonical)

        : result,

      jurisdiction: canonical?.jurisdiction ?? rx.jurisdiction ?? null,

      createdAt: canonical?.createdAt ?? null,

      expiresAt: canonical?.expiresAt ?? rx.expiresAt ?? null,

      payloadHashPrefix: canonical?.payloadHash?.slice(0, 8) ?? null,

      lineItemCount,

      prescriptionStatus: rx.status,

      officialSubmissionStatus: rx.officialSubmissionStatus ?? null,

      hasSignedPdfArtifact: artifacts.some((a) => a.artifactType === "signed_pdf"),

      signedPdfPlaceholderNote: SIGNED_PDF_PLACEHOLDER_NOTE,

    };

  }



  private async resolveTokenVerification(

    token: string,

  ): Promise<{

    result: PublicVerificationResult;

    rx: Prescription | null;

    row: Awaited<ReturnType<PrescriptionVerificationTokenRepository["findByTokenHash"]>>;

    artifact: SecuredPrescriptionArtifact | null;

  }> {

    const trimmed = token?.trim();

    if (!trimmed || trimmed.length < 16 || trimmed.length > 128) {

      return { result: "not_found", rx: null, row: null, artifact: null };

    }

    if (/[?#&=\s]/.test(trimmed)) {

      return { result: "not_found", rx: null, row: null, artifact: null };

    }



    const tokenHash = await hashTokenOpaque(trimmed);

    const row = await this.tokenRepo.findByTokenHash(tokenHash);

    if (!row) {

      return { result: "not_found", rx: null, row: null, artifact: null };

    }



    const artifact = await this.artifactRepo.findById(row.artifactId);

    if (artifact) {

      const artifactStatus = resolveArtifactLifecycleStatus(artifact);

      if (artifactStatus !== "valid") {

        return { result: artifactStatus, rx: null, row, artifact };

      }

    }



    if (row.revokedAt) {

      return { result: "revoked", rx: null, row, artifact };

    }



    const now = Date.now();

    if (Date.parse(row.expiresAt) < now) {

      return { result: "expired", rx: null, row, artifact };

    }

    if (artifact?.expiresAt && Date.parse(artifact.expiresAt) < now) {

      return { result: "expired", rx: null, row, artifact };

    }



    const rx = await this.rxRepo.findById(row.prescriptionId);

    if (!rx || rx.prescriptionSecurityLevel !== "mediloop_secured") {

      return { result: "not_found", rx: null, row, artifact };

    }



    return { result: "valid", rx, row, artifact };

  }



  private async logVerificationAttempt(input: {

    result: PublicVerificationResult;

    prescriptionId: string | null;

    artifactId: string | null;

    tokenHash: string | null;

    channel: VerificationChannel;

    actor: PrescriptionActor | null;

    ctx: VerifyContext;

  }): Promise<void> {

    try {

      await this.attemptRepo.log({

        prescriptionId: input.prescriptionId,

        artifactId: input.artifactId,

        tokenHashPrefix: input.tokenHash?.slice(0, 8) ?? null,

        verificationResult: input.result,

        verificationChannel: input.channel,

        actorUserId: input.actor?.userId ?? null,

        actorTenantId: input.actor?.tenantId ?? null,

        ipAddress: input.ctx.ipAddress ?? null,

        userAgent: input.ctx.userAgent ?? null,

      });

    } catch (e) {

      console.warn("[securedPrescription] verification attempt log failed:", e);

    }

  }



  private async lookupTenantName(tenantId: string): Promise<string | null> {

    try {

      const { rows } = await postgresService.query(

        `SELECT name FROM public.tenants WHERE id = $1::uuid LIMIT 1`,

        [tenantId],

      );

      if (!rows.length) return null;

      return String((rows[0] as { name: string }).name);

    } catch {

      return null;

    }

  }



  private requirePrescriber(actor: PrescriptionActor): void {

    if (!actor.userId || !actor.tenantId || !actor.membershipId) {

      throw PrescriptionServiceError.unauthorized(

        "missing_active_context",

        "An active prescriber workspace is required.",

      );

    }

    if (!PRESCRIBER_ROLES.has(actor.role.toLowerCase())) {

      throw PrescriptionServiceError.forbidden(

        "role_cannot_prescribe",

        "Only prescribers can manage secured prescriptions.",

      );

    }

  }



  private canPrescriberMutate(rx: Prescription, actor: PrescriptionActor): boolean {

    return rx.prescriberUserId === actor.userId &&

      rx.professionalTenantId === actor.tenantId;

  }



  private async canReadSecured(

    rx: Prescription,

    actor: PrescriptionActor,

  ): Promise<boolean> {

    if (isVisibleToActor(rx, actor)) return true;

    if (!PHARMACY_ROLES.has(actor.role.toLowerCase()) || !actor.tenantId) {

      return false;

    }

    const { rows } = await postgresService.query(

      `SELECT 1 FROM pharmacy_prescription_inbox

       WHERE prescription_id = $1 AND pharmacy_tenant_id = $2

       LIMIT 1`,

      [rx.id, actor.tenantId],

    );

    return rows.length > 0;

  }

}



export const securedPrescriptionService = new SecuredPrescriptionService();


