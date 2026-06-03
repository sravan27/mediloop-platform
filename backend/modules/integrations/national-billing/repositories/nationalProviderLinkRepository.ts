import { postgresService } from "../../../../shared/services/postgresService.ts";
import type {
  NationalJurisdiction,
  NationalLinkStatus,
  NationalProviderLinkRow,
} from "../types/nationalProviderLink.ts";

function mapRow(row: Record<string, unknown>): NationalProviderLinkRow {
  return {
    id: String(row.id),
    tenant_id: String(row.tenant_id),
    jurisdiction: String(row.jurisdiction) as NationalJurisdiction,
    national_provider_id: row.national_provider_id != null
      ? String(row.national_provider_id)
      : null,
    national_establishment_id: row.national_establishment_id != null
      ? String(row.national_establishment_id)
      : null,
    national_link_status: String(
      row.national_link_status,
    ) as NationalLinkStatus,
    verified_at: row.verified_at != null ? String(row.verified_at) : null,
    last_checked_at: row.last_checked_at != null
      ? String(row.last_checked_at)
      : null,
    verification_source: row.verification_source != null
      ? String(row.verification_source)
      : null,
    verification_notes: row.verification_notes != null
      ? String(row.verification_notes)
      : null,
    created_at: String(row.created_at),
    updated_at: String(row.updated_at),
  };
}

export class NationalProviderLinkRepository {
  async findByTenantId(tenantId: string): Promise<NationalProviderLinkRow | null> {
    const r = await postgresService.query(
      `SELECT id, tenant_id, jurisdiction, national_provider_id,
              national_establishment_id, national_link_status, verified_at,
              last_checked_at, verification_source, verification_notes,
              created_at, updated_at
         FROM public.national_provider_links
        WHERE tenant_id = $1::uuid
        LIMIT 1`,
      [tenantId],
    );
    return r.rows.length
      ? mapRow(r.rows[0] as Record<string, unknown>)
      : null;
  }

  async upsertLinkRequest(input: {
    tenantId: string;
    jurisdiction: NationalJurisdiction;
    nationalProviderId: string;
    nationalEstablishmentId: string | null;
    status: NationalLinkStatus;
    verificationSource: string | null;
    verificationNotes: string | null;
    verifiedAt: string | null;
  }): Promise<NationalProviderLinkRow> {
    const r = await postgresService.query(
      `INSERT INTO public.national_provider_links (
         tenant_id, jurisdiction, national_provider_id, national_establishment_id,
         national_link_status, verified_at, last_checked_at, verification_source,
         verification_notes
       ) VALUES ($1::uuid, $2, $3, $4, $5,
         $6::timestamptz, now(), $7, $8)
       ON CONFLICT (tenant_id) DO UPDATE SET
         jurisdiction = EXCLUDED.jurisdiction,
         national_provider_id = EXCLUDED.national_provider_id,
         national_establishment_id = EXCLUDED.national_establishment_id,
         national_link_status = EXCLUDED.national_link_status,
         verified_at = EXCLUDED.verified_at,
         last_checked_at = now(),
         verification_source = EXCLUDED.verification_source,
         verification_notes = EXCLUDED.verification_notes,
         updated_at = now()
       RETURNING id, tenant_id, jurisdiction, national_provider_id,
                 national_establishment_id, national_link_status, verified_at,
                 last_checked_at, verification_source, verification_notes,
                 created_at, updated_at`,
      [
        input.tenantId,
        input.jurisdiction,
        input.nationalProviderId,
        input.nationalEstablishmentId,
        input.status,
        input.verifiedAt,
        input.verificationSource,
        input.verificationNotes,
      ],
    );
    return mapRow(r.rows[0] as Record<string, unknown>);
  }

  async updateStatus(input: {
    tenantId: string;
    status: NationalLinkStatus;
    verificationSource: string | null;
    verificationNotes: string | null;
    verifiedAt: string | null;
  }): Promise<NationalProviderLinkRow | null> {
    const r = await postgresService.query(
      `UPDATE public.national_provider_links
          SET national_link_status = $2,
              verified_at = $3::timestamptz,
              last_checked_at = now(),
              verification_source = $4,
              verification_notes = COALESCE($5, verification_notes),
              updated_at = now()
        WHERE tenant_id = $1::uuid
        RETURNING id, tenant_id, jurisdiction, national_provider_id,
                  national_establishment_id, national_link_status, verified_at,
                  last_checked_at, verification_source, verification_notes,
                  created_at, updated_at`,
      [
        input.tenantId,
        input.status,
        input.verifiedAt,
        input.verificationSource,
        input.verificationNotes,
      ],
    );
    return r.rows.length
      ? mapRow(r.rows[0] as Record<string, unknown>)
      : null;
  }
}

export const nationalProviderLinkRepository = new NationalProviderLinkRepository();
