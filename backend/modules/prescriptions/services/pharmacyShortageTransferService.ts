/**
 * PR3 — patient-confirmed transfer of remaining prescription items to a
 * selected Mediloop pharmacy. Minimum necessary data shared only after
 * explicit patient confirmation.
 */

import { logFhirAuditEvent } from "../../fhir/fhir.audit.ts";
import { OutboxRepository } from "../../shared/events/outboxRepository.ts";
import {
  type QueryRunner,
  withTransaction,
} from "../../../shared/services/transaction.ts";
import { PharmacyInboxRepository } from "../repositories/pharmacyInboxRepository.ts";
import {
  NearbyPharmacyStockRepository,
  nearbyPharmacyStockRepository,
} from "../repositories/nearbyPharmacyStockRepository.ts";
import { PharmacyOrderRepository } from "../repositories/pharmacyOrderRepository.ts";
import {
  PharmacyShortageNotificationRepository,
  pharmacyShortageNotificationRepository,
} from "../repositories/pharmacyShortageNotificationRepository.ts";
import {
  PharmacyShortageTransferCandidateRepository,
  pharmacyShortageTransferCandidateRepository,
} from "../repositories/pharmacyShortageTransferCandidateRepository.ts";
import {
  PharmacyShortageTransferRequestRepository,
  pharmacyShortageTransferRequestRepository,
} from "../repositories/pharmacyShortageTransferRequestRepository.ts";
import { PrescriptionRepository } from "../repositories/prescriptionRepository.ts";
import type {
  PatientTransferRequestView,
  PharmacyShortageTransferRequest,
  SourcePharmacyTransferRequestView,
  TargetPharmacyTransferRequestView,
} from "../types/pharmacyShortageTransferRequest.ts";
import type {
  PharmacyShortageNotification,
  PharmacyShortageReason,
} from "../types/pharmacyShortageNotification.ts";
import { PrescriptionServiceError } from "./errors.ts";
import type {
  PrescriptionActor,
  WithTransactionFn,
} from "./prescriptionService.ts";

const UUID_RE =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

const PATIENT_ROLES: ReadonlySet<string> = new Set(["patient"]);
const PHARMACY_ROLES: ReadonlySet<string> = new Set([
  "pharmacist",
  "pharmacy_owner",
]);

const CONSENT_ALLOWED_REASONS: ReadonlySet<PharmacyShortageReason> = new Set([
  "out_of_stock",
  "partial_stock",
  "under_order",
  "discontinued",
  "unavailable",
]);

const ACTIVE_TRANSFER_STATUSES = new Set([
  "sent_to_target_pharmacy",
  "accepted_by_target_pharmacy",
]);

function isUuid(v: unknown): v is string {
  return typeof v === "string" && UUID_RE.test(v.trim());
}

export class PharmacyShortageTransferService {
  constructor(
    private readonly shortageRepo: PharmacyShortageNotificationRepository =
      pharmacyShortageNotificationRepository,
    private readonly candidateRepo: PharmacyShortageTransferCandidateRepository =
      pharmacyShortageTransferCandidateRepository,
    private readonly transferRepo: PharmacyShortageTransferRequestRepository =
      pharmacyShortageTransferRequestRepository,
    private readonly stockRepo: NearbyPharmacyStockRepository =
      nearbyPharmacyStockRepository,
    private readonly inboxRepo: PharmacyInboxRepository = new PharmacyInboxRepository(),
    private readonly prescriptionRepo: PrescriptionRepository =
      new PrescriptionRepository(),
    private readonly orderRepo: PharmacyOrderRepository =
      new PharmacyOrderRepository(),
    private readonly outbox: OutboxRepository = new OutboxRepository(),
    private readonly auditFn: typeof logFhirAuditEvent = logFhirAuditEvent,
    private readonly txRunner: WithTransactionFn = withTransaction,
  ) {}

