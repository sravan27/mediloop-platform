/**
 * Supplier order fulfilment — Track A P2 (acknowledge / ship / cancel).
 */

import { postgresService } from "../../../shared/services/postgresService.ts";
import { logFhirAuditEvent } from "../../fhir/fhir.audit.ts";
import { PrescriptionServiceError } from "../../prescriptions/services/errors.ts";
import { OutboxRepository } from "../../shared/events/outboxRepository.ts";
import { withTransaction } from "../../../shared/services/transaction.ts";
import type { QueryRunner } from "../../../shared/services/transaction.ts";
import type { DomainEventType } from "../../prescriptions/types/statuses.ts";
import { requireSupplierCapability } from "../authorization/supplierAuthorization.ts";
import {
  SupplierOrderReadRepository,
  supplierOrderReadRepository,
} from "../repositories/supplierOrderReadRepository.ts";
import {
  SupplierOrderWriteRepository,
  supplierOrderWriteRepository,
} from "../repositories/supplierOrderWriteRepository.ts";
import { SupplierTenantRepository, supplierTenantRepository } from "../repositories/supplierTenantRepository.ts";
import type { SupplierActor } from "../types/supplierActor.ts";
import type { SanitizedSupplierOrderDetail } from "../types/supplierOrderViews.ts";
import {
  SupplierOrderViewService,
  supplierOrderViewService,
} from "./supplierOrderViewService.ts";

const UUID_RE =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

function parseUuid(orderId: string): string {
  const id = orderId.trim();
  if (!UUID_RE.test(id)) {
    throw PrescriptionServiceError.badRequest(
      "invalid_supplier_order_id",
      "Supplier order id must be a UUID.",
    );
  }
  return id;
}

export interface ShipSupplierOrderBody {
  carrier?: string | null;
  trackingNumber?: string | null;
}

export class SupplierOrderFulfillmentService {
  constructor(
    private readonly orderReadRepo: SupplierOrderReadRepository =
      supplierOrderReadRepository,
    private readonly orderWriteRepo: SupplierOrderWriteRepository =
      supplierOrderWriteRepository,
    private readonly supplierTenantRepo: SupplierTenantRepository =
      supplierTenantRepository,
    private readonly viewService: SupplierOrderViewService =
      supplierOrderViewService,
    private readonly outbox: OutboxRepository = new OutboxRepository(),
    private readonly auditFn: typeof logFhirAuditEvent = logFhirAuditEvent,
    private readonly txRunner: typeof withTransaction = withTransaction,
  ) {}

  async assertActiveSupplierForFulfil(actor: SupplierActor): Promise<void> {
    requireSupplierCapability(actor, "supplier.orders.fulfil");
    const profile = await this.supplierTenantRepo.findByTenantId(
      actor.supplierTenantId,
    );
    if (!profile) {
      throw PrescriptionServiceError.notFound(
        "supplier_tenant_not_found",
        "Supplier workspace does not exist.",
      );
    }
    if (profile.status !== "active") {
      throw PrescriptionServiceError.forbidden(
        "supplier_tenant_not_active",
        `Supplier workspace is "${profile.status}" and cannot fulfil orders.`,
        { status: profile.status },
      );
    }
  }

  private async loadOrderForFulfil(
    actor: SupplierActor,
    orderId: string,
  ) {
    await this.assertActiveSupplierForFulfil(actor);
    const order = await this.orderReadRepo.findByIdForSupplier(
      actor.supplierTenantId,
      orderId,
    );
    if (!order) {
      throw PrescriptionServiceError.notFound(
        "supplier_order_not_found",
        "Supplier order does not exist.",
      );
    }
    if (order.supplierId == null) {
      throw PrescriptionServiceError.conflict(
        "supplier_order_not_linked",
        "Order is not linked to a supplier tenant.",
      );
    }
    return order;
  }

  private conflictStatus(
    currentStatus: string,
    expected: string,
  ): never {
    throw PrescriptionServiceError.conflict(
      "invalid_supplier_order_status",
      `Order is "${currentStatus}" and cannot transition (${expected}).`,
      { currentStatus, expectedStatus: expected },
    );
  }

