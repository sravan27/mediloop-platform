/**
 * Pharmacy supplier reorder — Inventory PR C.
 *
 *   GET  /api/pharmacy/reorder-proposals
 *   POST /api/pharmacy/reorder-proposals/:proposalId/approve
 *   POST /api/pharmacy/reorder-proposals/:proposalId/reject
 *   GET  /api/pharmacy/supplier-orders
 *   GET  /api/pharmacy/supplier-orders/:orderId
 *   POST /api/pharmacy/supplier-orders
 *   GET  /api/pharmacy/suppliers/products
 */

import { logFhirAuditEvent } from "../../fhir/fhir.audit.ts";
import {
  PharmacyB2bCatalogRepository,
  pharmacyB2bCatalogRepository,
} from "../../supplier/repositories/pharmacyB2bCatalogRepository.ts";
import type { PharmacyB2bCatalogProduct } from "../../supplier/types/pharmacyB2bCatalog.ts";
import { PRODUCT_REGULATION_TYPES } from "../../supplier/types/b2bSupplierProduct.ts";
import { OutboxRepository } from "../../shared/events/outboxRepository.ts";
import {
  type QueryRunner,
  withTransaction,
} from "../../../shared/services/transaction.ts";
import { hasPharmacyCapability } from "../authorization/pharmacyCapabilities.ts";
import { requirePharmacyCapability } from "../authorization/pharmacyAuthorization.ts";
import { PharmacyStockRepository } from "../repositories/pharmacyStockRepository.ts";
import { ReorderProposalRepository } from "../repositories/reorderProposalRepository.ts";
import { StockMovementRepository } from "../repositories/stockMovementRepository.ts";
import { SupplierOrderRepository } from "../repositories/supplierOrderRepository.ts";
import {
  LowStockDetectionService,
  lowStockDetectionService,
} from "./lowStockDetectionService.ts";
import type {
  ApproveReorderProposalBody,
  CreateSupplierOrderBody,
  CreateSupplierOrderLineInput,
  MedicationCodeSystem,
  ReceiveSupplierOrderBody,
  ReceiveSupplierOrderResult,
  RejectReorderProposalBody,
  ReorderProposalListItem,
  ReorderProposalStatus,
  SupplierOrder,
  SupplierOrderActors,
  SupplierOrderDetail,
  SupplierOrderItem,
  SupplierOrderListItem,
  SupplierOrderStatus,
  SupplierOrderStockImpact,
  SupplierOrderStockReceipt,
  StockMovement,
} from "../types/index.ts";
import { PrescriptionServiceError } from "./errors.ts";
import type {
  PrescriptionActor,
  WithTransactionFn,
} from "./prescriptionService.ts";

const UUID_RE =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

const CODE_SYSTEMS: ReadonlySet<string> = new Set([
  "CIS",
  "CIP",
  "CIP13",
  "ATC",
  "UCD",
  "LU_NATIONAL",
  "internal",
]);

const PROPOSAL_STATUSES: ReadonlySet<string> = new Set([
  "pending",
  "approved",
  "rejected",
  "ordered",
]);

const ORDER_STATUSES: ReadonlySet<string> = new Set([
  "draft",
  "submitted",
  "partially_received",
  "received",
  "cancelled",
]);

const DEFAULT_LIST_LIMIT = 100;
const MAX_LIST_LIMIT = 200;
const MIN_REJECTION_REASON_LENGTH = 3;

export interface ListReorderProposalsQuery {
  status?: string | null;
  limit?: number | string | null;
  offset?: number | string | null;
}

export interface ListSupplierOrdersQuery {
  status?: string | null;
  limit?: number | string | null;
  offset?: number | string | null;
}

export interface SearchPharmacySupplierProductsQuery {
  search?: string | null;
  supplierTenantId?: string | null;
  regulatoryType?: string | null;
  limit?: number | string | null;
}

export class PharmacySupplierService {
  constructor(
    private readonly proposalRepo: ReorderProposalRepository =
      new ReorderProposalRepository(),
    private readonly orderRepo: SupplierOrderRepository =
      new SupplierOrderRepository(),
    private readonly stockRepo: PharmacyStockRepository =
      new PharmacyStockRepository(),
    private readonly movementRepo: StockMovementRepository =
      new StockMovementRepository(),
    private readonly catalogRepo: PharmacyB2bCatalogRepository =
      pharmacyB2bCatalogRepository,
    private readonly lowStockDetection: LowStockDetectionService =
      lowStockDetectionService,
    private readonly outbox: OutboxRepository = new OutboxRepository(),
    private readonly auditFn: typeof logFhirAuditEvent = logFhirAuditEvent,
    private readonly txRunner: WithTransactionFn = withTransaction,
  ) {}

  async searchSupplierProducts(
    actor: PrescriptionActor,
    query: SearchPharmacySupplierProductsQuery = {},
  ): Promise<{ items: PharmacyB2bCatalogProduct[] }> {
    requirePharmacyCapability(actor, "pharmacy.supplier_order.read");
    const supplierTenantId = query.supplierTenantId?.trim()
      ? parseUuid(
        query.supplierTenantId,
        "invalid_supplier_tenant_id",
        "supplierTenantId must be a UUID.",
      )
      : null;
    const regulatoryType = query.regulatoryType?.trim()
      ? parseCatalogRegulatoryType(query.regulatoryType)
      : null;

    const items = await this.catalogRepo.searchForPharmacy(actor.tenantId, {
      search: query.search ?? null,
      supplierTenantId,
      regulatoryType,
      limit: Math.min(parseLimit(query.limit), 50),
    });
    return { items };
  }

