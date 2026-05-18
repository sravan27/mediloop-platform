/**
 * Low-stock detection — proposes reorders and emits outbox events.
 *
 * Idempotency: `stock_low_stock_alerts` tracks an unresolved low-stock
 * condition per stock item. While active, sweeps and adjustment hooks
 * no-op. When quantity rises above threshold, the alert is cleared.
 *
 * Does NOT create supplier orders or trigger purchases.
 */

import { OutboxRepository } from "../../shared/events/outboxRepository.ts";
import {
  type QueryRunner,
  withTransaction,
} from "../../../shared/services/transaction.ts";
import {
  PharmacyStockRepository,
  pharmacyStockRepository,
} from "../repositories/pharmacyStockRepository.ts";
import {
  ReorderProposalRepository,
  reorderProposalRepository,
} from "../repositories/reorderProposalRepository.ts";
import {
  PharmacyB2bCatalogRepository,
  pharmacyB2bCatalogRepository,
} from "../../supplier/repositories/pharmacyB2bCatalogRepository.ts";
import {
  StockLowStockAlertRepository,
  stockLowStockAlertRepository,
} from "../repositories/stockLowStockAlertRepository.ts";
import type { PharmacyStockItem } from "../types/index.ts";

type WithTransactionFn = typeof withTransaction;

export interface LowStockSweepResult {
  pharmaciesScanned: number;
  itemsScanned: number;
  detected: number;
  skippedDuplicate: number;
  cleared: number;
  errors: Array<{ stockItemId: string; message: string }>;
}

export interface ProcessStockItemResult {
  outcome: "detected" | "skipped_duplicate" | "skipped_not_low" | "cleared";
  reorderProposalId?: string;
}

function isLowStock(item: PharmacyStockItem): boolean {
  if (item.availabilityStatus === "not_stocked_anymore") return false;
  if (!(item.reorderThreshold > 0)) return false;
  return item.quantityAvailable <= item.reorderThreshold;
}

function suggestedReorderQuantity(item: PharmacyStockItem): number {
  if (item.reorderQuantity > 0) return item.reorderQuantity;
  return Math.max(item.reorderThreshold * 2, 1);
}

export class LowStockDetectionService {
  constructor(
    private readonly stockRepo: PharmacyStockRepository = pharmacyStockRepository,
    private readonly proposalRepo: ReorderProposalRepository =
      reorderProposalRepository,
    private readonly catalogRepo: PharmacyB2bCatalogRepository =
      pharmacyB2bCatalogRepository,
    private readonly alertRepo: StockLowStockAlertRepository =
      stockLowStockAlertRepository,
    private readonly outbox: OutboxRepository = new OutboxRepository(),
    private readonly txRunner: WithTransactionFn = withTransaction,
  ) {}

  async runGlobalSweep(options: { limitPerPharmacy?: number } = {}): Promise<
    LowStockSweepResult
  > {
    const tenantIds = await this.stockRepo.listPharmacyTenantIdsWithLowStock();
    const aggregate: LowStockSweepResult = {
      pharmaciesScanned: tenantIds.length,
      itemsScanned: 0,
      detected: 0,
      skippedDuplicate: 0,
      cleared: 0,
      errors: [],
    };

    for (const pharmacyTenantId of tenantIds) {
      const partial = await this.runSweepForPharmacy(pharmacyTenantId, options);
      aggregate.itemsScanned += partial.itemsScanned;
      aggregate.detected += partial.detected;
      aggregate.skippedDuplicate += partial.skippedDuplicate;
      aggregate.cleared += partial.cleared;
      aggregate.errors.push(...partial.errors);
    }

    return aggregate;
  }

