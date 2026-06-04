/**
 * PR 7 — Read-only SQL access for payment reconciliation reporting.
 */

import { postgresService } from "../../../shared/services/postgresService.ts";
import type { QueryRunner } from "../../../shared/services/transaction.ts";
import type {
  ReconciliationDailySnapshot,
  ReconciliationReportFilters,
  ReconciliationReportRow,
} from "../types/reconciliationReport.ts";
import {
  mapRowToReconciliationReport,
  rowDifferenceSql,
} from "./reconciliationReportRowMapper.ts";

type Querier = Pick<QueryRunner, "query">;

const BASE_SELECT = `
  SELECT
    order_id,
    prescription_id,
    pharmacy_tenant_id,
    patient_id,
    total_amount,
    stripe_patient_amount,
    cns_claimed_amount,
    covered_amount,
    patient_due_amount,
    ledger_status,
    payment_provider_status,
    stripe_checkout_session_id,
    stripe_payment_intent_id,
    claim_reference,
    refunded_amount,
    refunded_at,
    payment_provider,
    provider_record_id,
    order_status,
    ledger_created_at,
    ledger_updated_at,
    payment_succeeded_at,
    payment_updated_at,
    (${rowDifferenceSql}) AS is_unresolved
  FROM public.payment_reconciliation_report_v
`;

function buildWhere(
  filters: ReconciliationReportFilters,
  forcedTenantId?: string | null,
): { clause: string; params: unknown[] } {
  const params: unknown[] = [];
  const parts: string[] = [];

  if (forcedTenantId) {
    params.push(forcedTenantId);
    parts.push(`pharmacy_tenant_id = $${params.length}::uuid`);
  } else if (filters.pharmacyTenantId) {
    params.push(filters.pharmacyTenantId);
    parts.push(`pharmacy_tenant_id = $${params.length}::uuid`);
  }

  if (filters.from) {
    params.push(filters.from);
    parts.push(`ledger_updated_at >= $${params.length}::timestamptz`);
  }

  if (filters.to) {
    params.push(filters.to);
    parts.push(`ledger_updated_at <= $${params.length}::timestamptz`);
  }

  if (filters.ledgerStatus) {
    params.push(filters.ledgerStatus);
    parts.push(`ledger_status = $${params.length}`);
  }

  if (filters.manualReviewOnly) {
    parts.push(`ledger_status = 'manual_review_required'`);
  }

  if (filters.unresolvedOnly) {
    parts.push(`(${rowDifferenceSql})`);
  }

  const clause = parts.length ? `WHERE ${parts.join(" AND ")}` : "";
  return { clause, params };
}

export class ReconciliationReportRepository {
  async listReportRows(
    filters: ReconciliationReportFilters,
    forcedTenantId?: string | null,
    runner: Querier = postgresService,
  ): Promise<{ rows: ReconciliationReportRow[]; count: number }> {
    const limit = Math.min(Math.max(filters.limit ?? 100, 1), 500);
    const offset = Math.max(filters.offset ?? 0, 0);
    const { clause, params } = buildWhere(filters, forcedTenantId);

    const countResult = await runner.query(
      `SELECT COUNT(*)::text AS count
         FROM public.payment_reconciliation_report_v
         ${clause}`,
      params,
    );
    const count = Number((countResult.rows[0] as { count: string }).count);

    const limitIdx = params.length + 1;
    const offsetIdx = params.length + 2;
    const listParams = [...params, limit, offset];

    const { rows } = await runner.query(
      `${BASE_SELECT}
       ${clause}
       ORDER BY ledger_updated_at DESC
       LIMIT $${limitIdx} OFFSET $${offsetIdx}`,
      listParams,
    );

    return {
      rows: rows.map((row) =>
        mapRowToReconciliationReport(row as Record<string, unknown>)
      ),
      count,
    };
  }