  /**
   * B2B catalogue for one supplier from Find suppliers (browse).
   * Lists active SKUs for approved active suppliers; does not require pharmacy–supplier link.
   * Placing orders still requires an active `pharmacy_supplier_relationships` row.
   */
  async getSupplierCatalog(
    actor: PrescriptionActor,
    supplierTenantIdRaw: string,
    query: { search?: string | null; limit?: number | string | null } = {},
  ): Promise<{ items: PharmacyB2bCatalogProduct[]; supplierTenantId: string }> {
    requirePharmacyCapability(actor, "pharmacy.supplier_order.read");
    const supplierTenantId = parseUuid(
      supplierTenantIdRaw,
      "invalid_supplier_tenant_id",
      "supplierTenantId must be a UUID.",
    );
    const items = await this.catalogRepo.searchForDiscoverableSupplier(
      supplierTenantId,
      {
        search: query.search ?? null,
        limit: Math.min(parseLimit(query.limit), 100),
      },
    );
    return { items, supplierTenantId };
  }

  async listProposals(
    actor: PrescriptionActor,
    query: ListReorderProposalsQuery = {},
  ): Promise<{ items: ReorderProposalListItem[] }> {
    requirePharmacyCapability(actor, "pharmacy.reorder_proposal.read");
    const items = await this.proposalRepo.listForPharmacy(actor.tenantId, {
      status: query.status ? parseProposalStatus(query.status) : null,
      limit: parseLimit(query.limit),
      offset: parseOffset(query.offset),
    });
    return { items };
  }

  async approveProposal(
    actor: PrescriptionActor,
    proposalId: string,
    body: ApproveReorderProposalBody = {},
  ): Promise<{
    proposal: ReorderProposalListItem;
    supplierOrder: SupplierOrderDetail;
  }> {
    requirePharmacyCapability(actor, "pharmacy.reorder_proposal.approve");
    const id = parseUuid(proposalId, "invalid_proposal_id", "Proposal id must be a UUID.");

    const proposal = await this.proposalRepo.findByIdForPharmacy(
      id,
      actor.tenantId,
    );
    if (!proposal) {
      throw PrescriptionServiceError.notFound(
        "reorder_proposal_not_found",
        "Reorder proposal does not exist.",
      );
    }
    if (proposal.status !== "pending") {
      throw PrescriptionServiceError.conflict(
        "invalid_proposal_status",
        `Proposal is "${proposal.status}" and cannot be approved.`,
        { currentStatus: proposal.status, expectedStatus: "pending" },
      );
    }

    const quantity = body.quantity != null
      ? parsePositiveQuantity(body.quantity, "quantity")
      : proposal.suggestedQuantity;
    const notes = parseOptionalNotes(body.notes);
    const expectedDeliveryDate = parseOptionalDate(
      body.expectedDeliveryDate,
      "expectedDeliveryDate",
    );
    const approvedAt = new Date().toISOString();

    const stockItem = await this.stockRepo.findByIdForPharmacy(
      proposal.stockItemId,
      actor.tenantId,
    );
    if (!stockItem) {
      throw PrescriptionServiceError.notFound(
        "stock_item_not_found",
        "Linked stock item does not exist.",
      );
    }

    const { items: orderLines, supplierId: catalogSupplierId } = proposal
        .b2bSupplierProductId
      ? await this.resolveOrderLines(actor, [{
        b2bSupplierProductId: proposal.b2bSupplierProductId,
        medicationCode: stockItem.medicationCode,
        medicationCodeSystem: stockItem.medicationCodeSystem,
        medicationName: stockItem.medicationName,
        quantityOrdered: quantity,
      }], null)
      : {
        items: [{
          medicationCode: stockItem.medicationCode,
          medicationCodeSystem: stockItem.medicationCodeSystem,
          medicationName: stockItem.medicationName,
          quantityOrdered: quantity,
        }],
        supplierId: null,
      };

    return await this.txRunner(async (runner: QueryRunner) => {
      const { order, items } = await this.orderRepo.createDraft(
        {
          pharmacyTenantId: actor.tenantId,
          createdByUserId: actor.userId,
          supplierId: catalogSupplierId,
          notes,
          expectedDeliveryDate,
          items: orderLines,
        },
        runner,
      );

      const updated = await this.proposalRepo.markOrdered(
        id,
        actor.tenantId,
        {
          approvedByUserId: actor.userId,
          approvedAt,
          resultingSupplierOrderId: order.id,
        },
        runner,
      );
      if (!updated) {
        throw PrescriptionServiceError.conflict(
          "concurrent_proposal_change",
          "Proposal changed concurrently; please reload.",
        );
      }

      await this.outbox.appendEvent(
        {
          eventType: "stock.reorder_proposal_approved",
          aggregateType: "stock_item",
          aggregateId: proposal.stockItemId,
          tenantId: actor.tenantId,
          payload: {
            proposalId: id,
            stockItemId: proposal.stockItemId,
            quantityOrdered: quantity,
            supplierOrderId: order.id,
            approvedAt,
          },
          metadata: {
            approvedByUserId: actor.userId,
            requestId: actor.requestId ?? null,
          },
          correlationId: actor.requestId ?? null,
        },
        runner,
      );

      await this.outbox.appendEvent(
        {
          eventType: "stock.supplier_order_created",
          aggregateType: "supplier_order",
          aggregateId: order.id,
          tenantId: actor.tenantId,
          payload: {
            supplierOrderId: order.id,
            pharmacyTenantId: actor.tenantId,
            status: order.status,
            lineCount: items.length,
            sourceProposalId: id,
          },
          metadata: {
            createdByUserId: actor.userId,
            requestId: actor.requestId ?? null,
          },
          correlationId: actor.requestId ?? null,
        },
        runner,
      );

      await this.auditFn(
        {
          actorUserId: actor.userId,
          tenantId: actor.tenantId,
          actorTenantId: actor.tenantId,
          actorRole: actor.role,
          action: "update",
          resourceType: "ReorderProposal",
          resourceId: id,
          purpose: "pharmacy.reorder_proposal_approved",
          outcome: "success",
          metadata: {
            supplierOrderId: order.id,
            quantityOrdered: quantity,
          },
        },
        { runner, propagateErrors: true },
      );

      const listItem = await this.proposalRepo.findByIdForPharmacy(
        id,
        actor.tenantId,
        runner,
      );

      return {
        proposal: listItem!,
        supplierOrder: minimalSupplierOrderDetail(order, items),
      };
    });
  }

