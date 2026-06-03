import { nationalProviderLinkRepository } from "../repositories/nationalProviderLinkRepository.ts";
import {
  type NationalJurisdiction,
  type NationalProviderLinkDto,
  rowToDto,
} from "../types/nationalProviderLink.ts";
import { auditNationalProviderEvent } from "./nationalProviderAudit.ts";
import { nationalProviderVerifier } from "./nationalProviderVerifier.ts";

export class NationalBillingServiceError extends Error {
  constructor(
    readonly status: number,
    readonly code: string,
    message: string,
  ) {
    super(message);
    this.name = "NationalBillingServiceError";
  }
}

const PROFESSIONAL_ROLES = new Set([
  "pharmacist",
  "pharmacy_manager",
  "doctor",
  "nurse",
]);

function normalizeId(value: unknown, field: string): string {
  const s = typeof value === "string" ? value.trim() : "";
  if (!s || s.length > 128) {
    throw new NationalBillingServiceError(
      400,
      "invalid_field",
      `${field} is required (max 128 characters).`,
    );
  }
  return s;
}

export class NationalBillingService {
  constructor(
    private readonly repo = nationalProviderLinkRepository,
  ) {}

  assertProfessionalRole(role: string): void {
    const r = role.trim().toLowerCase();
    if (!PROFESSIONAL_ROLES.has(r) && r !== "superadmin") {
      throw new NationalBillingServiceError(
        403,
        "role_forbidden",
        "National billing is only available to professional workspaces.",
      );
    }
  }

  async getStatus(tenantId: string): Promise<NationalProviderLinkDto> {
    const row = await this.repo.findByTenantId(tenantId);
    if (!row) {
      return {
        id: "",
        tenantId,
        jurisdiction: "LU",
        nationalProviderId: null,
        nationalEstablishmentId: null,
        nationalLinkStatus: "not_linked",
        verifiedAt: null,
        lastCheckedAt: null,
        verificationSource: null,
        verificationNotes: null,
        updatedAt: new Date().toISOString(),
      };
    }
    return rowToDto(row);
  }

  async requestLink(input: {
    tenantId: string;
    actorUserId: string;
    jurisdiction: NationalJurisdiction;
    nationalProviderId: string;
    nationalEstablishmentId: string | null;
    ipAddress?: string;
    userAgent?: string;
  }): Promise<NationalProviderLinkDto> {
    if (input.jurisdiction === "FR") {
      throw new NationalBillingServiceError(
        400,
        "fr_not_supported",
        "France national billing linking is not available yet.",
      );
    }

    const providerId = normalizeId(input.nationalProviderId, "nationalProviderId");
    const establishmentId = input.nationalEstablishmentId?.trim() || null;

    const verifierOutcome = await nationalProviderVerifier.verify({
      jurisdiction: input.jurisdiction,
      nationalProviderId: providerId,
      nationalEstablishmentId: establishmentId,
    });

    let status: "pending_verification" | "linked" | "not_linked" =
      "pending_verification";
    let verifiedAt: string | null = null;
    let verificationSource: string | null = "disabled_verifier";
    let verificationNotes: string | null = null;
    let auditEvent: "national_provider.link_requested" |
      "national_provider.verification_failed" = "national_provider.link_requested";

    if (verifierOutcome.result === "verified") {
      status = "linked";
      verifiedAt = new Date().toISOString();
      verificationSource = verifierOutcome.verificationSource;
    } else if (verifierOutcome.result === "failed") {
      status = "not_linked";
      verificationNotes = verifierOutcome.reason;
      auditEvent = "national_provider.verification_failed";
    } else {
      verificationNotes = verifierOutcome.reason;
    }

    const row = await this.repo.upsertLinkRequest({
      tenantId: input.tenantId,
      jurisdiction: input.jurisdiction,
      nationalProviderId: providerId,
      nationalEstablishmentId: establishmentId,
      status,
      verificationSource,
      verificationNotes,
      verifiedAt,
    });

    await auditNationalProviderEvent({
      actorUserId: input.actorUserId,
      tenantId: input.tenantId,
      linkId: row.id,
      event: auditEvent,
      ipAddress: input.ipAddress,
      userAgent: input.userAgent,
      metadata: {
        jurisdiction: input.jurisdiction,
        national_link_status: status,
      },
    });

    if (status === "linked") {
      await auditNationalProviderEvent({
        actorUserId: input.actorUserId,
        tenantId: input.tenantId,
        linkId: row.id,
        event: "national_provider.verified",
        ipAddress: input.ipAddress,
        userAgent: input.userAgent,
        metadata: { verification_source: verificationSource },
      });
    }

    return rowToDto(row);
  }

  async adminVerify(input: {
    tenantId: string;
    actorUserId: string;
    notes?: string | null;
    ipAddress?: string;
    userAgent?: string;
  }): Promise<NationalProviderLinkDto> {
    const existing = await this.repo.findByTenantId(input.tenantId);
    if (!existing?.national_provider_id) {
      throw new NationalBillingServiceError(
        404,
        "link_not_found",
        "No national provider link request exists for this tenant.",
      );
    }

    const row = await this.repo.updateStatus({
      tenantId: input.tenantId,
      status: "linked",
      verifiedAt: new Date().toISOString(),
      verificationSource: "manual_admin",
      verificationNotes: input.notes?.trim() || existing.verification_notes,
    });

    if (!row) {
      throw new NationalBillingServiceError(
        404,
        "link_not_found",
        "National provider link not found.",
      );
    }

    await auditNationalProviderEvent({
      actorUserId: input.actorUserId,
      tenantId: input.tenantId,
      linkId: row.id,
      event: "national_provider.verified",
      ipAddress: input.ipAddress,
      userAgent: input.userAgent,
      metadata: { verification_source: "manual_admin" },
    });

    return rowToDto(row);
  }

  async adminSuspend(input: {
    tenantId: string;
    actorUserId: string;
    notes?: string | null;
    ipAddress?: string;
    userAgent?: string;
  }): Promise<NationalProviderLinkDto> {
    const existing = await this.repo.findByTenantId(input.tenantId);
    if (!existing) {
      throw new NationalBillingServiceError(
        404,
        "link_not_found",
        "National provider link not found.",
      );
    }

    const row = await this.repo.updateStatus({
      tenantId: input.tenantId,
      status: "suspended",
      verifiedAt: null,
      verificationSource: existing.verification_source,
      verificationNotes: input.notes?.trim() || "Suspended by administrator",
    });

    if (!row) {
      throw new NationalBillingServiceError(
        404,
        "link_not_found",
        "National provider link not found.",
      );
    }

    await auditNationalProviderEvent({
      actorUserId: input.actorUserId,
      tenantId: input.tenantId,
      linkId: row.id,
      event: "national_provider.suspended",
      ipAddress: input.ipAddress,
      userAgent: input.userAgent,
    });

    return rowToDto(row);
  }
}

export const nationalBillingService = new NationalBillingService();
