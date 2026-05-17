/**
 * Sanitized supplier order reads — Track A P1.
 */

import { PrescriptionServiceError } from "../../prescriptions/services/errors.ts";
import { requireSupplierCapability } from "../authorization/supplierAuthorization.ts";
import { pharmacySupplierRelationshipRepository } from "../repositories/pharmacySupplierRelationshipRepository.ts";
import {
  SupplierOrderReadRepository,
  supplierOrderReadRepository,
} from "../repositories/supplierOrderReadRepository.ts";
import { SupplierTenantRepository, supplierTenantRepository } from "../repositories/supplierTenantRepository.ts";
import type { SupplierActor } from "../types/supplierActor.ts";
import type {
  SanitizedSupplierOrderDetail,
  SanitizedSupplierOrderLine,
  SanitizedSupplierOrderListItem,
} from "../types/supplierOrderViews.ts";
import type { SupplierOrderStatus } from "../../prescriptions/types/statuses.ts";

export interface ListSupplierOrdersQuery {
  status?: string | null;
  limit?: number | string | null;
  offset?: number | string | null;
}

function parseLimit(raw: number | string | null | undefined): number {
  if (raw == null || raw === "") return 100;
  const n = typeof raw === "number" ? raw : Number(raw);
  if (!Number.isFinite(n) || n < 1) {
    throw PrescriptionServiceError.badRequest(
      "invalid_limit",
      "limit must be a positive number.",
    );
  }
  return Math.min(n, 200);
}

function parseOffset(raw: number | string | null | undefined): number {
  if (raw == null || raw === "") return 0;
  const n = typeof raw === "number" ? raw : Number(raw);
  if (!Number.isFinite(n) || n < 0) {
    throw PrescriptionServiceError.badRequest(
      "invalid_offset",
      "offset must be zero or greater.",
    );
  }
  return n;
}

const ORDER_STATUSES: ReadonlySet<string> = new Set([
  "submitted",
  "acknowledged",
  "shipped",
  "partially_received",
  "received",
  "cancelled",
]);

function parseOrderStatus(raw: string | null | undefined): SupplierOrderStatus | null {
  if (raw == null || raw === "") return null;
  const s = raw.trim();
  if (!ORDER_STATUSES.has(s)) {
    throw PrescriptionServiceError.badRequest(
      "invalid_order_status",
      `Invalid status filter: ${s}`,
    );
  }
  return s as SupplierOrderStatus;
}

function toLine(item: {
  id: string;
  medicationName: string;
  medicationCode: string;
  medicationCodeSystem: string;
  quantityOrdered: number;
  quantityReceived: number;
}): SanitizedSupplierOrderLine {
  const quantityRemaining = Math.max(
    0,
    item.quantityOrdered - item.quantityReceived,
  );
  return {
    orderItemId: item.id,
    medicationName: item.medicationName,
    medicationCode: item.medicationCode,
    medicationCodeSystem: item.medicationCodeSystem,
    quantityOrdered: item.quantityOrdered,
    quantityReceived: item.quantityReceived,
    quantityRemaining,
  };
}

export class SupplierOrderViewService {
  constructor(
    private readonly orderReadRepo: SupplierOrderReadRepository =
      supplierOrderReadRepository,
    private readonly supplierTenantRepo: SupplierTenantRepository =
      supplierTenantRepository,
    private readonly relationshipRepo: typeof pharmacySupplierRelationshipRepository =
      pharmacySupplierRelationshipRepository,
  ) {}

  async assertActiveSupplierWorkspace(actor: SupplierActor): Promise<void> {
    requireSupplierCapability(actor, "supplier.orders.read");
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
        `Supplier workspace is "${profile.status}" and cannot access orders.`,
        { status: profile.status },
      );
    }
  }

  private async buyerAccountCode(
    pharmacyTenantId: string,
    supplierTenantId: string,
  ): Promise<string | null> {
    const rel = await this.relationshipRepo.findByPair(
      pharmacyTenantId,
      supplierTenantId,
    );
    if (!rel || rel.status !== "active") return null;
    return rel.buyerAccountCode;
  }

  async listOrders(
    actor: SupplierActor,
    query: ListSupplierOrdersQuery = {},
  ): Promise<{ items: SanitizedSupplierOrderListItem[] }> {
    await this.assertActiveSupplierWorkspace(actor);
    const rows = await this.orderReadRepo.listForSupplier(
      actor.supplierTenantId,
      {
        status: parseOrderStatus(query.status),
        limit: parseLimit(query.limit),
        offset: parseOffset(query.offset),
      },
    );

    const items: SanitizedSupplierOrderListItem[] = [];
    for (const row of rows) {
      const buyerAccountCode = await this.buyerAccountCode(
        row.pharmacyTenantId,
        actor.supplierTenantId,
      );
      items.push({
        supplierOrderId: row.id,
        status: row.status,
        pharmacyDisplayName: row.pharmacyDisplayName,
        buyerAccountCode,
        lineCount: row.lineCount,
        submittedAt: row.submittedAt,
        acknowledgedAt: row.acknowledgedAt,
        shippedAt: row.shippedAt,
        shipmentCarrier: row.shipmentCarrier,
        shipmentTrackingNumber: row.shipmentTrackingNumber,
        receivedAt: row.receivedAt,
        expectedDeliveryDate: row.expectedDeliveryDate,
        createdAt: row.createdAt,
        updatedAt: row.updatedAt,
      });
    }
    return { items };
  }

  async getOrder(
    actor: SupplierActor,
    orderId: string,
  ): Promise<SanitizedSupplierOrderDetail> {
    await this.assertActiveSupplierWorkspace(actor);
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
    const items = await this.orderReadRepo.listItemsForOrder(orderId);
    const buyerAccountCode = await this.buyerAccountCode(
      order.pharmacyTenantId,
      actor.supplierTenantId,
    );

    return {
      supplierOrderId: order.id,
      status: order.status,
      pharmacyDisplayName: order.pharmacyDisplayName,
      buyerAccountCode,
      submittedAt: order.submittedAt,
      acknowledgedAt: order.acknowledgedAt,
      shippedAt: order.shippedAt,
      shipmentCarrier: order.shipmentCarrier,
      shipmentTrackingNumber: order.shipmentTrackingNumber,
      receivedAt: order.receivedAt,
      expectedDeliveryDate: order.expectedDeliveryDate,
      createdAt: order.createdAt,
      updatedAt: order.updatedAt,
      lineItems: items.map(toLine),
    };
  }
}

export const supplierOrderViewService = new SupplierOrderViewService();