  async rejectProposal(
    actor: PrescriptionActor,
    proposalId: string,
    body: RejectReorderProposalBody,
  ): Promise<{ proposal: ReorderProposalListItem }> {
    requirePharmacyCapability(actor, "pharmacy.reorder_proposal.approve");
    const id = parseUuid(proposalId, "invalid_proposal_id", "Proposal id must be a UUID.");
    const rejectionReason = parseRejectionReason(body?.rejectionReason);
    const rejectedAt = new Date().toISOString();

    const existing = await this.proposalRepo.findByIdForPharmacy(
      id,
      actor.tenantId,
    );
    if (!existing) {
      throw PrescriptionServiceError.notFound(
        "reorder_proposal_not_found",
        "Reorder proposal does not exist.",
      );
    }
    if (existing.status !== "pending") {
      throw PrescriptionServiceError.conflict(
        "invalid_proposal_status",
        `Proposal is "${existing.status}" and cannot be rejected.`,
        { currentStatus: existing.status, expectedStatus: "pending" },
      );
    }

    return await this.txRunner(async (runner: QueryRunner) => {
      const updated = await this.proposalRepo.markRejected(
        id,
        actor.tenantId,
        { rejectedAt, rejectionReason },
        runner,
      );
      if (!updated) {
        throw PrescriptionServiceError.conflict(
          "concurrent_proposal_change",
          "Proposal changed concurrently; please reload.",
        );
      }

      await this.outbox.appendEvent(
        {
          eventType: "stock.reorder_proposal_rejected",
          aggregateType: "stock_item",
          aggregateId: existing.stockItemId,
          tenantId: actor.tenantId,
          payload: {
            proposalId: id,
            stockItemId: existing.stockItemId,
            rejectionReason,
            rejectedAt,
          },
          metadata: {
            rejectedByUserId: actor.userId,
            requestId: actor.requestId ?? null,
          },
          correlationId: actor.requestId ?? null,
        },
        runner,
      );

      await this.auditFn(
        {
          actorUserId: actor.userId,
          tenantId: actor.tenantId,
          actorTenantId: actor.tenantId,
          actorRole: actor.role,
          action: "update",
          resourceType: "ReorderProposal",
          resourceId: id,
          purpose: "pharmacy.reorder_proposal_rejected",
          outcome: "success",
          metadata: { rejectionReason },
        },
        { runner, propagateErrors: true },
      );

      const listItem = await this.proposalRepo.findByIdForPharmacy(
        id,
        actor.tenantId,
        runner,
      );
      return { proposal: listItem! };
    });
  }

  async listSupplierOrders(
    actor: PrescriptionActor,
    query: ListSupplierOrdersQuery = {},
  ): Promise<{ items: SupplierOrderListItem[] }> {
    requirePharmacyCapability(actor, "pharmacy.supplier_order.read");
    const items = await this.orderRepo.listForPharmacy(actor.tenantId, {
      status: query.status ? parseOrderStatus(query.status) : null,
      limit: parseLimit(query.limit),
      offset: parseOffset(query.offset),
    });
    return { items };
  }

  async getSupplierOrder(
    actor: PrescriptionActor,
    orderId: string,
  ): Promise<SupplierOrderDetail> {
    requirePharmacyCapability(actor, "pharmacy.supplier_order.read");
    const id = parseUuid(orderId, "invalid_supplier_order_id", "Supplier order id must be a UUID.");
    const order = await this.orderRepo.findByIdForPharmacy(id, actor.tenantId);
    if (!order) {
      throw PrescriptionServiceError.notFound(
        "supplier_order_not_found",
        "Supplier order does not exist.",
      );
    }
    const [items, auditEvents, movements] = await Promise.all([
      this.orderRepo.listItemsForOrder(id),
      this.orderRepo.listAuditEventsForOrder(id, actor.tenantId),
      this.movementRepo.listBySupplierOrder(actor.tenantId, id),
    ]);

    const actors = buildSupplierOrderActors(order.createdByUserId, auditEvents);
    const stockReceipts = await buildStockReceipts(
      movements,
      items,
      this.stockRepo,
      actor.tenantId,
    );

    return { order, items, actors, stockReceipts };
  }

