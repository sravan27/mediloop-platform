/**
 * Phase 2 PR 5 — pharmacy basket / order assembly.
 *
 *   POST /api/pharmacy/prescriptions/:inboxId/assemble-order
 *   GET  /api/pharmacy/prescriptions/:inboxId/order
 *
 * Responsibilities
 * ----------------
 *   - Take the pharmacist's full basket snapshot (one line per
 *     prescription_item, with kind / quantity / stockItemId / patient
 *     choice) and persist it atomically against:
 *       * pharmacy_orders                       (find-or-create open draft)
 *       * pharmacy_order_items                  (UPSERT per line)
 *       * prescription_item_fulfilment_status   (selected / unavailable
 *                                                + last_order_id)
 *       * domain_event_outbox                   (pharmacy.order_assembled)
 *       * clinical_audit_logs                   (mirror of the basket)
 *   - Idempotent: re-assembling for the same (prescription, pharmacy)
 *     UPDATEs the existing draft order in place; we never duplicate
 *     orders for the same pair.
 *
 * Out of scope (deferred to later PRs)
 * ------------------------------------
 *   - Stock reservation / deduction. The service only READS from
 *     `pharmacy_stock_items` (via the validator's strict
 *     generic-group check). No mutation.
 *   - Payment / order.paid lifecycle.
 *   - Prescription status changes. The prescription stays at
 *     `sent_to_pharmacy` regardless of basket outcome — partial
 *     fulfilment + transfer-remaining are recorded on the basket
 *     line; the actual transfer uses the existing routing endpoint
 *     from PR #30.
 *   - Packaging / delivery / dispense.
 *
 * Concurrency
 * -----------
 *   - The partial unique index on `pharmacy_orders` ensures one
 *     OPEN order per (prescription, pharmacy). A race between two
 *     pharmacists trying to create the first draft simultaneously
 *     surfaces as `unique_violation` (SQLSTATE 23505) inside the
 *     transaction; we re-throw as 409 `concurrent_assembly`.
 *   - The `stampAssembled` UPDATE is guarded by `WHERE status='draft'`,
 *     so an assemble landing after the next PR flips the order to
 *     `awaiting_payment` produces 409 `order_locked_for_assembly`.
 *
 * Status guard
 * ------------
 *   Inbox row MUST be in status `preparing`. We deliberately reject
 *   assembly attempts on `accepted` (pharmacist hasn't formally
 *   started preparation) and `ready` / `dispensed` (already past
 *   assembly).
 */

import { logFhirAuditEvent } from "../../fhir/fhir.audit.ts";
import { OutboxRepository } from "../../shared/events/outboxRepository.ts";
import { PharmacyInboxRepository } from "../repositories/pharmacyInboxRepository.ts";
import { PharmacyOrderRepository } from "../repositories/pharmacyOrderRepository.ts";
import { PharmacyStockRepository } from "../repositories/pharmacyStockRepository.ts";
import { PrescriptionItemFulfilmentRepository } from "../repositories/prescriptionItemFulfilmentRepository.ts";
import { PrescriptionRepository } from "../repositories/prescriptionRepository.ts";
import {
  type QueryRunner,
  withTransaction,
} from "../../../shared/services/transaction.ts";
import type {
  AssembledOrderSummary,
  AssembleOrderInput,
  FulfilmentKind,
  NormalisedOrderLine,
  PatientChoice,
  PharmacyOrder,
  PharmacyOrderItem,
  PharmacyStockItem,
  PrescriptionItemFulfilmentStatus,
} from "../types/index.ts";
import { validateAssembleInput } from "./orderAssemblyValidator.ts";
import { PrescriptionServiceError } from "./errors.ts";
import type {
  PrescriptionActor,
  WithTransactionFn,
} from "./prescriptionService.ts";

const UUID_RE =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

const PHARMACY_ROLES: ReadonlySet<string> = new Set([
  "pharmacist",
  "pharmacy_owner",
]);

function isUuid(v: unknown): v is string {
  return typeof v === "string" && UUID_RE.test(v.trim());
}

/**
 * PG SQLSTATE 23505 — unique_violation. Used to detect the rare
 * race where two pharmacists try to create the first draft order
 * for the same (prescription, pharmacy) pair simultaneously. The
 * partial unique index from migration_079 catches the second one.
 */
function isUniqueViolation(err: unknown): boolean {
  if (err == null || typeof err !== "object") return false;
  const code = (err as { code?: unknown }).code;
  return typeof code === "string" && code === "23505";
}

