/**
 * Stock / reorder notification handler.
 *
 * Subscribes to:
 *   - stock.low_stock_detected  → pharmacy_owner + pharmacist (awareness)
 *   - stock.reorder_proposed     → pharmacy_owner only (actionable)
 *
 * No medication names or prescription details in title/body/data.
 */

import { sendNotification } from "../../notifications/services/notificationService.ts";
import {
  PharmacyStaffRepository,
  pharmacyStaffRepository,
} from "../repositories/pharmacyStaffRepository.ts";
import type {
  OutboxEventHandler,
  OutboxRecord,
} from "../../shared/events/outbox.types.ts";

const RELEVANT_EVENT_TYPES: ReadonlySet<string> = new Set([
  "stock.low_stock_detected",
  "stock.reorder_proposed",
]);

export interface StockNotificationHandlerOptions {
  send?: typeof sendNotification;
  staffRepo?: PharmacyStaffRepository;
}

interface StockPayload {
  stockItemId: string;
  reorderProposalId: string;
  pharmacyTenantId: string;
}

function parsePayload(record: OutboxRecord): StockPayload {
  const p = record.payload ?? {};
  const stockItemId = stringField(p.stockItemId);
  const reorderProposalId = stringField(p.reorderProposalId);
  const pharmacyTenantId = stringField(p.pharmacyTenantId) ??
    (record.tenantId ? String(record.tenantId) : null);

  if (!stockItemId) {
    throw new Error(
      `[stockNotificationHandler] missing stockItemId on ${record.eventType} (record ${record.id})`,
    );
  }
  if (!reorderProposalId) {
    throw new Error(
      `[stockNotificationHandler] missing reorderProposalId on ${record.eventType} (record ${record.id})`,
    );
  }
  if (!pharmacyTenantId) {
    throw new Error(
      `[stockNotificationHandler] missing pharmacyTenantId on ${record.eventType} (record ${record.id})`,
    );
  }

  return { stockItemId, reorderProposalId, pharmacyTenantId };
}

interface NotificationData {
  kind: string;
  eventType: string;
  recipientRole: "pharmacy_owner" | "pharmacist";
  stockItemId: string;
  reorderProposalId: string;
  pharmacyTenantId: string;
  outboxEventId: string;
  correlationId: string | null;
}

function baseData(
  record: OutboxRecord,
  parsed: StockPayload,
  recipientRole: NotificationData["recipientRole"],
  kind: string,
): NotificationData {
  return {
    kind,
    eventType: record.eventType,
    recipientRole,
    stockItemId: parsed.stockItemId,
    reorderProposalId: parsed.reorderProposalId,
    pharmacyTenantId: parsed.pharmacyTenantId,
    outboxEventId: record.id,
    correlationId: record.correlationId,
  };
}

export function createStockNotificationHandler(
  options: StockNotificationHandlerOptions = {},
): OutboxEventHandler {
  const send = options.send ?? sendNotification;
  const staffRepo = options.staffRepo ?? pharmacyStaffRepository;

  return {
    name: "stock-notification",
    supports(record: OutboxRecord): boolean {
      return RELEVANT_EVENT_TYPES.has(record.eventType);
    },
    async handle(record: OutboxRecord): Promise<void> {
      const parsed = parsePayload(record);
      const staff = await staffRepo.listActiveStaffForTenant(
        parsed.pharmacyTenantId,
      );

      if (record.eventType === "stock.low_stock_detected") {
        await notifyLowStockDetected(record, parsed, staff, send);
        return;
      }

      if (record.eventType === "stock.reorder_proposed") {
        await notifyReorderProposed(record, parsed, staff, send);
      }
    },
  };
}

async function notifyLowStockDetected(
  record: OutboxRecord,
  parsed: StockPayload,
  staff: Array<{ userId: string; role: string }>,
  send: typeof sendNotification,
): Promise<void> {
  const owners = staff.filter((m) => m.role === "pharmacy_owner");
  const pharmacists = staff.filter((m) => m.role === "pharmacist");

  const ownerCopy = {
    title: "Low stock alert",
    body:
      "A stock item is at or below its reorder threshold. Review reorder proposals when ready.",
    priority: "high" as const,
  };
  const pharmacistCopy = {
    title: "Low stock alert",
    body:
      "A stock item is at or below its reorder threshold. Your pharmacy owner can review reorder proposals.",
    priority: "default" as const,
  };

  for (const member of owners) {
    await send(member.userId, {
      category: "pharmacy_stock",
      ...ownerCopy,
      data: baseData(
        record,
        parsed,
        "pharmacy_owner",
        "stock.low_stock_detected",
      ),
    });
  }

  for (const member of pharmacists) {
    await send(member.userId, {
      category: "pharmacy_stock",
      ...pharmacistCopy,
      data: baseData(
        record,
        parsed,
        "pharmacist",
        "stock.low_stock_detected",
      ),
    });
  }
}

async function notifyReorderProposed(
  record: OutboxRecord,
  parsed: StockPayload,
  staff: Array<{ userId: string; role: string }>,
  send: typeof sendNotification,
): Promise<void> {
  const owners = staff.filter((m) => m.role === "pharmacy_owner");
  if (owners.length === 0) {
    console.warn(
      `[stockNotificationHandler] no pharmacy_owner for tenant=${parsed.pharmacyTenantId} on ${record.eventType}`,
    );
    return;
  }

  const copy = {
    title: "Reorder proposal ready",
    body:
      "A reorder proposal is waiting for your review. Open reorder proposals to approve or reject.",
    priority: "high" as const,
  };

  for (const member of owners) {
    await send(member.userId, {
      category: "pharmacy_stock",
      ...copy,
      data: baseData(
        record,
        parsed,
        "pharmacy_owner",
        "stock.reorder_proposed",
      ),
    });
  }
}

function stringField(v: unknown): string | null {
  if (v == null) return null;
  const s = String(v).trim();
  return s.length > 0 ? s : null;
}