  private async emitFulfilment(
    runner: QueryRunner,
    actor: SupplierActor,
    input: {
      orderId: string;
      pharmacyTenantId: string;
      status: string;
      eventType: DomainEventType;
      auditPurpose: string;
      payload: Record<string, unknown>;
    },
  ): Promise<void> {
    await this.outbox.appendEvent(
      {
        eventType: input.eventType,
        aggregateType: "supplier_order",
        aggregateId: input.orderId,
        tenantId: actor.supplierTenantId,
        payload: {
          supplierOrderId: input.orderId,
          pharmacyTenantId: input.pharmacyTenantId,
          supplierTenantId: actor.supplierTenantId,
          status: input.status,
          ...input.payload,
        },
        metadata: {
          fulfilledByUserId: actor.userId,
        },
        correlationId: null,
      },
      runner,
    );

    await this.auditFn(
      {
        actorUserId: actor.userId,
        tenantId: actor.supplierTenantId,
        actorTenantId: actor.supplierTenantId,
        actorRole: actor.role,
        action: "update",
        resourceType: "SupplierOrder",
        resourceId: input.orderId,
        purpose: input.auditPurpose,
        outcome: "success",
        metadata: input.payload,
      },
      { runner, propagateErrors: true },
    );
  }

  async acknowledgeOrder(
    actor: SupplierActor,
    orderIdRaw: string,
  ): Promise<SanitizedSupplierOrderDetail> {
    const orderId = parseUuid(orderIdRaw);
    const existing = await this.loadOrderForFulfil(actor, orderId);

    if (existing.status === "acknowledged") {
      return this.viewService.getOrder(actor, orderId);
    }
    if (existing.status === "shipped" || existing.status === "received" ||
      existing.status === "partially_received") {
      this.conflictStatus(existing.status, "submitted");
    }
    if (existing.status !== "submitted") {
      this.conflictStatus(existing.status, "submitted");
    }

    const acknowledgedAt = new Date().toISOString();

    await this.txRunner(async (runner) => {
      const updated = await this.orderWriteRepo.markAcknowledged(
        orderId,
        actor.supplierTenantId,
        acknowledgedAt,
        runner,
      );
      if (!updated) {
        throw PrescriptionServiceError.conflict(
          "invalid_supplier_order_status",
          "Order could not be acknowledged (status may have changed).",
        );
      }

      await this.emitFulfilment(runner, actor, {
        orderId,
        pharmacyTenantId: existing.pharmacyTenantId,
        status: updated.status,
        eventType: "stock.supplier_order_acknowledged",
        auditPurpose: "supplier.supplier_order_acknowledged",
        payload: { acknowledgedAt },
      });
    });

    return this.viewService.getOrder(actor, orderId);
  }

  async shipOrder(
    actor: SupplierActor,
    orderIdRaw: string,
    body: ShipSupplierOrderBody = {},
  ): Promise<SanitizedSupplierOrderDetail> {
    const orderId = parseUuid(orderIdRaw);
    const existing = await this.loadOrderForFulfil(actor, orderId);

    if (existing.status === "shipped") {
      return this.viewService.getOrder(actor, orderId);
    }
    if (existing.status === "received" || existing.status === "partially_received") {
      this.conflictStatus(existing.status, "acknowledged");
    }
    if (existing.status !== "acknowledged") {
      this.conflictStatus(existing.status, "acknowledged");
    }

    const carrier = body.carrier?.trim() || null;
    const trackingNumber = body.trackingNumber?.trim() || null;
    const shippedAt = new Date().toISOString();

    await this.txRunner(async (runner) => {
      const updated = await this.orderWriteRepo.markShipped(
        orderId,
        actor.supplierTenantId,
        { shippedAt, carrier, trackingNumber },
        runner,
      );
      if (!updated) {
        throw PrescriptionServiceError.conflict(
          "invalid_supplier_order_status",
          "Order could not be shipped (status may have changed).",
        );
      }

      await this.emitFulfilment(runner, actor, {
        orderId,
        pharmacyTenantId: existing.pharmacyTenantId,
        status: updated.status,
        eventType: "stock.supplier_order_shipped",
        auditPurpose: "supplier.supplier_order_shipped",
        payload: { shippedAt, carrier, trackingNumber },
      });
    });

    return this.viewService.getOrder(actor, orderId);
  }

