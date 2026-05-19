/**
 * Mint secured artifacts during refill approval (same transaction as approval).
 */

import type { QueryRunner } from "../../../shared/services/transaction.ts";
import { PrescriptionRepository } from "../repositories/prescriptionRepository.ts";
import { SecuredPrescriptionArtifactRepository } from "../repositories/securedPrescriptionArtifactRepository.ts";
import { PrescriptionVerificationTokenRepository } from "../repositories/prescriptionVerificationTokenRepository.ts";
import { OutboxRepository } from "../../shared/events/outboxRepository.ts";
import { logFhirAuditEvent } from "../../fhir/fhir.audit.ts";
import { PrescriptionServiceError } from "./errors.ts";
import type { PrescriptionActor } from "./prescriptionService.ts";
import { buildSecuredCanonicalPayload } from "./securedCanonicalBuilder.ts";
import { hashCanonicalValue, hashTokenOpaque } from "./canonicalJson.ts";
import { computeSecuredArtifactExpiresAt } from "./securedPrescriptionExpiry.ts";
import {
  jurisdictionFromCountryCode,
} from "../types/securedPrescription.ts";
import {
  resolveOfficialSubmissionStatusForJurisdiction,
} from "../adapters/officialPrescriptionAdapters.ts";
import {
  isLocalDevSignerEnabled,
  localDevPrescriptionSigner,
} from "./signing/LocalDevPrescriptionSigner.ts";
import type { PrescriptionSigner } from "./signing/PrescriptionSigner.ts";
import {
  generateOpaqueVerificationToken,
  mintSecuredPrescriptionInTransaction,
  verificationBaseUrlForMint,
  type SecuredMintRefillContext,
} from "./securedPrescriptionMintService.ts";

const UUID_RE =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

function assertUuid(id: string, field: string): void {
  if (!UUID_RE.test(id.trim())) {
    throw PrescriptionServiceError.badRequest("invalid_id", `${field} must be a UUID.`);
  }
}

export class SecuredPrescriptionRefillMintService {
  constructor(
    private readonly rxRepo: PrescriptionRepository = new PrescriptionRepository(),
    private readonly artifactRepo: SecuredPrescriptionArtifactRepository =
      new SecuredPrescriptionArtifactRepository(),
    private readonly tokenRepo: PrescriptionVerificationTokenRepository =
      new PrescriptionVerificationTokenRepository(),
    private readonly outbox: OutboxRepository = new OutboxRepository(),
    private readonly signer: PrescriptionSigner = localDevPrescriptionSigner,
    private readonly auditFn: typeof logFhirAuditEvent = logFhirAuditEvent,
  ) {}

  async hasSourceSecuredArtifact(prescriptionId: string): Promise<boolean> {
    const hash = await this.artifactRepo.findLatestCanonicalHash(prescriptionId);
    return hash != null;
  }

  /**
   * Mint a new canonical secured artifact inside an existing approval transaction.
   * Throws when signing is unavailable or prescription cannot be secured.
   */
  async mintOnRefillApproval(
    actor: PrescriptionActor,
    prescriptionId: string,
    runner: QueryRunner,
    context: SecuredMintRefillContext,
  ): Promise<{ artifactId: string }> {
    assertUuid(prescriptionId, "prescriptionId");

    if (!isLocalDevSignerEnabled()) {
      throw PrescriptionServiceError.conflict(
        "signer_unavailable",
        "Secured prescription signing is not configured for this environment.",
      );
    }

    const rx = await this.rxRepo.findById(prescriptionId);
    if (!rx || rx.professionalTenantId !== actor.tenantId) {
      throw PrescriptionServiceError.notFound(
        "prescription_not_found",
        "Prescription not found.",
      );
    }
    if (rx.status !== "signed" && rx.status !== "sent_to_pharmacy" &&
      rx.status !== "partially_fulfilled" && rx.status !== "fulfilled") {
      throw PrescriptionServiceError.conflict(
        "prescription_not_signed",
        "Only signed prescriptions can receive secured refill artifacts.",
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
    const opaqueToken = generateOpaqueVerificationToken();
    const tokenHash = await hashTokenOpaque(opaqueToken);
    const verificationUrl =
      `${verificationBaseUrlForMint()}/api/prescriptions/verify/${opaqueToken}`;

    const result = await mintSecuredPrescriptionInTransaction(
      {
        rxRepo: this.rxRepo,
        artifactRepo: this.artifactRepo,
        tokenRepo: this.tokenRepo,
        outbox: this.outbox,
        auditFn: this.auditFn,
      },
      {
        actor,
        rx,
        prescriptionId,
        prepared: {
          isReSecure,
          jurisdiction,
          officialSubmissionStatus,
          payloadHash,
          expiresAt,
          opaqueToken,
          tokenHash,
          verificationUrl,
          canonical: canonical as unknown as Record<string, unknown>,
          manifest,
        },
        runner,
        refillContext: context,
      },
    );

    return { artifactId: result.canonicalArtifactId };
  }
}

export const securedPrescriptionRefillMintService =
  new SecuredPrescriptionRefillMintService();