  async createSupplierOrder(
    actor: PrescriptionActor,
    body: CreateSupplierOrderBody,
  ): Promise<SupplierOrderDetail> {
    requirePharmacyCapability(actor, "pharmacy.supplier_order.create");
    const parsedItems = parseCreateOrderItems(body);
    const { items, supplierId: catalogSupplierId } = await this.resolveOrderLines(
      actor,
      parsedItems,
      body.supplierId != null && body.supplierId !== ""
        ? parseUuid(
          body.supplierId,
          "invalid_supplier_id",
          "supplierId must be a UUID.",
        )
        : null,
    );
    const notes = parseOptionalNotes(body.notes);
    const expectedDeliveryDate = parseOptionalDate(
      body.expectedDeliveryDate,
      "expectedDeliveryDate",
    );

    return await this.txRunner(async (runner: QueryRunner) => {
      const { order, items: lines } = await this.orderRepo.createDraft(
        {
          pharmacyTenantId: actor.tenantId,
          createdByUserId: actor.userId,
          supplierId: catalogSupplierId,
          notes,
          expectedDeliveryDate,
          items,
        },
        runner,
      );

      await this.outbox.appendEvent(
        {
          eventType: "stock.supplier_order_created",
          aggregateType: "supplier_order",
          aggregateId: order.id,
          tenantId: actor.tenantId,
          payload: {
            supplierOrderId: order.id,
            pharmacyTenantId: actor.tenantId,
            status: order.status,
            lineCount: lines.length,
          },
          metadata: {
            createdByUserId: actor.userId,
            requestId: actor.requestId ?? null,
          },
          correlationId: actor.requestId ?? null,
        },
        runner,
      );

      await this.auditFn(
        {
          actorUserId: actor.userId,
          tenantId: actor.tenantId,
          actorTenantId: actor.tenantId,
          actorRole: actor.role,
          action: "create",
          resourceType: "SupplierOrder",
          resourceId: order.id,
          purpose: "pharmacy.supplier_order_created",
          outcome: "success",
          metadata: { lineCount: lines.length },
        },
        { runner, propagateErrors: true },
      );

      return minimalSupplierOrderDetail(order, lines, {
        createdByUserId: actor.userId,
      });
    });
  }

  async submitSupplierOrder(
    actor: PrescriptionActor,
    orderId: string,
  ): Promise<SupplierOrderDetail> {
    requireSupplierOrderSubmitCapability(actor);
    const id = parseUuid(
      orderId,
      "invalid_supplier_order_id",
      "Supplier order id must be a UUID.",
    );

    const existing = await this.orderRepo.findByIdForPharmacy(id, actor.tenantId);
    if (!existing) {
      throw PrescriptionServiceError.notFound(
        "supplier_order_not_found",
        "Supplier order does not exist.",
      );
    }
    if (existing.status !== "draft") {
      throw PrescriptionServiceError.conflict(
        "invalid_supplier_order_status",
        `Order is "${existing.status}" and cannot be submitted.`,
        { currentStatus: existing.status, expectedStatus: "draft" },
      );
    }

    const lines = await this.orderRepo.listItemsForOrder(id);
    if (lines.length === 0) {
      throw PrescriptionServiceError.badRequest(
        "supplier_order_empty",
        "Cannot submit a supplier order with no lines.",
      );
    }

    const submittedAt = new Date().toISOString();

    return await this.txRunner(async (runner: QueryRunner) => {
      const order = await this.orderRepo.markSubmitted(
        id,
        actor.tenantId,
        submittedAt,
        runner,
      );
      if (!order) {
        throw PrescriptionServiceError.conflict(
          "concurrent_supplier_order_change",
          "Order changed concurrently; please reload.",
        );
      }

      await this.outbox.appendEvent(
        {
          eventType: "stock.supplier_order_submitted",
          aggregateType: "supplier_order",
          aggregateId: id,
          tenantId: actor.tenantId,
          payload: {
            supplierOrderId: id,
            pharmacyTenantId: actor.tenantId,
            status: order.status,
            lineCount: lines.length,
            submittedAt,
          },
          metadata: {
            submittedByUserId: actor.userId,
            requestId: actor.requestId ?? null,
          },
          correlationId: actor.requestId ?? null,
        },
        runner,
      );

      await this.auditFn(
        {
          actorUserId: actor.userId,
          tenantId: actor.tenantId,
          actorTenantId: actor.tenantId,
          actorRole: actor.role,
          action: "update",
          resourceType: "SupplierOrder",
          resourceId: id,
          purpose: "pharmacy.supplier_order_submitted",
          outcome: "success",
          metadata: { lineCount: lines.length, submittedAt },
        },
        { runner, propagateErrors: true },
      );

      return minimalSupplierOrderDetail(order, lines, {
        submittedByUserId: actor.userId,
      });
    });
  }

  async cancelSupplierOrder(
    actor: PrescriptionActor,
    orderId: string,
  ): Promise<SupplierOrderDetail> {
    requirePharmacyCapability(actor, "pharmacy.supplier_order.create");
    const id = parseUuid(
      orderId,
      "invalid_supplier_order_id",
      "Supplier order id must be a UUID.",
    );

    const existing = await this.orderRepo.findByIdForPharmacy(id, actor.tenantId);
    if (!existing) {
      throw PrescriptionServiceError.notFound(
        "supplier_order_not_found",
        "Supplier order does not exist.",
      );
    }
    if (existing.status !== "draft" && existing.status !== "submitted") {
      throw PrescriptionServiceError.conflict(
        "invalid_supplier_order_status",
        `Order is "${existing.status}" and cannot be cancelled by the pharmacy.`,
        { currentStatus: existing.status },
      );
    }

    const cancelledAt = new Date().toISOString();
    const lines = await this.orderRepo.listItemsForOrder(id);

    return await this.txRunner(async (runner: QueryRunner) => {
      const order = await this.orderRepo.markCancelledByPharmacy(
        id,
        actor.tenantId,
        cancelledAt,
        runner,
      );
      if (!order) {
        throw PrescriptionServiceError.conflict(
          "invalid_supplier_order_status",
          "Order could not be cancelled.",
        );
      }

      await this.outbox.appendEvent(
        {
          eventType: "stock.supplier_order_cancelled",
          aggregateType: "supplier_order",
          aggregateId: id,
          tenantId: actor.tenantId,
          payload: {
            supplierOrderId: id,
            pharmacyTenantId: actor.tenantId,
            status: order.status,
            cancelledAt,
            cancelledBy: "pharmacy",
          },
          metadata: {
            cancelledByUserId: actor.userId,
            requestId: actor.requestId ?? null,
          },
          correlationId: actor.requestId ?? null,
        },
        runner,
      );

      await this.auditFn(
        {
          actorUserId: actor.userId,
          tenantId: actor.tenantId,
          actorTenantId: actor.tenantId,
          actorRole: actor.role,
          action: "update",
          resourceType: "SupplierOrder",
          resourceId: id,
          purpose: "pharmacy.supplier_order_cancelled",
          outcome: "success",
          metadata: { cancelledAt },
        },
        { runner, propagateErrors: true },
      );

      return minimalSupplierOrderDetail(order, lines, {
        createdByUserId: existing.createdByUserId,
      });
    });
  }

