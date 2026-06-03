/**
 * PR1 — pharmacy shortage communication to patients.
 *
 * Pharmacists notify patients about fulfilment gaps (OOS, under order, etc.).
 * Patients respond with a preference — no prescription modification, no
 * cross-pharmacy routing in this PR.
 */

import { logFhirAuditEvent } from "../../fhir/fhir.audit.ts";
import { OutboxRepository } from "../../shared/events/outboxRepository.ts";
import { PharmacyInboxRepository } from "../repositories/pharmacyInboxRepository.ts";
import { PharmacyOrderRepository } from "../repositories/pharmacyOrderRepository.ts";
import {
  PharmacyShortageNotificationRepository,
  pharmacyShortageNotificationRepository,
} from "../repositories/pharmacyShortageNotificationRepository.ts";
import { PrescriptionRepository } from "../repositories/prescriptionRepository.ts";
import {
  type QueryRunner,
  withTransaction,
} from "../../../shared/services/transaction.ts";
import type {
  CreateShortageNotificationInput,
  PatientShortageChoice,
  PatientShortageNotificationView,
  PharmacyShortageNotification,
  PharmacyShortageReason,
} from "../types/pharmacyShortageNotification.ts";
import { PrescriptionServiceError } from "./errors.ts";
import { postPharmacyShortageDirectMessage } from "./pharmacyShortageDirectMessage.ts";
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

const PATIENT_ROLES: ReadonlySet<string> = new Set(["patient"]);

const ALLOWED_INBOX_STATUSES = new Set(["accepted", "preparing"]);

const SHORTAGE_REASONS: ReadonlySet<PharmacyShortageReason> = new Set([
  "out_of_stock",
  "partial_stock",
  "under_order",
  "discontinued",
  "unavailable",
  "generic_available",
]);

const PATIENT_CHOICES: ReadonlySet<PatientShortageChoice> = new Set([
  "wait_for_restock",
  "accept_generic",
  "request_other_pharmacy",
  "cancel_item",
]);

function isUuid(v: unknown): v is string {
  return typeof v === "string" && UUID_RE.test(v.trim());
}

export class PharmacyShortageNotificationService {
  constructor(
    private readonly inboxRepo: PharmacyInboxRepository =
      new PharmacyInboxRepository(),
    private readonly prescriptionRepo: PrescriptionRepository =
      new PrescriptionRepository(),
    private readonly orderRepo: PharmacyOrderRepository =
      new PharmacyOrderRepository(),
    private readonly shortageRepo: PharmacyShortageNotificationRepository =
      pharmacyShortageNotificationRepository,
    private readonly outbox: OutboxRepository = new OutboxRepository(),
    private readonly auditFn: typeof logFhirAuditEvent = logFhirAuditEvent,
    private readonly txRunner: WithTransactionFn = withTransaction,
  ) {}