export class PharmacyOrderAssemblyService {
  constructor(
    private readonly inboxRepo: PharmacyInboxRepository =
      new PharmacyInboxRepository(),
    private readonly prescriptionRepo: PrescriptionRepository =
      new PrescriptionRepository(),
    private readonly orderRepo: PharmacyOrderRepository =
      new PharmacyOrderRepository(),
    private readonly fulfilmentRepo: PrescriptionItemFulfilmentRepository =
      new PrescriptionItemFulfilmentRepository(),
    private readonly stockRepo: PharmacyStockRepository =
      new PharmacyStockRepository(),
    private readonly outbox: OutboxRepository = new OutboxRepository(),
    private readonly auditFn: typeof logFhirAuditEvent = logFhirAuditEvent,
    private readonly txRunner: WithTransactionFn = withTransaction,
  ) {}

  // ---------------------------------------------------------------------------
  // POST .../assemble-order
  // ---------------------------------------------------------------------------

  /**
   * Idempotent basket assemble. Body MUST cover every prescription
   * line (validator enforces 400 `missing_prescription_items`
   * otherwise). Returns the resulting order + items + roll-up
   * counts.
   *
   * Error map:
   *   - 400 invalid_inbox_id                non-UUID :inboxId
   *   - 400 (validator errors)              see validateAssembleInput
   *   - 401 missing_actor                   no authenticated user
   *   - 403 missing_active_context          actor without tenantId
   *   - 403 role_cannot_access_pharmacy_inbox  non-pharmacy role
   *   - 404 inbox_not_found                 missing OR cross-pharmacy
   *   - 404 prescription_not_found          (defensive)
   *   - 409 invalid_inbox_status            current status != preparing
   *   - 409 order_locked_for_assembly       existing order is not draft
   *   - 409 concurrent_assembly             unique-violation race
   */
  async assembleOrder(
    actor: PrescriptionActor,
    inboxId: string,
    body: AssembleOrderInput,
  ): Promise<AssembledOrderSummary> {
    this.requirePharmacyActor(actor);

    if (!isUuid(inboxId)) {
      throw PrescriptionServiceError.badRequest(
        "invalid_inbox_id",
        "Inbox id must be a UUID.",
      );
    }

    const inbox = await this.inboxRepo.findById(inboxId);
    if (!inbox || inbox.pharmacyTenantId !== actor.tenantId) {
      throw PrescriptionServiceError.notFound(
        "inbox_not_found",
        "Pharmacy inbox row does not exist.",
      );
    }
    if (inbox.status !== "preparing") {
      throw PrescriptionServiceError.conflict(
        "invalid_inbox_status",
        `Inbox row is in status "${inbox.status}"; assembly is only allowed while preparing.`,
        { currentStatus: inbox.status, expectedStatus: "preparing" },
      );
    }

    const prescription = await this.prescriptionRepo.findById(
      inbox.prescriptionId,
    );
    if (!prescription) {
      throw PrescriptionServiceError.notFound(
        "prescription_not_found",
        "Underlying prescription no longer exists.",
      );
    }

    const prescriptionItems = await this.prescriptionRepo.listItems(
      prescription.id,
    );

    // Pre-fetch every stock item referenced by a generic line, scoped
    // to the actor's pharmacy. The validator uses this map to enforce
    // ownership + generic-group invariants. We do this *before* the
    // tx so a bad input fails fast without opening a connection.
    const stockItemIds = uniqueStockItemIds(body);
    const resolvedStockItemsById = stockItemIds.length === 0
      ? new Map<string, PharmacyStockItem>()
      : await this.stockRepo.findByIds(actor.tenantId, stockItemIds);

    // Validation throws PrescriptionServiceError(400, …) on any issue.
    const normalisedLines = validateAssembleInput({
      input: body,
      prescriptionItems,
      resolvedStockItemsById,
    });

    const result = await this.txRunner(async (runner: QueryRunner) => {
      // 1. Find-or-create the open draft order for (prescription, pharmacy).
      let order = await this.orderRepo.findOpenByPrescriptionAndPharmacy(
        prescription.id,
        actor.tenantId,
        runner,
      );

      if (order && order.status !== "draft") {
        throw PrescriptionServiceError.conflict(
          "order_locked_for_assembly",
          `Existing order is in status "${order.status}" and can no longer be assembled.`,
          { currentStatus: order.status, expectedStatus: "draft" },
        );
      }

      if (!order) {
        try {
          order = await this.orderRepo.createDraft(
            {
              prescriptionId: prescription.id,
              pharmacyTenantId: actor.tenantId,
              patientId: prescription.patientId,
              createdByMembershipId: actor.membershipId ?? null,
            },
            runner,
          );
        } catch (err) {
          if (isUniqueViolation(err)) {
            throw PrescriptionServiceError.conflict(
              "concurrent_assembly",
              "Another assembly created a draft for this prescription and pharmacy; please reload.",
            );
          }
          throw err;
        }
      }

      // 2. UPSERT each basket line.
      const orderItems: PharmacyOrderItem[] = [];
      for (const line of normalisedLines) {
        const item = await this.orderRepo.upsertItem(order.id, line, runner);
        orderItems.push(item);
      }

      // 3. UPSERT fulfilment status per line. We map kind ->
      //    fulfilment status: exact/generic -> 'selected',
      //    unavailable/deferred -> 'unavailable'. (The fulfilment
      //    enum has no `deferred` value; `unavailable` is the
      //    closest "not picked for this order" status that exists
      //    today. The basket line itself carries the precise kind.)
      const prescItemsById = new Map(
        prescriptionItems.map((p) => [p.id, p] as const),
      );
      for (const line of normalisedLines) {
        const presItem = prescItemsById.get(line.prescriptionItemId);
        await this.fulfilmentRepo.upsertForAssembly(
          {
            prescriptionItemId: line.prescriptionItemId,
            remainingQuantityOnInsert: presItem?.prescribedQuantity ?? 0,
            status: kindToFulfilmentStatus(line.fulfilmentKind),
            lastOrderId: order.id,
          },
          runner,
        );
      }

      // 4. Stamp assembled_at. Returns null if status drifted out of
      //    'draft' between findOpen and this UPDATE (extremely
      //    unlikely inside the same tx; defensive).
      const stamped = await this.orderRepo.stampAssembled(
        order.id,
        actor.membershipId ?? null,
        runner,
      );
      if (!stamped) {
        throw PrescriptionServiceError.conflict(
          "order_locked_for_assembly",
          "Order status changed during assembly; please reload.",
        );
      }

      const kindCounts = countKinds(normalisedLines);
      const choiceCounts = countChoices(normalisedLines);

      // 5. Outbox event — atomic with the writes above. Downstream
      //    consumers (notifications, FHIR mirror later) react to
      //    this; PR 5 doesn't subscribe anything yet.
      await this.outbox.appendEvent(
        {
          eventType: "pharmacy.order_assembled",
          aggregateType: "prescription",
          aggregateId: prescription.id,
          tenantId: prescription.professionalTenantId,
          payload: {
            prescriptionId: prescription.id,
            orderId: stamped.id,
            pharmacyTenantId: stamped.pharmacyTenantId,
            patientId: stamped.patientId,
            inboxId: inbox.id,
            assembledAt: stamped.assembledAt,
            itemCount: orderItems.length,
            kindCounts,
            patientChoiceCounts: choiceCounts,
          },
          metadata: {
            assembledByUserId: actor.userId,
            assembledByMembershipId: actor.membershipId ?? null,
            requestId: actor.requestId ?? null,
          },
          correlationId: actor.requestId ?? null,
        },
        runner,
      );

      // 6. Audit log — immutable record of the pharmacist's
      //    decisions. Carries the full per-line snapshot in metadata
      //    so substitution disputes can be reconstructed.
      await this.auditFn(
        {
          actorUserId: actor.userId,
          tenantId: actor.tenantId,
          patientId: prescription.patientId,
          action: "update",
          resourceType: "Prescription",
          resourceId: prescription.id,
          purpose: "pharmacy.order_assembled",
          outcome: "success",
          ipAddress: actor.ipAddress,
          userAgent: actor.userAgent,
          prescriptionId: prescription.id,
          actorTenantId: actor.tenantId,
          actorRole: actor.role,
          metadata: {
            membershipId: actor.membershipId ?? null,
            inboxId: inbox.id,
            orderId: stamped.id,
            assembledAt: stamped.assembledAt,
            kindCounts,
            patientChoiceCounts: choiceCounts,
            lineSnapshot: normalisedLines,
          },
        },
        { runner, propagateErrors: true },
      );

      return { order: stamped, items: orderItems, kindCounts, choiceCounts };
    });

    return {
      order: result.order,
      items: result.items,
      kindCounts: result.kindCounts,
      patientChoiceCounts: result.choiceCounts,
    };
  }