  async aggregateSummary(
    filters: ReconciliationReportFilters,
    forcedTenantId?: string | null,
    runner: Querier = postgresService,
  ): Promise<{
    totalStripePatientAmount: number;
    totalCnsClaimedAmount: number;
    totalOrderAmount: number;
    unresolvedCount: number;
    manualReviewCount: number;
  }> {
    const { clause, params } = buildWhere(filters, forcedTenantId);
    const { rows } = await runner.query(
      `SELECT
         COALESCE(SUM(stripe_patient_amount), 0) AS stripe_total,
         COALESCE(SUM(cns_claimed_amount), 0) AS cns_total,
         COALESCE(SUM(total_amount), 0) AS order_total,
         COUNT(*) FILTER (WHERE (${rowDifferenceSql})) AS unresolved_count,
         COUNT(*) FILTER (WHERE ledger_status = 'manual_review_required') AS manual_review_count
       FROM public.payment_reconciliation_report_v
       ${clause}`,
      params,
    );
    const row = rows[0] as Record<string, unknown>;
    return {
      totalStripePatientAmount: Number(row.stripe_total),
      totalCnsClaimedAmount: Number(row.cns_total),
      totalOrderAmount: Number(row.order_total),
      unresolvedCount: Number(row.unresolved_count),
      manualReviewCount: Number(row.manual_review_count),
    };
  }

  async upsertDailySnapshot(
    input: {
      snapshotDate: string;
      totalRows: number;
      unresolvedRows: number;
      manualReviewRows: number;
      totals: Record<string, unknown>;
    },
    runner: Querier = postgresService,
  ): Promise<ReconciliationDailySnapshot> {
    const { rows } = await runner.query(
      `INSERT INTO public.payment_reconciliation_daily_snapshots (
         snapshot_date,
         total_rows,
         unresolved_rows,
         manual_review_rows,
         totals
       ) VALUES ($1::date, $2, $3, $4, $5::jsonb)
       ON CONFLICT (snapshot_date) DO UPDATE SET
         total_rows = EXCLUDED.total_rows,
         unresolved_rows = EXCLUDED.unresolved_rows,
         manual_review_rows = EXCLUDED.manual_review_rows,
         totals = EXCLUDED.totals,
         created_at = now()
       RETURNING
         snapshot_date::text,
         total_rows,
         unresolved_rows,
         manual_review_rows,
         totals,
         created_at`,
      [
        input.snapshotDate,
        input.totalRows,
        input.unresolvedRows,
        input.manualReviewRows,
        JSON.stringify(input.totals),
      ],
    );
    const row = rows[0] as Record<string, unknown>;
    return {
      snapshotDate: String(row.snapshot_date),
      totalRows: Number(row.total_rows),
      unresolvedRows: Number(row.unresolved_rows),
      manualReviewRows: Number(row.manual_review_rows),
      totals: row.totals as Record<string, unknown>,
      createdAt: String(row.created_at),
    };
  }

  async listSnapshots(
    limit = 30,
    runner: Querier = postgresService,
  ): Promise<ReconciliationDailySnapshot[]> {
    const { rows } = await runner.query(
      `SELECT
         snapshot_date::text,
         total_rows,
         unresolved_rows,
         manual_review_rows,
         totals,
         created_at
       FROM public.payment_reconciliation_daily_snapshots
       ORDER BY snapshot_date DESC
       LIMIT $1`,
      [Math.min(Math.max(limit, 1), 365)],
    );
    return rows.map((row) => {
      const r = row as Record<string, unknown>;
      return {
        snapshotDate: String(r.snapshot_date),
        totalRows: Number(r.total_rows),
        unresolvedRows: Number(r.unresolved_rows),
        manualReviewRows: Number(r.manual_review_rows),
        totals: r.totals as Record<string, unknown>,
        createdAt: String(r.created_at),
      };
    });
  }
}

export const reconciliationReportRepository =
  new ReconciliationReportRepository();