  async receiveSupplierOrder(
    actor: PrescriptionActor,
    orderId: string,
    body: ReceiveSupplierOrderBody = {},
  ): Promise<ReceiveSupplierOrderResult> {
    requirePharmacyCapability(actor, "pharmacy.supplier_order.receive");
    const id = parseUuid(
      orderId,
      "invalid_supplier_order_id",
      "Supplier order id must be a UUID.",
    );

    const existing = await this.orderRepo.findByIdForPharmacy(id, actor.tenantId);
    if (!existing) {
      throw PrescriptionServiceError.notFound(
        "supplier_order_not_found",
        "Supplier order does not exist.",
      );
    }
    const receivableStatuses = new Set([
      "submitted",
      "acknowledged",
      "shipped",
      "partially_received",
    ]);
    if (!receivableStatuses.has(existing.status)) {
      throw PrescriptionServiceError.conflict(
        "invalid_supplier_order_status",
        `Order is "${existing.status}" and cannot be received.`,
        {
          currentStatus: existing.status,
          expectedStatus: "submitted|acknowledged|shipped|partially_received",
        },
      );
    }

    const orderLines = await this.orderRepo.listItemsForOrder(id);
    const receiptPlan = buildReceivePlan(orderLines, body);
    if (receiptPlan.length === 0) {
      throw PrescriptionServiceError.badRequest(
        "nothing_to_receive",
        "All lines are already fully received.",
      );
    }

    const receivedAt = new Date().toISOString();

    const txResult = await this.txRunner(async (runner: QueryRunner) => {
      const stockImpacts: SupplierOrderStockImpact[] = [];

      for (const plan of receiptPlan) {
        const line = plan.line;
        const stockBefore = await this.stockRepo.findPrimaryStockItemByMedication(
          actor.tenantId,
          line.medicationCode,
          line.medicationCodeSystem,
          runner,
        );
        if (!stockBefore) {
          throw PrescriptionServiceError.notFound(
            "stock_item_not_found_for_medication",
            `No pharmacy stock item exists for ${line.medicationCodeSystem}/${line.medicationCode}. Create stock before receiving.`,
            {
              medicationCode: line.medicationCode,
              medicationCodeSystem: line.medicationCodeSystem,
            },
          );
        }

        const updatedItem = await this.orderRepo.incrementItemQuantityReceived(
          {
            orderItemId: line.id,
            supplierOrderId: id,
            quantityDelta: plan.quantity,
          },
          runner,
        );
        if (!updatedItem) {
          throw PrescriptionServiceError.conflict(
            "invalid_receive_quantity",
            `Cannot receive ${plan.quantity} units for line ${line.id}.`,
            { orderItemId: line.id, quantity: plan.quantity },
          );
        }

        const stockAfter = await this.stockRepo.adjustAvailableByDelta(
          stockBefore.id,
          actor.tenantId,
          plan.quantity,
          runner,
        );
        if (!stockAfter) {
          throw PrescriptionServiceError.conflict(
            "stock_adjust_failed",
            "Failed to apply received quantity to stock.",
          );
        }

        await this.movementRepo.recordSupplierOrderReceived(
          {
            pharmacyTenantId: actor.tenantId,
            stockItemId: stockBefore.id,
            quantity: plan.quantity,
            supplierOrderId: id,
            supplierOrderItemId: line.id,
            actorUserId: actor.userId,
            metadata: {
              medicationCode: line.medicationCode,
              medicationCodeSystem: line.medicationCodeSystem,
            },
          },
          runner,
        );

        stockImpacts.push({
          orderItemId: line.id,
          stockItemId: stockBefore.id,
          medicationCode: line.medicationCode,
          medicationCodeSystem: line.medicationCodeSystem,
          quantityReceived: plan.quantity,
          quantityAvailableBefore: stockBefore.quantityAvailable,
          quantityAvailableAfter: stockAfter.quantityAvailable,
        });
      }

      const refreshedLines = await this.orderRepo.listItemsForOrder(id, runner);
      if (stockImpacts.length === 0) {
        throw PrescriptionServiceError.conflict(
          "receive_failed",
          "Receive did not apply any stock updates.",
        );
      }
      const allReceived = refreshedLines.every(
        (l) => l.quantityReceived >= l.quantityOrdered,
      );

      const nextStatus: "partially_received" | "received" = allReceived
        ? "received"
        : "partially_received";
      const order = await this.orderRepo.updateOrderReceiveStatus(
        id,
        actor.tenantId,
        {
          status: nextStatus,
          receivedAt: allReceived ? receivedAt : null,
        },
        runner,
      );
      if (!order) {
        throw PrescriptionServiceError.conflict(
          "concurrent_supplier_order_change",
          "Order changed concurrently; please reload.",
        );
      }

      await this.outbox.appendEvent(
        {
          eventType: "stock.supplier_order_received",
          aggregateType: "supplier_order",
          aggregateId: id,
          tenantId: actor.tenantId,
          payload: {
            supplierOrderId: id,
            pharmacyTenantId: actor.tenantId,
            status: order.status,
            lineCount: refreshedLines.length,
            receivedAt: order.receivedAt ?? receivedAt,
            stockItemIds: stockImpacts.map((s) => s.stockItemId),
          },
          metadata: {
            receivedByUserId: actor.userId,
            requestId: actor.requestId ?? null,
          },
          correlationId: actor.requestId ?? null,
        },
        runner,
      );

      await this.auditFn(
        {
          actorUserId: actor.userId,
          tenantId: actor.tenantId,
          actorTenantId: actor.tenantId,
          actorRole: actor.role,
          action: "update",
          resourceType: "SupplierOrder",
          resourceId: id,
          purpose: "pharmacy.supplier_order_received",
          outcome: "success",
          metadata: {
            status: order.status,
            linesReceived: stockImpacts.length,
            stockImpacts: stockImpacts.map((s) => ({
              orderItemId: s.orderItemId,
              stockItemId: s.stockItemId,
              quantityReceived: s.quantityReceived,
            })),
          },
        },
        { runner, propagateErrors: true },
      );

      return {
        order,
        items: refreshedLines,
        stockImpacts,
      };
    });

    for (const impact of txResult.stockImpacts) {
      try {
        const item = await this.stockRepo.findByIdForPharmacy(
          impact.stockItemId,
          actor.tenantId,
        );
        if (item) await this.lowStockDetection.processStockItem(item);
      } catch (err) {
        console.warn(
          `[PharmacySupplierService] low-stock detection after receive failed for stock=${impact.stockItemId}: ${
            err instanceof Error ? err.message : String(err)
          }`,
        );
      }
    }

    return txResult;
  }