  async createTransferRequest(
    actor: PrescriptionActor,
    notificationId: string,
  ): Promise<PatientTransferRequestView> {
    this.requirePatientActor(actor);
    if (!isUuid(notificationId)) {
      throw PrescriptionServiceError.badRequest(
        "invalid_notification_id",
        "Notification id must be a UUID.",
      );
    }

    const notification = await this.shortageRepo.findById(notificationId);
    await this.assertPatientConsent(actor, notification);

    const existing = await this.transferRepo.findByNotificationForPatient(
      notificationId,
      actor.userId,
    );
    if (existing && ACTIVE_TRANSFER_STATUSES.has(existing.status)) {
      throw PrescriptionServiceError.conflict(
        "transfer_request_already_active",
        "A transfer request is already in progress for this notification.",
      );
    }

    const candidate = await this.candidateRepo.findSelectedByNotification(
      notificationId,
      actor.userId,
    );
    if (!candidate) {
      throw PrescriptionServiceError.badRequest(
        "transfer_candidate_required",
        "Select a nearby pharmacy before confirming transfer.",
      );
    }

    if (candidate.candidatePharmacyTenantId === notification!.pharmacyTenantId) {
      throw PrescriptionServiceError.badRequest(
        "invalid_transfer_target",
        "Transfer target must be a different pharmacy.",
      );
    }

    const remainingItems = await this.stockRepo.listRemainingItemsForLookup(
      actor.userId,
      notificationId,
      notification!.pharmacyOrderId,
    );
    if (remainingItems.length === 0) {
      throw PrescriptionServiceError.conflict(
        "no_remaining_items",
        "No remaining items eligible for transfer.",
      );
    }

    const prescription = await this.prescriptionRepo.findById(
      notification!.prescriptionId,
    );
    if (!prescription || prescription.patientId !== actor.userId) {
      throw PrescriptionServiceError.notFound(
        "prescription_not_found",
        "Prescription does not exist.",
      );
    }

    const request = await this.txRunner(async (runner: QueryRunner) => {
      let transfer = await this.transferRepo.insertConfirmed(
        {
          shortageNotificationId: notificationId,
          prescriptionId: notification!.prescriptionId,
          sourcePharmacyTenantId: notification!.pharmacyTenantId,
          targetPharmacyTenantId: candidate.candidatePharmacyTenantId,
          patientUserId: actor.userId,
          matchType: candidate.matchType,
          distanceKm: candidate.distanceKm,
          createdByUserId: actor.userId,
          items: remainingItems.map((item) => ({
            prescriptionItemId: item.prescriptionItemId,
            requestedQuantity: null,
            reason: notification!.reason,
          })),
        },
        runner,
      );

      let inbox;
      try {
        inbox = await this.inboxRepo.createOrReactivateForShortageTransfer(
          {
            prescriptionId: notification!.prescriptionId,
            pharmacyTenantId: candidate.candidatePharmacyTenantId,
            patientId: actor.userId,
            routedByUserId: actor.userId,
            routedByMembershipId: null,
            shortageTransferRequestId: transfer.id,
          },
          runner,
        );
      } catch (err) {
        if (String(err).includes("inbox_conflict_for_transfer")) {
          throw PrescriptionServiceError.conflict(
            "target_inbox_conflict",
            "Target pharmacy already has an active inbox row for this prescription.",
          );
        }
        throw err;
      }

      const linked = await this.transferRepo.attachTargetInbox(
        transfer.id,
        inbox.id,
        runner,
      );
      transfer = linked ?? transfer;

      await this.outbox.appendEvent(
        {
          eventType: "pharmacy.transfer_request.confirmed_by_patient",
          aggregateType: "pharmacy_shortage_transfer_request",
          aggregateId: transfer.id,
          tenantId: notification!.pharmacyTenantId,
          payload: {
            transferRequestId: transfer.id,
            notificationId,
            prescriptionId: notification!.prescriptionId,
            patientId: actor.userId,
            sourcePharmacyTenantId: notification!.pharmacyTenantId,
            targetPharmacyTenantId: candidate.candidatePharmacyTenantId,
            targetInboxId: inbox.id,
            remainingItemCount: remainingItems.length,
          },
          metadata: {
            confirmedByUserId: actor.userId,
            requestId: actor.requestId ?? null,
          },
          correlationId: actor.requestId ?? null,
        },
        runner,
      );

      await this.outbox.appendEvent(
        {
          eventType: "pharmacy.transfer_request.sent_to_target_pharmacy",
          aggregateType: "pharmacy_shortage_transfer_request",
          aggregateId: transfer.id,
          tenantId: candidate.candidatePharmacyTenantId,
          payload: {
            transferRequestId: transfer.id,
            notificationId,
            prescriptionId: notification!.prescriptionId,
            patientId: actor.userId,
            sourcePharmacyTenantId: notification!.pharmacyTenantId,
            targetPharmacyTenantId: candidate.candidatePharmacyTenantId,
            targetInboxId: inbox.id,
            remainingItemCount: remainingItems.length,
          },
          metadata: {
            requestId: actor.requestId ?? null,
          },
          correlationId: actor.requestId ?? null,
        },
        runner,
      );

      await this.auditFn(
        {
          actorUserId: actor.userId,
          tenantId: notification!.pharmacyTenantId,
          patientId: actor.userId,
          action: "create",
          resourceType: "PharmacyShortageTransferRequest",
          resourceId: transfer.id,
          purpose: "pharmacy.transfer_request.confirmed_by_patient",
          outcome: "success",
          ipAddress: actor.ipAddress,
          userAgent: actor.userAgent,
          prescriptionId: notification!.prescriptionId,
          actorRole: actor.role,
          metadata: {
            targetPharmacyTenantId: candidate.candidatePharmacyTenantId,
            remainingItemCount: remainingItems.length,
          },
        },
        { runner },
      );

      return transfer;
    });

    return await this.toPatientView(request, remainingItems.length);
  }