  // ---------------------------------------------------------------------------
  // GET .../order
  // ---------------------------------------------------------------------------

  /**
   * Returns the current open draft order for the (prescription,
   * pharmacy) pair driven by `inboxId`. 404 when no draft has been
   * assembled yet — the pharmacist UI uses this to decide whether
   * to render an empty basket form or the prior submission.
   *
   * Error map:
   *   - 400 invalid_inbox_id
   *   - 404 inbox_not_found              missing OR cross-pharmacy
   *   - 404 order_not_found              inbox exists but no draft order
   *   - 409 invalid_inbox_status         not in `preparing`
   */
  async getOrder(
    actor: PrescriptionActor,
    inboxId: string,
  ): Promise<AssembledOrderSummary> {
    this.requirePharmacyActor(actor);

    if (!isUuid(inboxId)) {
      throw PrescriptionServiceError.badRequest(
        "invalid_inbox_id",
        "Inbox id must be a UUID.",
      );
    }

    const inbox = await this.inboxRepo.findById(inboxId);
    if (!inbox || inbox.pharmacyTenantId !== actor.tenantId) {
      throw PrescriptionServiceError.notFound(
        "inbox_not_found",
        "Pharmacy inbox row does not exist.",
      );
    }
    if (inbox.status !== "preparing") {
      throw PrescriptionServiceError.conflict(
        "invalid_inbox_status",
        `Inbox row is in status "${inbox.status}"; order view is only available while preparing.`,
        { currentStatus: inbox.status, expectedStatus: "preparing" },
      );
    }

    const order = await this.orderRepo.findOpenByPrescriptionAndPharmacy(
      inbox.prescriptionId,
      actor.tenantId,
    );
    if (!order) {
      throw PrescriptionServiceError.notFound(
        "order_not_found",
        "No assembled order exists for this prescription yet.",
      );
    }

    const items = await this.orderRepo.listItems(order.id);
    const kindCounts = countKindsFromItems(items);
    const choiceCounts = countChoicesFromItems(items);
    return { order, items, kindCounts, patientChoiceCounts: choiceCounts };
  }