  private async resolveOrderLines(
    actor: PrescriptionActor,
    lines: CreateSupplierOrderLineInput[],
    supplierIdFromBody: string | null,
  ): Promise<{ items: CreateSupplierOrderLineInput[]; supplierId: string | null }> {
    const resolved: CreateSupplierOrderLineInput[] = [];
    let catalogSupplierId: string | null = null;

    for (const [index, line] of lines.entries()) {
      const b2bId = line.b2bSupplierProductId?.trim() ?? "";
      if (b2bId) {
        const product = await this.catalogRepo.findAccessibleProductForPharmacy(
          b2bId,
          actor.tenantId,
        );
        if (!product) {
          throw PrescriptionServiceError.notFound(
            "b2b_product_not_found",
            `Line ${index + 1}: B2B catalogue product is not available for this pharmacy.`,
          );
        }
        if (
          catalogSupplierId != null &&
          catalogSupplierId !== product.supplierTenantId
        ) {
          throw PrescriptionServiceError.badRequest(
            "mixed_supplier_catalog_lines",
            "All catalogue lines on one order must belong to the same supplier.",
          );
        }
        catalogSupplierId = product.supplierTenantId;

        if (
          supplierIdFromBody != null &&
          supplierIdFromBody !== product.supplierTenantId
        ) {
          throw PrescriptionServiceError.badRequest(
            "supplier_id_mismatch",
            "supplierId does not match the catalogue product supplier.",
          );
        }

        const medicationCode = product.medicationCode?.trim() ||
          product.supplierSku;
        const medicationCodeSystem = product.medicationCodeSystem
          ? parseCodeSystem(product.medicationCodeSystem)
          : "internal";

        resolved.push({
          b2bSupplierProductId: product.productId,
          medicationCode,
          medicationCodeSystem,
          medicationName: product.displayName,
          quantityOrdered: line.quantityOrdered,
          unitCost: Number(product.unitPrice),
          expectedDeliveryDate: line.expectedDeliveryDate,
        });
        continue;
      }

      if (!line.medicationCode?.trim() || !line.medicationName?.trim()) {
        throw PrescriptionServiceError.badRequest(
          "invalid_order_line",
          `Line ${index + 1}: medicationCode and medicationName are required for manual lines.`,
        );
      }

      resolved.push(line);
    }

    const supplierId = supplierIdFromBody ?? catalogSupplierId;
    return { items: resolved, supplierId };
  }
}

function minimalSupplierOrderDetail(
  order: SupplierOrder,
  items: SupplierOrderItem[],
  actors?: Partial<SupplierOrderActors>,
): SupplierOrderDetail {
  return {
    order,
    items,
    actors: {
      createdByUserId: actors?.createdByUserId ?? order.createdByUserId,
      submittedByUserId: actors?.submittedByUserId ?? null,
      receivedByUserId: actors?.receivedByUserId ?? null,
    },
    stockReceipts: [],
  };
}

function buildSupplierOrderActors(
  createdByUserId: string,
  auditEvents: Array<{ purpose: string; actorUserId: string; createdAt: string }>,
): SupplierOrderActors {
  let submittedByUserId: string | null = null;
  let receivedByUserId: string | null = null;

  for (const event of auditEvents) {
    if (event.purpose === "pharmacy.supplier_order_submitted" && !submittedByUserId) {
      submittedByUserId = event.actorUserId;
    }
    if (event.purpose === "pharmacy.supplier_order_received") {
      receivedByUserId = event.actorUserId;
    }
  }

  return { createdByUserId, submittedByUserId, receivedByUserId };
}

