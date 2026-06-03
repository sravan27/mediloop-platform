export type NationalJurisdiction = "LU" | "FR";

export type NationalLinkStatus =
  | "not_linked"
  | "pending_verification"
  | "linked"
  | "suspended";

export type NationalProviderLinkRow = {
  id: string;
  tenant_id: string;
  jurisdiction: NationalJurisdiction;
  national_provider_id: string | null;
  national_establishment_id: string | null;
  national_link_status: NationalLinkStatus;
  verified_at: string | null;
  last_checked_at: string | null;
  verification_source: string | null;
  verification_notes: string | null;
  created_at: string;
  updated_at: string;
};

export type NationalProviderLinkDto = {
  id: string;
  tenantId: string;
  jurisdiction: NationalJurisdiction;
  nationalProviderId: string | null;
  nationalEstablishmentId: string | null;
  nationalLinkStatus: NationalLinkStatus;
  verifiedAt: string | null;
  lastCheckedAt: string | null;
  verificationSource: string | null;
  verificationNotes: string | null;
  updatedAt: string;
};

export function rowToDto(row: NationalProviderLinkRow): NationalProviderLinkDto {
  return {
    id: row.id,
    tenantId: row.tenant_id,
    jurisdiction: row.jurisdiction,
    nationalProviderId: row.national_provider_id,
    nationalEstablishmentId: row.national_establishment_id,
    nationalLinkStatus: row.national_link_status,
    verifiedAt: row.verified_at,
    lastCheckedAt: row.last_checked_at,
    verificationSource: row.verification_source,
    verificationNotes: row.verification_notes,
    updatedAt: row.updated_at,
  };
}