  async createAndSend(
    actor: PrescriptionActor,
    inboxId: string,
    body: CreateShortageNotificationInput,
  ): Promise<PharmacyShortageNotification> {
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
    if (!ALLOWED_INBOX_STATUSES.has(inbox.status)) {
      throw PrescriptionServiceError.conflict(
        "invalid_inbox_status",
        `Shortage notifications require inbox status accepted or preparing; got "${inbox.status}".`,
      );
    }

    const prescriptionItemId = body.prescriptionItemId?.trim() ?? "";
    if (!isUuid(prescriptionItemId)) {
      throw PrescriptionServiceError.badRequest(
        "invalid_prescription_item_id",
        "prescriptionItemId must be a UUID.",
      );
    }

    const reason = body.reason;
    if (!SHORTAGE_REASONS.has(reason)) {
      throw PrescriptionServiceError.badRequest(
        "invalid_shortage_reason",
        "Unknown shortage reason.",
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

    const items = await this.prescriptionRepo.listItems(inbox.prescriptionId);
    const item = items.find((i) => i.id === prescriptionItemId);
    if (!item) {
      throw PrescriptionServiceError.badRequest(
        "prescription_item_not_found",
        "Prescription item does not belong to this prescription.",
      );
    }

    const patientUserId = inbox.patientId ?? prescription.patientId;

    let pharmacyOrderId: string | null = body.pharmacyOrderId?.trim() ?? null;
    let pharmacyOrderItemId: string | null =
      body.pharmacyOrderItemId?.trim() ?? null;

    if (pharmacyOrderId && !isUuid(pharmacyOrderId)) {
      throw PrescriptionServiceError.badRequest(
        "invalid_pharmacy_order_id",
        "pharmacyOrderId must be a UUID.",
      );
    }

    if (pharmacyOrderId) {
      const order = await this.orderRepo.findById(pharmacyOrderId);
      if (
        !order ||
        order.pharmacyTenantId !== actor.tenantId ||
        order.prescriptionId !== inbox.prescriptionId
      ) {
        throw PrescriptionServiceError.badRequest(
          "invalid_pharmacy_order_id",
          "pharmacyOrderId does not match this prescription and pharmacy.",
        );
      }
    } else {
      const openOrder = await this.orderRepo.findOpenByPrescriptionAndPharmacy(
        inbox.prescriptionId,
        actor.tenantId,
      );
      pharmacyOrderId = openOrder?.id ?? null;
    }

    const pharmacistMessage = trimOptional(body.pharmacistMessage, 2000);
    const expectedRestockDate = parseOptionalDate(body.expectedRestockDate);
    const patientChoiceRequested = body.patientChoiceRequested !== false;

    const notification = await this.txRunner(async (runner: QueryRunner) => {
      const notification = await this.shortageRepo.insertSent(
        {
          pharmacyTenantId: actor.tenantId,
          prescriptionId: inbox.prescriptionId,
          pharmacyOrderId,
          pharmacyOrderItemId,
          prescriptionItemId,
          patientUserId,
          reason,
          pharmacistMessage,
          expectedRestockDate,
          patientChoiceRequested,
          createdByUserId: actor.userId,
        },
        runner,
      );

      await this.outbox.appendEvent(
        {
          eventType: "pharmacy.shortage_notification.sent",
          aggregateType: "pharmacy_shortage_notification",
          aggregateId: notification.id,
          tenantId: actor.tenantId,
          payload: {
            notificationId: notification.id,
            prescriptionId: inbox.prescriptionId,
            prescriptionItemId,
            pharmacyTenantId: actor.tenantId,
            patientId: patientUserId,
            pharmacyOrderId,
            reason,
            patientChoiceRequested,
          },
          metadata: {
            sentByUserId: actor.userId,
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
          patientId: patientUserId,
          action: "create",
          resourceType: "PharmacyShortageNotification",
          resourceId: notification.id,
          purpose: "pharmacy.shortage_notification.sent",
          outcome: "success",
          ipAddress: actor.ipAddress,
          userAgent: actor.userAgent,
          prescriptionId: inbox.prescriptionId,
          actorTenantId: actor.tenantId,
          actorRole: actor.role,
          metadata: {
            inboxId,
            reason,
            prescriptionItemId,
            pharmacyOrderId,
          },
        },
        { runner },
      );

      return notification;
    });

    await postPharmacyShortageDirectMessage({
      pharmacyTenantId: actor.tenantId,
      pharmacistUserId: actor.userId,
      patientUserId,
      reason,
      pharmacistMessage,
      notificationId: notification.id,
    });

    return notification;
  }

  async listForInbox(
    actor: PrescriptionActor,
    inboxId: string,
  ): Promise<{ items: PharmacyShortageNotification[] }> {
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

    const items = await this.shortageRepo.listByPharmacyPrescription(
      actor.tenantId,
      inbox.prescriptionId,
    );
    return { items };
  }

  async listForPatientOrder(
    actor: PrescriptionActor,
    orderId: string,
  ): Promise<{ items: PatientShortageNotificationView[] }> {
    this.requirePatientActor(actor);
    if (!isUuid(orderId)) {
      throw PrescriptionServiceError.badRequest(
        "invalid_order_id",
        "Order id must be a UUID.",
      );
    }

    const order = await this.orderRepo.findById(orderId);
    if (!order || order.patientId !== actor.userId) {
      throw PrescriptionServiceError.notFound(
        "order_not_found",
        "Prescription order does not exist.",
      );
    }

    const items = await this.shortageRepo.listPatientViewsByOrderId(
      actor.userId,
      orderId,
    );

    if (items.length === 0) {
      const fallback = await this.shortageRepo
        .listPatientViewsByPrescriptionForOpenOrder(
          actor.userId,
          order.prescriptionId,
        );
      return { items: fallback.filter((n) =>
        n.pharmacyOrderId == null || n.pharmacyOrderId === orderId
      ) };
    }

    return { items };
  }

  async respond(
    actor: PrescriptionActor,
    notificationId: string,
    patientChoice: PatientShortageChoice,
  ): Promise<PharmacyShortageNotification> {
    this.requirePatientActor(actor);
    if (!isUuid(notificationId)) {
      throw PrescriptionServiceError.badRequest(
        "invalid_notification_id",
        "Notification id must be a UUID.",
      );
    }
    if (!PATIENT_CHOICES.has(patientChoice)) {
      throw PrescriptionServiceError.badRequest(
        "invalid_patient_choice",
        "Unknown patient choice.",
      );
    }

    const existing = await this.shortageRepo.findById(notificationId);
    if (!existing || existing.patientUserId !== actor.userId) {
      throw PrescriptionServiceError.notFound(
        "shortage_notification_not_found",
        "Shortage notification does not exist.",
      );
    }
    if (existing.status !== "sent") {
      throw PrescriptionServiceError.conflict(
        "shortage_notification_not_pending",
        "This notification has already been answered or cancelled.",
      );
    }
    if (!existing.patientChoiceRequested) {
      throw PrescriptionServiceError.conflict(
        "patient_choice_not_requested",
        "This notification does not accept a patient response.",
      );
    }

    const updated = await this.txRunner(async (runner: QueryRunner) => {
      const row = await this.shortageRepo.acknowledgePatientChoice(
        notificationId,
        actor.userId,
        patientChoice,
        runner,
      );
      if (!row) {
        throw PrescriptionServiceError.conflict(
          "shortage_notification_not_pending",
          "Could not record patient response; please reload.",
        );
      }

      await this.outbox.appendEvent(
        {
          eventType: "pharmacy.shortage_notification.acknowledged",
          aggregateType: "pharmacy_shortage_notification",
          aggregateId: row.id,
          tenantId: row.pharmacyTenantId,
          payload: {
            notificationId: row.id,
            prescriptionId: row.prescriptionId,
            prescriptionItemId: row.prescriptionItemId,
            pharmacyTenantId: row.pharmacyTenantId,
            patientId: row.patientUserId,
            pharmacyOrderId: row.pharmacyOrderId,
            patientChoice,
          },
          metadata: {
            respondedByUserId: actor.userId,
            requestId: actor.requestId ?? null,
          },
          correlationId: actor.requestId ?? null,
        },
        runner,
      );

      await this.auditFn(
        {
          actorUserId: actor.userId,
          tenantId: row.pharmacyTenantId,
          patientId: actor.userId,
          action: "update",
          resourceType: "PharmacyShortageNotification",
          resourceId: row.id,
          purpose: "pharmacy.shortage_notification.acknowledged",
          outcome: "success",
          ipAddress: actor.ipAddress,
          userAgent: actor.userAgent,
          prescriptionId: row.prescriptionId,
          actorRole: actor.role,
          metadata: { patientChoice },
        },
        { runner },
      );

      return row;
    });

    return updated;
  }

  private requirePharmacyActor(actor: PrescriptionActor): void {
    if (!actor.userId) {
      throw PrescriptionServiceError.unauthorized(
        "missing_actor",
        "Authentication required.",
      );
    }
    if (!actor.tenantId) {
      throw PrescriptionServiceError.forbidden(
        "missing_active_context",
        "Active pharmacy workspace required.",
      );
    }
    if (!PHARMACY_ROLES.has(actor.role)) {
      throw PrescriptionServiceError.forbidden(
        "role_cannot_access_pharmacy_inbox",
        "Pharmacy role required.",
      );
    }
  }

  private requirePatientActor(actor: PrescriptionActor): void {
    if (!actor.userId) {
      throw PrescriptionServiceError.unauthorized(
        "missing_actor",
        "Authentication required.",
      );
    }
    if (!PATIENT_ROLES.has(actor.role)) {
      throw PrescriptionServiceError.forbidden(
        "role_cannot_respond_shortage",
        "Patient role required.",
      );
    }
  }
}

function trimOptional(value: unknown, maxLen: number): string | null {
  if (value == null) return null;
  const s = String(value).trim();
  if (!s) return null;
  return s.length > maxLen ? s.slice(0, maxLen) : s;
}

function parseOptionalDate(value: unknown): string | null {
  if (value == null || value === "") return null;
  const s = String(value).trim();
  if (!/^\d{4}-\d{2}-\d{2}$/.test(s)) {
    throw PrescriptionServiceError.badRequest(
      "invalid_expected_restock_date",
      "expectedRestockDate must be YYYY-MM-DD.",
    );
  }
  return s;
}

export const pharmacyShortageNotificationService =
  new PharmacyShortageNotificationService();
