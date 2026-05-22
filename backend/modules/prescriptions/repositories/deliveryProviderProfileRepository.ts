import { postgresService } from "../../../shared/services/postgresService.ts";
import type { QueryRunner } from "../../../shared/services/transaction.ts";
import type { DeliveryProviderOnboardingStatus } from "../types/deliveryGovernance.ts";

type Querier = Pick<QueryRunner, "query">;

export interface DeliveryProviderProfileRow {
  id: string;
  name: string;
  legalName: string;
  tradingName: string | null;
  contactEmail: string | null;
  contactPhone: string | null;
  businessRegistrationNumber: string | null;
  operatingCountries: string[];
  serviceAreas: string[];
  onboardingStatus: DeliveryProviderOnboardingStatus;
  policyAcceptedAt: string | null;
  policyAcceptedByUserId: string | null;
  policyVersion: string | null;
}

export class DeliveryProviderProfileRepository {
  async findById(
    providerId: string,
    runner: Querier = postgresService,
  ): Promise<DeliveryProviderProfileRow | null> {
    const { rows } = await runner.query(
      `SELECT id::text AS id,
              name,
              COALESCE(legal_name, name) AS legal_name,
              trading_name,
              contact_email,
              contact_phone,
              business_registration_number,
              operating_countries,
              service_areas,
              onboarding_status,
              policy_accepted_at,
              policy_accepted_by_user_id::text AS policy_accepted_by_user_id,
              policy_version
         FROM delivery_providers
        WHERE id = $1::uuid
        LIMIT 1`,
      [providerId],
    );
    if (!rows.length) return null;
    return mapProfile(rows[0] as Record<string, unknown>);
  }

  async acknowledgePolicy(
    input: {
      providerId: string;
      userId: string;
      policyVersion: string;
    },
    runner: Querier = postgresService,
  ): Promise<DeliveryProviderProfileRow | null> {
    const { rows } = await runner.query(
      `UPDATE delivery_providers
          SET policy_accepted_at = now(),
              policy_accepted_by_user_id = $2::uuid,
              policy_version = $3,
              onboarding_status = CASE
                WHEN onboarding_status = 'pending' THEN 'active'
                ELSE onboarding_status
              END,
              status = CASE WHEN status = 'archived' THEN status ELSE 'active' END
        WHERE id = $1::uuid
        RETURNING id::text AS id,
                  name,
                  COALESCE(legal_name, name) AS legal_name,
                  trading_name,
                  contact_email,
                  contact_phone,
                  business_registration_number,
                  operating_countries,
                  service_areas,
                  onboarding_status,
                  policy_accepted_at,
                  policy_accepted_by_user_id::text AS policy_accepted_by_user_id,
                  policy_version`,
      [input.providerId, input.userId, input.policyVersion],
    );
    if (!rows.length) return null;
    return mapProfile(rows[0] as Record<string, unknown>);
  }
}

function mapProfile(row: Record<string, unknown>): DeliveryProviderProfileRow {
  const countries = row.operating_countries;
  const areas = row.service_areas;
  return {
    id: String(row.id),
    name: String(row.name),
    legalName: String(row.legal_name),
    tradingName: row.trading_name == null ? null : String(row.trading_name),
    contactEmail: row.contact_email == null ? null : String(row.contact_email),
    contactPhone: row.contact_phone == null ? null : String(row.contact_phone),
    businessRegistrationNumber: row.business_registration_number == null
      ? null
      : String(row.business_registration_number),
    operatingCountries: Array.isArray(countries)
      ? countries.map(String)
      : [],
    serviceAreas: parseServiceAreas(areas),
    onboardingStatus: String(
      row.onboarding_status,
    ) as DeliveryProviderOnboardingStatus,
    policyAcceptedAt: toIso(row.policy_accepted_at),
    policyAcceptedByUserId: row.policy_accepted_by_user_id == null
      ? null
      : String(row.policy_accepted_by_user_id),
    policyVersion: row.policy_version == null ? null : String(row.policy_version),
  };
}

function parseServiceAreas(v: unknown): string[] {
  if (Array.isArray(v)) return v.map(String);
  if (typeof v === "string") {
    try {
      const parsed = JSON.parse(v);
      return Array.isArray(parsed) ? parsed.map(String) : [];
    } catch {
      return [];
    }
  }
  return [];
}

function toIso(v: unknown): string | null {
  if (v == null) return null;
  if (v instanceof Date) return v.toISOString();
  return String(v);
}

export const deliveryProviderProfileRepository =
  new DeliveryProviderProfileRepository();