  async runSweepForPharmacy(
    pharmacyTenantId: string,
    options: { limitPerPharmacy?: number } = {},
  ): Promise<LowStockSweepResult> {
    const limit = options.limitPerPharmacy ?? 200;
    const candidates = await this.stockRepo.listLowStockCandidatesForPharmacy(
      pharmacyTenantId,
      limit,
    );

    const result: LowStockSweepResult = {
      pharmaciesScanned: 1,
      itemsScanned: candidates.length,
      detected: 0,
      skippedDuplicate: 0,
      cleared: 0,
      errors: [],
    };

    for (const item of candidates) {
      try {
        const outcome = await this.processStockItem(item);
        if (outcome.outcome === "detected") result.detected++;
        else if (outcome.outcome === "skipped_duplicate") {
          result.skippedDuplicate++;
        } else if (outcome.outcome === "cleared") result.cleared++;
      } catch (err) {
        result.errors.push({
          stockItemId: item.id,
          message: err instanceof Error ? err.message : String(err),
        });
      }
    }

    return result;
  }

  /**
   * Evaluate one stock item after reads or quantity mutations.
   */
  async processStockItem(
    item: PharmacyStockItem,
    runner?: QueryRunner,
  ): Promise<ProcessStockItemResult> {
    if (!isLowStock(item)) {
      const cleared = await this.maybeClearAlert(item.id, runner);
      return { outcome: cleared ? "cleared" : "skipped_not_low" };
    }

    const active = await this.alertRepo.findActiveForStockItem(item.id, runner);
    if (active) {
      return { outcome: "skipped_duplicate" };
    }

    if (runner) {
      return await this.detectLowStockInTransaction(item, runner);
    }

    return await this.txRunner(async (tx) => this.detectLowStockInTransaction(item, tx));
  }

  private async maybeClearAlert(
    stockItemId: string,
    runner?: QueryRunner,
  ): Promise<boolean> {
    const active = await this.alertRepo.findActiveForStockItem(
      stockItemId,
      runner,
    );
    if (!active) return false;
    await this.alertRepo.clearActive(stockItemId, new Date().toISOString(), runner);
    return true;
  }

  private async detectLowStockInTransaction(
    item: PharmacyStockItem,
    runner: QueryRunner,
  ): Promise<ProcessStockItemResult> {
    const stillActive = await this.alertRepo.findActiveForStockItem(
      item.id,
      runner,
    );
    if (stillActive) {
      return { outcome: "skipped_duplicate" };
    }

    let proposal = await this.proposalRepo.findPendingForStockItem(
      item.id,
      item.pharmacyTenantId,
      runner,
    );
    if (!proposal) {
      const b2bSupplierProductId = await this.catalogRepo
        .findUniqueActiveProductIdForMedication(
          item.pharmacyTenantId,
          item.medicationCode,
          item.medicationCodeSystem,
          runner,
        );
      proposal = await this.proposalRepo.insertPending(
        {
          pharmacyTenantId: item.pharmacyTenantId,
          stockItemId: item.id,
          suggestedQuantity: suggestedReorderQuantity(item),
          reason: "quantity_at_or_below_reorder_threshold",
          b2bSupplierProductId,
        },
        runner,
      );
    }

    const notifiedAt = new Date().toISOString();
    const inserted = await this.alertRepo.tryInsertActive(
      {
        stockItemId: item.id,
        pharmacyTenantId: item.pharmacyTenantId,
        reorderProposalId: proposal.id,
        notifiedAt,
      },
      runner,
    );
    if (!inserted) {
      return { outcome: "skipped_duplicate" };
    }

    const payload = {
      stockItemId: item.id,
      reorderProposalId: proposal.id,
      pharmacyTenantId: item.pharmacyTenantId,
    };

    await this.outbox.appendEvent(
      {
        eventType: "stock.low_stock_detected",
        aggregateType: "stock_item",
        aggregateId: item.id,
        tenantId: item.pharmacyTenantId,
        payload,
      },
      runner,
    );

    await this.outbox.appendEvent(
      {
        eventType: "stock.reorder_proposed",
        aggregateType: "reorder_proposal",
        aggregateId: proposal.id,
        tenantId: item.pharmacyTenantId,
        payload,
      },
      runner,
    );

    return { outcome: "detected", reorderProposalId: proposal.id };
  }
}

export const lowStockDetectionService = new LowStockDetectionService();