  // ---------------------------------------------------------------------------
  // Guards
  // ---------------------------------------------------------------------------

  private requirePharmacyActor(actor: PrescriptionActor): void {
    if (!actor || !actor.userId || !actor.role) {
      throw PrescriptionServiceError.unauthorized(
        "missing_actor",
        "Authenticated user is required.",
      );
    }
    if (!actor.tenantId) {
      throw PrescriptionServiceError.forbidden(
        "missing_active_context",
        "Active pharmacy tenant context is required.",
      );
    }
    if (!PHARMACY_ROLES.has(actor.role.toLowerCase())) {
      throw PrescriptionServiceError.forbidden(
        "role_cannot_access_pharmacy_inbox",
        "Only pharmacy roles may access pharmacy inboxes.",
        { role: actor.role },
      );
    }
  }
}

// ---------------------------------------------------------------------------
// helpers
// ---------------------------------------------------------------------------

function uniqueStockItemIds(body: AssembleOrderInput): string[] {
  if (!body || !Array.isArray(body.items)) return [];
  const seen = new Set<string>();
  for (const it of body.items) {
    if (
      it &&
      typeof it.stockItemId === "string" &&
      it.stockItemId.length > 0
    ) {
      seen.add(it.stockItemId);
    }
  }
  return [...seen];
}

function kindToFulfilmentStatus(
  kind: FulfilmentKind,
): PrescriptionItemFulfilmentStatus {
  switch (kind) {
    case "exact":
    case "generic":
      return "selected";
    case "unavailable":
    case "deferred":
      return "unavailable";
  }
}

function countKinds(
  lines: ReadonlyArray<NormalisedOrderLine>,
): Record<FulfilmentKind, number> {
  const counts: Record<FulfilmentKind, number> = {
    exact: 0,
    generic: 0,
    unavailable: 0,
    deferred: 0,
  };
  for (const l of lines) counts[l.fulfilmentKind]++;
  return counts;
}

function countKindsFromItems(
  items: ReadonlyArray<PharmacyOrderItem>,
): Record<FulfilmentKind, number> {
  // Reverse-map the persisted status back to FulfilmentKind so the
  // GET endpoint surfaces the same roll-up shape as the POST.
  const counts: Record<FulfilmentKind, number> = {
    exact: 0,
    generic: 0,
    unavailable: 0,
    deferred: 0,
  };
  for (const it of items) {
    switch (it.status) {
      case "selected":
        counts.exact++;
        break;
      case "substituted":
        counts.generic++;
        break;
      case "unavailable":
        counts.unavailable++;
        break;
      case "deferred":
        counts.deferred++;
        break;
      // ordered_from_supplier / cancelled / dispensed are not
      // produced by PR 5; they're handled in later PRs.
    }
  }
  return counts;
}

function countChoices(
  lines: ReadonlyArray<NormalisedOrderLine>,
): Record<PatientChoice, number> {
  const counts: Record<PatientChoice, number> = {
    accepted_generic: 0,
    refused_generic: 0,
    wants_later_delivery: 0,
    transfer_remaining_to_other_pharmacy: 0,
  };
  for (const l of lines) {
    if (l.patientChoice != null) counts[l.patientChoice]++;
  }
  return counts;
}

function countChoicesFromItems(
  items: ReadonlyArray<PharmacyOrderItem>,
): Record<PatientChoice, number> {
  const counts: Record<PatientChoice, number> = {
    accepted_generic: 0,
    refused_generic: 0,
    wants_later_delivery: 0,
    transfer_remaining_to_other_pharmacy: 0,
  };
  for (const it of items) {
    if (it.patientChoice != null) counts[it.patientChoice]++;
  }
  return counts;
}

export const pharmacyOrderAssemblyService = new PharmacyOrderAssemblyService();