  async cancelOrder(
    actor: SupplierActor,
    orderIdRaw: string,
  ): Promise<SanitizedSupplierOrderDetail> {
    const orderId = parseUuid(orderIdRaw);
    const existing = await this.loadOrderForFulfil(actor, orderId);

    if (existing.status === "cancelled") {
      return this.viewService.getOrder(actor, orderId);
    }
    if (existing.status !== "submitted" && existing.status !== "acknowledged") {
      this.conflictStatus(existing.status, "submitted|acknowledged");
    }

    const items = await this.orderReadRepo.listItemsForOrder(orderId);
    if (items.some((line) => line.quantityReceived > 0)) {
      throw PrescriptionServiceError.conflict(
        "supplier_order_partially_received",
        "Cannot cancel an order with received quantities.",
      );
    }

    const cancelledAt = new Date().toISOString();

    await this.txRunner(async (runner) => {
      const updated = await this.orderWriteRepo.markCancelledBySupplier(
        orderId,
        actor.supplierTenantId,
        cancelledAt,
        runner,
      );
      if (!updated) {
        throw PrescriptionServiceError.conflict(
          "invalid_supplier_order_status",
          "Order could not be cancelled.",
        );
      }

      await this.emitFulfilment(runner, actor, {
        orderId,
        pharmacyTenantId: existing.pharmacyTenantId,
        status: updated.status,
        eventType: "stock.supplier_order_cancelled",
        auditPurpose: "supplier.supplier_order_cancelled",
        payload: { cancelledAt },
      });
    });

    return this.viewService.getOrder(actor, orderId);
  }

  async rejectOrder(
    actor: SupplierActor,
    orderIdRaw: string,
    body: { reason?: string | null } = {},
  ): Promise<SanitizedSupplierOrderDetail> {
    const reason = body.reason?.trim();
    if (reason) {
      const orderId = parseUuid(orderIdRaw);
      const existing = await this.loadOrderForFulfil(actor, orderId);
      if (existing.notes) {
        await postgresService.query(
          `UPDATE supplier_orders SET notes = $2 WHERE id = $1`,
          [orderId, `${existing.notes}\n[rejected] ${reason}`],
        );
      } else {
        await postgresService.query(
          `UPDATE supplier_orders SET notes = $2 WHERE id = $1`,
          [orderId, `[rejected] ${reason}`],
        );
      }
    }
    return await this.cancelOrder(actor, orderIdRaw);
  }

  async markDelivered(
    actor: SupplierActor,
    orderIdRaw: string,
  ): Promise<SanitizedSupplierOrderDetail> {
    const orderId = parseUuid(orderIdRaw);
    const existing = await this.loadOrderForFulfil(actor, orderId);

    if (existing.deliveredAt) {
      return this.viewService.getOrder(actor, orderId);
    }
    if (existing.status !== "shipped") {
      this.conflictStatus(existing.status, "shipped");
    }

    const deliveredAt = new Date().toISOString();

    await this.txRunner(async (runner) => {
      const updated = await this.orderWriteRepo.markDelivered(
        orderId,
        actor.supplierTenantId,
        deliveredAt,
        runner,
      );
      if (!updated) {
        throw PrescriptionServiceError.conflict(
          "invalid_supplier_order_status",
          "Order could not be marked delivered.",
        );
      }

      await this.emitFulfilment(runner, actor, {
        orderId,
        pharmacyTenantId: existing.pharmacyTenantId,
        status: updated.status,
        eventType: "stock.supplier_order_delivered",
        auditPurpose: "supplier.supplier_order_delivered",
        payload: { deliveredAt },
      });
    });

    return this.viewService.getOrder(actor, orderId);
  }
}

export const supplierOrderFulfillmentService =
  new SupplierOrderFulfillmentService();
