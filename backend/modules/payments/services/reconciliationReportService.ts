/**
 * PR 7 — Read-only Stripe vs CNS reconciliation reporting.
 *
 * Joins payment_reimbursement_ledger, payment_provider_records, and
 * pharmacy_orders via SQL view. No Stripe/CNS API calls; no mutations.
 *
 * @see docs/architecture/pr-7-stripe-cns-reconciliation.md
 */

import { ReconciliationReportRepository } from "../repositories/reconciliationReportRepository.ts";
import type {
  ReconciliationDailySnapshot,
  ReconciliationReportFilters,
  ReconciliationReportResult,
} from "../types/reconciliationReport.ts";

export class ReconciliationReportService {
  constructor(
    private readonly repo: ReconciliationReportRepository =
      new ReconciliationReportRepository(),
  ) {}

  async getReport(
    filters: ReconciliationReportFilters,
    options: { forcedTenantId?: string | null } = {},
  ): Promise<ReconciliationReportResult> {
    const limit = filters.limit ?? 100;
    const offset = filters.offset ?? 0;

    const [list, summary] = await Promise.all([
      this.repo.listReportRows(filters, options.forcedTenantId),
      this.repo.aggregateSummary(filters, options.forcedTenantId),
    ]);

    return {
      rows: list.rows,
      count: list.count,
      limit,
      offset,
      filters: {
        from: filters.from ?? null,
        to: filters.to ?? null,
        pharmacyTenantId: options.forcedTenantId ?? filters.pharmacyTenantId ??
          null,
        ledgerStatus: filters.ledgerStatus ?? null,
        manualReviewOnly: filters.manualReviewOnly ?? false,
        unresolvedOnly: filters.unresolvedOnly ?? false,
      },
      summary,
    };
  }

  async getManualReviewQueue(
    filters: Omit<ReconciliationReportFilters, "manualReviewOnly">,
    options: { forcedTenantId?: string | null } = {},
  ): Promise<ReconciliationReportResult> {
    return this.getReport(
      { ...filters, manualReviewOnly: true },
      options,
    );
  }

  async getUnresolvedDifferences(
    filters: Omit<ReconciliationReportFilters, "unresolvedOnly">,
    options: { forcedTenantId?: string | null } = {},
  ): Promise<ReconciliationReportResult> {
    return this.getReport(
      { ...filters, unresolvedOnly: true },
      options,
    );
  }

  async persistDailySnapshot(
    snapshotDate = new Date().toISOString().slice(0, 10),
  ): Promise<ReconciliationDailySnapshot> {
    const summary = await this.repo.aggregateSummary({});
    const list = await this.repo.listReportRows({ limit: 1, offset: 0 });
    return this.repo.upsertDailySnapshot({
      snapshotDate,
      totalRows: list.count,
      unresolvedRows: summary.unresolvedCount,
      manualReviewRows: summary.manualReviewCount,
      totals: {
        totalStripePatientAmount: summary.totalStripePatientAmount,
        totalCnsClaimedAmount: summary.totalCnsClaimedAmount,
        totalOrderAmount: summary.totalOrderAmount,
      },
    });
  }

  async listDailySnapshots(limit = 30): Promise<ReconciliationDailySnapshot[]> {
    return this.repo.listSnapshots(limit);
  }
}

export const reconciliationReportService = new ReconciliationReportService();