  async getForPatient(
    actor: PrescriptionActor,
    notificationId: string,
  ): Promise<{ transferRequest: PatientTransferRequestView | null }> {
    this.requirePatientActor(actor);
    if (!isUuid(notificationId)) {
      throw PrescriptionServiceError.badRequest(
        "invalid_notification_id",
        "Notification id must be a UUID.",
      );
    }

    const notification = await this.shortageRepo.findById(notificationId);
    if (!notification || notification.patientUserId !== actor.userId) {
      throw PrescriptionServiceError.notFound(
        "shortage_notification_not_found",
        "Shortage notification does not exist.",
      );
    }

    const request = await this.transferRepo.findByNotificationForPatient(
      notificationId,
      actor.userId,
    );
    if (!request) return { transferRequest: null };

    const items = await this.transferRepo.listItems(request.id);
    return {
      transferRequest: await this.toPatientView(request, items.length),
    };
  }

  async listForTargetPharmacy(
    actor: PrescriptionActor,
  ): Promise<{ items: PharmacyShortageTransferRequest[] }> {
    this.requirePharmacyActor(actor);
    const items = await this.transferRepo.listForTargetPharmacy(actor.tenantId);
    return { items };
  }

  async getForTargetPharmacy(
    actor: PrescriptionActor,
    transferRequestId: string,
  ): Promise<TargetPharmacyTransferRequestView> {
    this.requirePharmacyActor(actor);
    if (!isUuid(transferRequestId)) {
      throw PrescriptionServiceError.badRequest(
        "invalid_transfer_request_id",
        "Transfer request id must be a UUID.",
      );
    }

    const request = await this.transferRepo.findById(transferRequestId);
    if (
      !request ||
      request.targetPharmacyTenantId !== actor.tenantId ||
      !this.targetCanView(request.status)
    ) {
      throw PrescriptionServiceError.notFound(
        "transfer_request_not_found",
        "Transfer request does not exist.",
      );
    }

    const transferredItems = await this.transferRepo.listTargetItemViews(
      request.id,
      actor.tenantId,
    );
    const patientDisplayName = await this.transferRepo.findPatientDisplayName(
      request.patientUserId,
    );

    return {
      transferRequest: request,
      patientDisplayName,
      transferredItems,
    };
  }