async function buildStockReceipts(
  movements: StockMovement[],
  items: SupplierOrderItem[],
  stockRepo: PharmacyStockRepository,
  pharmacyTenantId: string,
): Promise<SupplierOrderStockReceipt[]> {
  const itemsById = new Map(items.map((line) => [line.id, line]));
  const receipts: SupplierOrderStockReceipt[] = [];

  for (const movement of movements) {
    const meta = movement.metadata ?? {};
    const orderItemId = typeof meta.supplierOrderItemId === "string"
      ? meta.supplierOrderItemId
      : null;
    const line = orderItemId ? itemsById.get(orderItemId) : undefined;
    const stockItem = await stockRepo.findByIdForPharmacy(
      movement.stockItemId,
      pharmacyTenantId,
    );
    const qty = Math.abs(movement.quantityDelta);
    receipts.push({
      movementId: movement.id,
      stockItemId: movement.stockItemId,
      medicationCode: line?.medicationCode ?? stockItem?.medicationCode ?? "—",
      medicationCodeSystem: line?.medicationCodeSystem ??
        stockItem?.medicationCodeSystem ?? "internal",
      medicationName: line?.medicationName ?? stockItem?.medicationName ?? "Stock item",
      quantityReceived: qty,
      actorUserId: movement.actorUserId,
      receivedAt: movement.createdAt,
    });
  }

  return receipts;
}

function requireSupplierOrderSubmitCapability(actor: PrescriptionActor): void {
  requirePharmacyCapability(actor, "pharmacy.supplier_order.read");
  const canSubmit =
    hasPharmacyCapability(actor.role, "pharmacy.supplier_order.submit") ||
    hasPharmacyCapability(actor.role, "pharmacy.supplier_order.create");
  if (!canSubmit) {
    throw PrescriptionServiceError.forbidden(
      "missing_pharmacy_capability",
      "This action requires the 'pharmacy.supplier_order.submit' or 'pharmacy.supplier_order.create' capability.",
      {
        capability: "pharmacy.supplier_order.submit",
        role: actor.role,
      },
    );
  }
}

interface ReceiveLinePlan {
  line: SupplierOrderItem;
  quantity: number;
}

function buildReceivePlan(
  lines: SupplierOrderItem[],
  body: ReceiveSupplierOrderBody,
): ReceiveLinePlan[] {
  const byId = new Map(lines.map((l) => [l.id, l]));

  if (body.lines != null && body.lines.length > 0) {
    const plan: ReceiveLinePlan[] = [];
    for (const [index, entry] of body.lines.entries()) {
      const orderItemId = typeof entry?.orderItemId === "string"
        ? entry.orderItemId.trim()
        : "";
      if (!orderItemId) {
        throw PrescriptionServiceError.badRequest(
          "invalid_receive_line",
          `lines[${index}].orderItemId is required.`,
        );
      }
      const line = byId.get(orderItemId);
      if (!line) {
        throw PrescriptionServiceError.badRequest(
          "unknown_order_line",
          `lines[${index}] does not belong to this supplier order.`,
          { orderItemId },
        );
      }
      const remaining = line.quantityOrdered - line.quantityReceived;
      const qty = entry.quantityReceived != null
        ? parsePositiveQuantity(
          entry.quantityReceived,
          `lines[${index}].quantityReceived`,
        )
        : remaining;
      if (qty > remaining) {
        throw PrescriptionServiceError.badRequest(
          "invalid_receive_quantity",
          `lines[${index}] cannot receive more than the remaining ${remaining} units.`,
          { orderItemId, remaining, requested: qty },
        );
      }
      if (qty > 0) plan.push({ line, quantity: qty });
    }
    return plan;
  }

  return lines
    .map((line) => ({
      line,
      quantity: line.quantityOrdered - line.quantityReceived,
    }))
    .filter((p) => p.quantity > 0);
}

function parseCreateOrderItems(
  body: CreateSupplierOrderBody,
): CreateSupplierOrderLineInput[] {
  if (!Array.isArray(body?.items) || body.items.length === 0) {
    throw PrescriptionServiceError.badRequest(
      "supplier_order_items_required",
      "At least one order line is required.",
    );
  }
  if (body.items.length > 50) {
    throw PrescriptionServiceError.badRequest(
      "too_many_order_lines",
      "A supplier order cannot exceed 50 lines.",
    );
  }
  return body.items.map((line, index) => {
    const b2bSupplierProductId = typeof line?.b2bSupplierProductId === "string"
      ? line.b2bSupplierProductId.trim()
      : "";
    const quantityOrdered = parsePositiveQuantity(
      line?.quantityOrdered,
      `items[${index}].quantityOrdered`,
    );
    const expectedDeliveryDate = line?.expectedDeliveryDate != null
      ? parseOptionalDate(
        line.expectedDeliveryDate,
        `items[${index}].expectedDeliveryDate`,
      )
      : undefined;

    if (b2bSupplierProductId) {
      parseUuid(
        b2bSupplierProductId,
        "invalid_b2b_product_id",
        `Line ${index + 1}: b2bSupplierProductId must be a UUID.`,
      );
      return {
        b2bSupplierProductId,
        medicationCode: typeof line?.medicationCode === "string"
          ? line.medicationCode.trim()
          : "",
        medicationCodeSystem: typeof line?.medicationCodeSystem === "string"
          ? parseCodeSystem(line.medicationCodeSystem)
          : "internal",
        medicationName: typeof line?.medicationName === "string"
          ? line.medicationName.trim()
          : "",
        quantityOrdered,
        expectedDeliveryDate: expectedDeliveryDate ?? undefined,
      };
    }

    const medicationCode = typeof line?.medicationCode === "string"
      ? line.medicationCode.trim()
      : "";
    if (!medicationCode) {
      throw PrescriptionServiceError.badRequest(
        "invalid_order_line",
        `Line ${index + 1}: medicationCode is required.`,
      );
    }
    const medicationCodeSystem = parseCodeSystem(line?.medicationCodeSystem);
    const medicationName = typeof line?.medicationName === "string"
      ? line.medicationName.trim()
      : "";
    if (!medicationName) {
      throw PrescriptionServiceError.badRequest(
        "invalid_order_line",
        `Line ${index + 1}: medicationName is required.`,
      );
    }
    const unitCost = line?.unitCost != null
      ? parseOptionalUnitCost(line.unitCost)
      : undefined;
    return {
      medicationCode,
      medicationCodeSystem,
      medicationName,
      quantityOrdered,
      unitCost,
      expectedDeliveryDate: expectedDeliveryDate ?? undefined,
    };
  });
}

