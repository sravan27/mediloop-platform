import { postgresService } from "../../../shared/services/postgresService.ts";
import type { QueryRunner } from "../../../shared/services/transaction.ts";
import type {
  StripeConnectAccountDto,
  StripeConnectAccountRow,
  StripeConnectAccountType,
  StripeConnectOnboardingStatus,
} from "../types/stripeConnect.ts";
import { rowToStripeConnectDto } from "../types/stripeConnect.ts";

type Querier = Pick<QueryRunner, "query">;

const COLUMNS = `
  tenant_id::text,
  jurisdiction,
  connect_account_type,
  stripe_connect_account_id,
  onboarding_status,
  charges_enabled,
  payouts_enabled,
  requirements_currently_due,
  last_connect_sync_at,
  created_at,
  updated_at
`;

function mapRow(row: Record<string, unknown>): StripeConnectAccountRow {
  return {
    tenant_id: String(row.tenant_id),
    jurisdiction: String(row.jurisdiction),
    connect_account_type: String(row.connect_account_type) as StripeConnectAccountType,
    stripe_connect_account_id: row.stripe_connect_account_id == null
      ? null
      : String(row.stripe_connect_account_id),
    onboarding_status: String(row.onboarding_status) as StripeConnectOnboardingStatus,
    charges_enabled: Boolean(row.charges_enabled),
    payouts_enabled: Boolean(row.payouts_enabled),
    requirements_currently_due: row.requirements_currently_due,
    last_connect_sync_at: row.last_connect_sync_at == null
      ? null
      : String(row.last_connect_sync_at),
    created_at: String(row.created_at),
    updated_at: String(row.updated_at),
  };
}

export class StripeConnectAccountRepository {
  async findByTenantId(
    tenantId: string,
    runner: Querier = postgresService,
  ): Promise<StripeConnectAccountDto | null> {
    const { rows } = await runner.query(
      `SELECT ${COLUMNS}
         FROM public.stripe_connect_accounts
        WHERE tenant_id = $1::uuid`,
      [tenantId],
    );
    if (!rows.length) return null;
    return rowToStripeConnectDto(mapRow(rows[0] as Record<string, unknown>));
  }

  async findByStripeAccountId(
    stripeAccountId: string,
    runner: Querier = postgresService,
  ): Promise<StripeConnectAccountDto | null> {
    const { rows } = await runner.query(
      `SELECT ${COLUMNS}
         FROM public.stripe_connect_accounts
        WHERE stripe_connect_account_id = $1`,
      [stripeAccountId],
    );
    if (!rows.length) return null;
    return rowToStripeConnectDto(mapRow(rows[0] as Record<string, unknown>));
  }

  async upsertShell(
    input: {
      tenantId: string;
      jurisdiction?: string;
      connectAccountType?: StripeConnectAccountType;
    },
    runner: Querier = postgresService,
  ): Promise<StripeConnectAccountDto> {
    const { rows } = await runner.query(
      `INSERT INTO public.stripe_connect_accounts (
         tenant_id,
         jurisdiction,
         connect_account_type
       ) VALUES ($1::uuid, $2, $3)
       ON CONFLICT (tenant_id) DO UPDATE SET
         updated_at = now()
       RETURNING ${COLUMNS}`,
      [
        input.tenantId,
        input.jurisdiction ?? "LU",
        input.connectAccountType ?? "express",
      ],
    );
    return rowToStripeConnectDto(mapRow(rows[0] as Record<string, unknown>));
  }

  async attachStripeAccount(
    tenantId: string,
    stripeAccountId: string,
    runner: Querier = postgresService,
  ): Promise<StripeConnectAccountDto> {
    const { rows } = await runner.query(
      `UPDATE public.stripe_connect_accounts
          SET stripe_connect_account_id = $2,
              onboarding_status = CASE
                WHEN onboarding_status = 'not_started' THEN 'pending_verification'
                ELSE onboarding_status
              END,
              updated_at = now()
        WHERE tenant_id = $1::uuid
        RETURNING ${COLUMNS}`,
      [tenantId, stripeAccountId],
    );
    if (!rows.length) {
      throw new Error(`stripe_connect_row_missing:${tenantId}`);
    }
    return rowToStripeConnectDto(mapRow(rows[0] as Record<string, unknown>));
  }

  async updateFromSync(
    tenantId: string,
    input: {
      onboardingStatus: StripeConnectOnboardingStatus;
      chargesEnabled: boolean;
      payoutsEnabled: boolean;
      requirementsCurrentlyDue: string[];
    },
    runner: Querier = postgresService,
  ): Promise<StripeConnectAccountDto> {
    const { rows } = await runner.query(
      `UPDATE public.stripe_connect_accounts
          SET onboarding_status = $2,
              charges_enabled = $3,
              payouts_enabled = $4,
              requirements_currently_due = $5::jsonb,
              last_connect_sync_at = now(),
              updated_at = now()
        WHERE tenant_id = $1::uuid
        RETURNING ${COLUMNS}`,
      [
        tenantId,
        input.onboardingStatus,
        input.chargesEnabled,
        input.payoutsEnabled,
        JSON.stringify(input.requirementsCurrentlyDue),
      ],
    );
    if (!rows.length) {
      throw new Error(`stripe_connect_row_missing:${tenantId}`);
    }
    return rowToStripeConnectDto(mapRow(rows[0] as Record<string, unknown>));
  }
}

export const stripeConnectAccountRepository =
  new StripeConnectAccountRepository();