  async acceptTransfer(
    actor: PrescriptionActor,
    transferRequestId: string,
  ): Promise<PharmacyShortageTransferRequest> {
    this.requirePharmacyActor(actor);
    if (!isUuid(transferRequestId)) {
      throw PrescriptionServiceError.badRequest(
        "invalid_transfer_request_id",
        "Transfer request id must be a UUID.",
      );
    }

    const request = await this.transferRepo.findById(transferRequestId);
    if (
      !request ||
      request.targetPharmacyTenantId !== actor.tenantId
    ) {
      throw PrescriptionServiceError.notFound(
        "transfer_request_not_found",
        "Transfer request does not exist.",
      );
    }
    if (request.status !== "sent_to_target_pharmacy") {
      throw PrescriptionServiceError.conflict(
        "transfer_request_not_pending",
        "Transfer request is not awaiting a response.",
      );
    }

    const inboxId = request.targetInboxId;
    if (!inboxId) {
      throw PrescriptionServiceError.conflict(
        "transfer_inbox_missing",
        "Transfer inbox row is missing.",
      );
    }

    return await this.txRunner(async (runner: QueryRunner) => {
      const updatedInbox = await this.inboxRepo.markAccepted(
        inboxId,
        {
          acceptedAt: new Date().toISOString(),
          acceptedByMembershipId: actor.membershipId ?? null,
        },
        runner,
      );
      if (!updatedInbox) {
        throw PrescriptionServiceError.conflict(
          "concurrent_status_change",
          "Could not accept transfer inbox row; please reload.",
        );
      }

      const updated = await this.transferRepo.updateStatus(
        transferRequestId,
        "sent_to_target_pharmacy",
        "accepted_by_target_pharmacy",
        {},
        runner,
      );
      if (!updated) {
        throw PrescriptionServiceError.conflict(
          "concurrent_status_change",
          "Transfer request changed concurrently; please reload.",
        );
      }

      await this.outbox.appendEvent(
        {
          eventType: "pharmacy.transfer_request.accepted",
          aggregateType: "pharmacy_shortage_transfer_request",
          aggregateId: updated.id,
          tenantId: actor.tenantId,
          payload: {
            transferRequestId: updated.id,
            prescriptionId: updated.prescriptionId,
            patientId: updated.patientUserId,
            targetPharmacyTenantId: updated.targetPharmacyTenantId,
            sourcePharmacyTenantId: updated.sourcePharmacyTenantId,
            targetInboxId: inboxId,
          },
          metadata: {
            acceptedByUserId: actor.userId,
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
          patientId: updated.patientUserId,
          action: "update",
          resourceType: "PharmacyShortageTransferRequest",
          resourceId: updated.id,
          purpose: "pharmacy.transfer_request.accepted",
          outcome: "success",
          ipAddress: actor.ipAddress,
          userAgent: actor.userAgent,
          prescriptionId: updated.prescriptionId,
          actorRole: actor.role,
        },
        { runner },
      );

      return updated;
    });
  }

  async rejectTransfer(
    actor: PrescriptionActor,
    transferRequestId: string,
    reason?: string | null,
  ): Promise<PharmacyShortageTransferRequest> {
    this.requirePharmacyActor(actor);
    if (!isUuid(transferRequestId)) {
      throw PrescriptionServiceError.badRequest(
        "invalid_transfer_request_id",
        "Transfer request id must be a UUID.",
      );
    }

    const request = await this.transferRepo.findById(transferRequestId);
    if (
      !request ||
      request.targetPharmacyTenantId !== actor.tenantId
    ) {
      throw PrescriptionServiceError.notFound(
        "transfer_request_not_found",
        "Transfer request does not exist.",
      );
    }
    if (request.status !== "sent_to_target_pharmacy") {
      throw PrescriptionServiceError.conflict(
        "transfer_request_not_pending",
        "Transfer request is not awaiting a response.",
      );
    }

    const rejectionReason = trimOptional(reason, 500);

    return await this.txRunner(async (runner: QueryRunner) => {
      if (request.targetInboxId) {
        await this.inboxRepo.markRejected(
          request.targetInboxId,
          {
            rejectedAt: new Date().toISOString(),
            rejectedByMembershipId: actor.membershipId ?? null,
            reason: rejectionReason ?? "Transfer declined",
          },
          runner,
        );
      }

      const updated = await this.transferRepo.updateStatus(
        transferRequestId,
        "sent_to_target_pharmacy",
        "rejected_by_target_pharmacy",
        { targetRejectionReason: rejectionReason },
        runner,
      );
      if (!updated) {
        throw PrescriptionServiceError.conflict(
          "concurrent_status_change",
          "Transfer request changed concurrently; please reload.",
        );
      }

      await this.outbox.appendEvent(
        {
          eventType: "pharmacy.transfer_request.rejected",
          aggregateType: "pharmacy_shortage_transfer_request",
          aggregateId: updated.id,
          tenantId: actor.tenantId,
          payload: {
            transferRequestId: updated.id,
            prescriptionId: updated.prescriptionId,
            patientId: updated.patientUserId,
            targetPharmacyTenantId: updated.targetPharmacyTenantId,
            sourcePharmacyTenantId: updated.sourcePharmacyTenantId,
            rejectionReason: rejectionReason,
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
          patientId: updated.patientUserId,
          action: "update",
          resourceType: "PharmacyShortageTransferRequest",
          resourceId: updated.id,
          purpose: "pharmacy.transfer_request.rejected",
          outcome: "success",
          ipAddress: actor.ipAddress,
          userAgent: actor.userAgent,
          prescriptionId: updated.prescriptionId,
          actorRole: actor.role,
          metadata: { rejectionReason },
        },
        { runner },
      );

      return updated;
    });
  }

  async listForSourceInbox(
    actor: PrescriptionActor,
    inboxId: string,
  ): Promise<{ items: SourcePharmacyTransferRequestView[] }> {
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

    const requests = await this.transferRepo.listForSourceInbox(
      actor.tenantId,
      inbox.prescriptionId,
    );

    const views: SourcePharmacyTransferRequestView[] = [];
    for (const request of requests) {
      const items = await this.transferRepo.listItems(request.id);
      const targetPharmacyName = await this.transferRepo.findTenantDisplayName(
        request.targetPharmacyTenantId,
      );
      views.push({
        transferRequest: request,
        remainingItemCount: items.length,
        targetPharmacyName,
      });
    }

    return { items: views };
  }

  private async toPatientView(
    request: PharmacyShortageTransferRequest,
    remainingItemCount: number,
  ): Promise<PatientTransferRequestView> {
    const targetPharmacyName = await this.transferRepo.findTenantDisplayName(
      request.targetPharmacyTenantId,
    );
    const sourcePharmacyName = await this.transferRepo.findTenantDisplayName(
      request.sourcePharmacyTenantId,
    );
    return {
      ...request,
      targetPharmacyName,
      sourcePharmacyName,
      remainingItemCount,
    };
  }

  private targetCanView(status: PharmacyShortageTransferRequest["status"]): boolean {
    return status === "sent_to_target_pharmacy" ||
      status === "accepted_by_target_pharmacy" ||
      status === "rejected_by_target_pharmacy";
  }

  private async assertPatientConsent(
    actor: PrescriptionActor,
    notification: PharmacyShortageNotification | null,
  ): Promise<void> {
    if (!notification || notification.patientUserId !== actor.userId) {
      throw PrescriptionServiceError.notFound(
        "shortage_notification_not_found",
        "Shortage notification does not exist.",
      );
    }

    if (notification.pharmacyOrderId) {
      const order = await this.orderRepo.findById(notification.pharmacyOrderId);
      if (!order || order.patientId !== actor.userId) {
        throw PrescriptionServiceError.notFound(
          "order_not_found",
          "Prescription order does not exist.",
        );
      }
    }

    if (
      notification.patientChoice !== "request_other_pharmacy" ||
      notification.status !== "acknowledged"
    ) {
      throw PrescriptionServiceError.forbidden(
        "consent_required",
        "Transfer requires an acknowledged request for another pharmacy option.",
      );
    }

    if (!CONSENT_ALLOWED_REASONS.has(notification.reason)) {
      throw PrescriptionServiceError.forbidden(
        "consent_required",
        "This shortage reason is not eligible for transfer.",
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
        "role_cannot_confirm_transfer",
        "Patient role required.",
      );
    }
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
        "role_cannot_access_transfer_requests",
        "Pharmacy role required.",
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

export const pharmacyShortageTransferService =
  new PharmacyShortageTransferService();