function parseCatalogRegulatoryType(raw: string): string {
  const value = raw.trim();
  if (!(PRODUCT_REGULATION_TYPES as readonly string[]).includes(value)) {
    throw PrescriptionServiceError.badRequest(
      "invalid_regulatory_type",
      "Unknown regulatory type filter.",
    );
  }
  return value;
}

function parseCodeSystem(raw: unknown): MedicationCodeSystem {
  if (typeof raw !== "string" || !CODE_SYSTEMS.has(raw.trim())) {
    throw PrescriptionServiceError.badRequest(
      "invalid_medication_code_system",
      "Unknown medication code system.",
    );
  }
  return raw.trim() as MedicationCodeSystem;
}

function parseProposalStatus(raw: string): ReorderProposalStatus {
  const s = raw.trim();
  if (!PROPOSAL_STATUSES.has(s)) {
    throw PrescriptionServiceError.badRequest(
      "invalid_proposal_status",
      "Unknown proposal status filter.",
    );
  }
  return s as ReorderProposalStatus;
}

function parseOrderStatus(raw: string): SupplierOrderStatus {
  const s = raw.trim();
  if (!ORDER_STATUSES.has(s)) {
    throw PrescriptionServiceError.badRequest(
      "invalid_supplier_order_status",
      "Unknown supplier order status filter.",
    );
  }
  return s as SupplierOrderStatus;
}

function parseRejectionReason(raw: unknown): string {
  if (typeof raw !== "string") {
    throw PrescriptionServiceError.badRequest(
      "rejection_reason_required",
      "A rejection reason is required.",
    );
  }
  const reason = raw.trim();
  if (reason.length < MIN_REJECTION_REASON_LENGTH) {
    throw PrescriptionServiceError.badRequest(
      "rejection_reason_required",
      `Rejection reason must be at least ${MIN_REJECTION_REASON_LENGTH} characters.`,
    );
  }
  return reason;
}

function parseOptionalNotes(raw: unknown): string | null {
  if (raw == null || raw === "") return null;
  if (typeof raw !== "string") {
    throw PrescriptionServiceError.badRequest(
      "invalid_notes",
      "notes must be a string.",
    );
  }
  const notes = raw.trim();
  return notes.length > 0 ? notes : null;
}

function parseOptionalDate(
  raw: unknown,
  field: string,
): string | null {
  if (raw == null || raw === "") return null;
  if (typeof raw !== "string") {
    throw PrescriptionServiceError.badRequest(
      "invalid_date",
      `${field} must be an ISO date string (YYYY-MM-DD).`,
    );
  }
  const s = raw.trim();
  if (!/^\d{4}-\d{2}-\d{2}$/.test(s)) {
    throw PrescriptionServiceError.badRequest(
      "invalid_date",
      `${field} must be YYYY-MM-DD.`,
    );
  }
  return s;
}

function parseOptionalUnitCost(raw: number): number {
  if (!Number.isFinite(raw) || raw < 0) {
    throw PrescriptionServiceError.badRequest(
      "invalid_unit_cost",
      "unitCost must be a non-negative number.",
    );
  }
  return raw;
}

function parsePositiveQuantity(raw: unknown, field: string): number {
  if (raw == null || !Number.isFinite(raw) || Number(raw) <= 0) {
    throw PrescriptionServiceError.badRequest(
      "invalid_quantity",
      `${field} must be a positive number.`,
    );
  }
  return Number(raw);
}

function parseUuid(
  raw: string,
  code: string,
  message: string,
): string {
  if (!isUuid(raw)) {
    throw PrescriptionServiceError.badRequest(code, message);
  }
  return raw.trim();
}

function isUuid(v: string): boolean {
  return UUID_RE.test(v.trim());
}

function parseLimit(v: number | string | null | undefined): number {
  if (v == null || v === "") return DEFAULT_LIST_LIMIT;
  const n = typeof v === "number" ? v : Number.parseInt(String(v), 10);
  if (!Number.isFinite(n) || n < 1) return DEFAULT_LIST_LIMIT;
  return Math.min(n, MAX_LIST_LIMIT);
}

function parseOffset(v: number | string | null | undefined): number {
  if (v == null || v === "") return 0;
  const n = typeof v === "number" ? v : Number.parseInt(String(v), 10);
  if (!Number.isFinite(n) || n < 0) return 0;
  return n;
}

export const pharmacySupplierService = new PharmacySupplierService();
