/**
 * Doctor refill review workspace — enriched read models + persisted clinical holds.
 *
 * Does not approve, reject, route to pharmacy, or modify prescriptions.
 */

import {
  adherenceSnapshotRepository,
  type AdherenceSnapshotRepository,
} from "../../adherence/repositories/adherenceSnapshotRepository.ts";
import { todayIsoUtc } from "../../adherence/services/depletionCalculator.ts";
import { logFhirAuditEvent } from "../../fhir/fhir.audit.ts";
import { OutboxRepository } from "../../shared/events/outboxRepository.ts";
import {
  prescriptionRepository,
  PrescriptionRepository,
  recurringPlanRepository,
  RecurringPlanRepository,
  refillRequestRepository,
  RefillRequestRepository,
} from "../repositories/index.ts";
import {
  buildRefillSchedulingInput,
  computeRefillSchedulingHint,
} from "../scheduling/refillScheduling.ts";
import { buildPlanReminderVisibility } from "./recurringPlanReminderVisibility.ts";
import { PrescriptionServiceError } from "./errors.ts";
import type { PrescriptionActor } from "./prescriptionService.ts";
import type {
  RefillClinicalHoldBody,
  RefillReviewClinicalHolds,
  RefillReviewContext,
  RefillReviewQueueFilters,
  RefillReviewQueueItem,
  RefillReviewUrgency,
} from "../types/refillReview.ts";
import type { RefillRequest } from "../types/index.ts";

const PRESCRIBER_ROLES = new Set(["doctor", "veterinarian", "superadmin"]);

export class RefillReviewService {
  constructor(
    private readonly requestRepo: RefillRequestRepository = refillRequestRepository,
    private readonly planRepo: RecurringPlanRepository = recurringPlanRepository,
    private readonly prescriptionRepo: PrescriptionRepository = prescriptionRepository,
    private readonly adherenceRepo: Pick<
      AdherenceSnapshotRepository,
      "latestForPlan"
    > = adherenceSnapshotRepository,
    private readonly auditFn: typeof logFhirAuditEvent = logFhirAuditEvent,
    private readonly outbox: OutboxRepository = new OutboxRepository(),
  ) {}

  async listReviewQueue(
    actor: PrescriptionActor,
    filters: RefillReviewQueueFilters = {},
  ): Promise<RefillReviewQueueItem[]> {
    this.requirePrescriberActor(actor);
    if (!actor.tenantId) {
      throw PrescriptionServiceError.badRequest(
        "active_tenant_required",
        "Active tenant context required.",
      );
    }

    const requests = await this.requestRepo.listForPrescribingTenant(
      actor.tenantId,
      {
        status: filters.status ?? "pending_doctor_approval",
        limit: filters.limit ?? 100,
      },
    );

    const items: RefillReviewQueueItem[] = [];
    for (const request of requests) {
      try {
        const entry = await this.buildQueueItem(request, actor);
        if (!entry) continue;
        if (!this.matchesQueueFilters(entry, request, filters)) continue;
        items.push(entry);
      } catch (err) {
        console.warn(
          `[refillReview] skip queue row request=${request.id}:`,
          err instanceof Error ? err.message : String(err),
        );
      }
    }

    items.sort((a, b) => urgencyRank(a.urgency) - urgencyRank(b.urgency));
    return items;
  }

  async getReviewContext(
    actor: PrescriptionActor,
    requestId: string,
  ): Promise<RefillReviewContext> {
    const request = await this.loadAuthorizedRequest(actor, requestId);
    const entry = await this.buildQueueItem(request, actor);
    if (!entry) {
      throw PrescriptionServiceError.notFound(
        "refill_request_not_found",
        "Refill request does not exist.",
      );
    }

    const plan = entry.plan;
    const prescription = await this.prescriptionRepo.findById(plan.prescriptionId);
    if (!prescription) {
      throw PrescriptionServiceError.notFound(
        "prescription_not_found",
        "Underlying prescription could not be located.",
      );
    }
    const item = await this.prescriptionRepo.findItemById(plan.prescriptionItemId);
    if (!item) {
      throw PrescriptionServiceError.notFound(
        "prescription_item_not_found",
        "Prescription item could not be located.",
      );
    }

    const history = (await this.requestRepo.listByPlan(plan.id))
      .filter((r) => r.id !== request.id);

    const snapshot = await this.adherenceRepo.latestForPlan(plan.id);
    const adherence = snapshot
      ? {
        adherenceScore: snapshot.adherenceScore,
        adherenceRiskLevel: snapshot.adherenceRiskLevel,
        severeRiskTriggered: snapshot.severeRiskTriggered,
        componentsPresent: snapshot.componentsJson.componentsPresent ?? [],
        snapshotAt: snapshot.createdAt,
      }
      : null;

    return {
      request,
      plan,
      prescription: {
        id: prescription.id,
        patientId: prescription.patientId,
        animalId: prescription.animalId,
        prescriberType: prescription.prescriberType,
        signedAt: prescription.signedAt,
        professionalTenantId: prescription.professionalTenantId,
      },
      item,
      schedulingHint: entry.schedulingHint,
      reminderVisibility: entry.reminderVisibility,
      urgency: entry.urgency,
      flags: entry.flags,
      adherence,
      planRefillHistory: history,
      clinicalHolds: buildClinicalHolds(request),
    };
  }

  async requestFollowUp(
    actor: PrescriptionActor,
    requestId: string,
    body: RefillClinicalHoldBody = {},
  ): Promise<{ followUpRequested: true; request: RefillRequest }> {
    const ctx = await this.getReviewContext(actor, requestId);
    this.assertPendingForClinicalHold(ctx.request);

    const updated = await this.requestRepo.markFollowUpRequested({
      requestId,
      doctorUserId: actor.userId,
      membershipId: actor.membershipId,
      note: body.note ?? null,
    });
    if (!updated) {
      throw PrescriptionServiceError.conflict(
        "invalid_review_transition",
        "Follow-up cannot be recorded for this refill in its current review state.",
        { reviewStatus: ctx.request.reviewStatus },
      );
    }

    await this.auditFn({
      actorUserId: actor.userId,
      tenantId: actor.tenantId,
      patientId: ctx.plan.patientId,
      action: "update",
      resourceType: "RefillRequest",
      resourceId: requestId,
      purpose: "refill.follow_up_requested",
      outcome: "success",
      ipAddress: actor.ipAddress,
      userAgent: actor.userAgent,
      prescriptionId: ctx.prescription.id,
      actorTenantId: actor.tenantId,
      actorRole: actor.role,
      metadata: {
        note: body.note?.trim() ?? null,
        recurringPlanId: ctx.plan.id,
        actorMembershipId: actor.membershipId,
        reviewStatus: updated.reviewStatus,
      },
    });

    try {
      await this.outbox.appendEvent({
        eventType: "refill.follow_up_requested",
        aggregateType: "refill_request",
        aggregateId: requestId,
        tenantId: actor.tenantId,
        payload: {
          refillRequestId: requestId,
          recurringPlanId: ctx.plan.id,
          patientId: ctx.plan.patientId,
          doctorUserId: actor.userId,
        },
      });
    } catch (err) {
      console.warn(
        "[refillReview] refill.follow_up_requested outbox append failed:",
        err,
      );
    }

    return { followUpRequested: true, request: updated };
  }

  async flagManualReview(
    actor: PrescriptionActor,
    requestId: string,
    body: RefillClinicalHoldBody = {},
  ): Promise<{ manualReviewFlagged: true; request: RefillRequest }> {
    const ctx = await this.getReviewContext(actor, requestId);
    this.assertPendingForClinicalHold(ctx.request);

    const updated = await this.requestRepo.markManualReviewRequired({
      requestId,
      doctorUserId: actor.userId,
      membershipId: actor.membershipId,
      note: body.note ?? null,
    });
    if (!updated) {
      throw PrescriptionServiceError.conflict(
        "invalid_review_transition",
        "Manual review cannot be flagged for this refill in its current review state.",
        { reviewStatus: ctx.request.reviewStatus },
      );
    }

    await this.auditFn({
      actorUserId: actor.userId,
      tenantId: actor.tenantId,
      patientId: ctx.plan.patientId,
      action: "update",
      resourceType: "RefillRequest",
      resourceId: requestId,
      purpose: "refill.manual_review_flagged",
      outcome: "success",
      ipAddress: actor.ipAddress,
      userAgent: actor.userAgent,
      prescriptionId: ctx.prescription.id,
      actorTenantId: actor.tenantId,
      actorRole: actor.role,
      metadata: {
        note: body.note?.trim() ?? null,
        schedulingConfidence: ctx.schedulingHint.confidence,
        recurringPlanId: ctx.plan.id,
        actorMembershipId: actor.membershipId,
        reviewStatus: updated.reviewStatus,
      },
    });

    return { manualReviewFlagged: true, request: updated };
  }

  async updateReviewNote(
    actor: PrescriptionActor,
    requestId: string,
    body: RefillClinicalHoldBody,
  ): Promise<{ request: RefillRequest }> {
    const request = await this.loadAuthorizedRequest(actor, requestId);
    if (request.status !== "pending_doctor_approval") {
      throw PrescriptionServiceError.conflict(
        "invalid_request_status",
        "Review notes can only be updated while the refill is pending review.",
      );
    }
    const note = body.note?.trim() ? body.note.trim() : null;
    const updated = await this.requestRepo.updateReviewNote({
      requestId,
      doctorUserId: actor.userId,
      membershipId: actor.membershipId,
      note,
    });
    if (!updated) {
      throw PrescriptionServiceError.notFound(
        "refill_request_not_found",
        "Refill request does not exist.",
      );
    }
    return { request: updated };
  }

  private matchesQueueFilters(
    entry: RefillReviewQueueItem,
    request: RefillRequest,
    filters: RefillReviewQueueFilters,
  ): boolean {
    if (filters.reviewStatus && request.reviewStatus !== filters.reviewStatus) {
      return false;
    }
    if (filters.followUpOnly && request.reviewStatus !== "follow_up_requested") {
      return false;
    }
    if (
      filters.pendingReviewOnly &&
      request.reviewStatus !== "pending_review"
    ) {
      return false;
    }
    if (filters.manualReviewOnly) {
      const persisted = request.reviewStatus === "manual_review_required" ||
        request.manualReviewRequiredAt != null;
      const scheduling = entry.flags.manualReviewRequired;
      if (!persisted && !scheduling) return false;
    }
    if (filters.triggeredBy && request.triggeredBy !== filters.triggeredBy) {
      return false;
    }
    if (filters.urgency && entry.urgency !== filters.urgency) {
      return false;
    }
    return true;
  }

  private async buildQueueItem(
    request: RefillRequest,
    actor: PrescriptionActor,
  ): Promise<RefillReviewQueueItem | null> {
    try {
      await this.loadAuthorizedRequest(actor, request.id);
    } catch {
      return null;
    }

    const plan = await this.planRepo.findById(request.recurringPlanId);
    if (!plan) return null;
    const prescription = await this.prescriptionRepo.findById(plan.prescriptionId);
    const item = await this.prescriptionRepo.findItemById(plan.prescriptionItemId);
    if (!prescription || !item) return null;

    const anchor = prescription.signedAt?.slice(0, 10) ?? plan.startDate;
    const schedulingHint = computeRefillSchedulingHint(
      buildRefillSchedulingInput({
        item,
        anchorDate: anchor,
        plan: {
          cycleType: plan.cycleType,
          cycleDays: plan.cycleDays,
          startDate: plan.startDate,
        },
      }),
    );
    const reminderVisibility = buildPlanReminderVisibility({
      plan,
      item,
      prescription,
    });

    const today = todayIsoUtc();
    const dueDate = schedulingHint.nextRefillDueDate ??
      plan.nextEligibleRefillDate;
    const overdue = dueDate != null && dueDate < today;
    const dueSoon = reminderVisibility.reminderDueSoon;
    const urgency: RefillReviewUrgency = overdue
      ? "overdue"
      : dueSoon
      ? "due_soon"
      : "routine";

    const openDuplicate = await this.requestRepo.findOpenForPlan(plan.id);
    const duplicateProtectionActive = openDuplicate != null &&
      openDuplicate.id === request.id;

    const persistedManual = request.reviewStatus === "manual_review_required" ||
      request.manualReviewRequiredAt != null;
    const followUpRequested = request.reviewStatus === "follow_up_requested" ||
      request.followUpRequestedAt != null;

    return {
      request,
      plan,
      medicationName: item.medicationName,
      schedulingHint,
      reminderVisibility,
      urgency,
      flags: {
        manualReviewRequired: schedulingHint.manualReviewRequired ||
          reminderVisibility.manualReviewRequired ||
          persistedManual,
        lowConfidence: schedulingHint.confidence === "low" ||
          schedulingHint.confidence === "manual_review",
        overdue,
        dueSoon,
        duplicateProtectionActive,
        followUpRequested,
        persistedManualReview: persistedManual,
      },
    };
  }

  private async loadAuthorizedRequest(
    actor: PrescriptionActor,
    requestId: string,
  ): Promise<RefillRequest> {
    this.requirePrescriberActor(actor);
    const request = await this.requestRepo.findById(requestId);
    if (!request) {
      throw PrescriptionServiceError.notFound(
        "refill_request_not_found",
        "Refill request does not exist.",
      );
    }

    const role = actor.role.toLowerCase();
    if (role === "superadmin") return request;

    const plan = await this.planRepo.findById(request.recurringPlanId);
    const prescription = plan
      ? await this.prescriptionRepo.findById(plan.prescriptionId)
      : null;
    if (
      !plan ||
      !prescription ||
      prescription.professionalTenantId !== actor.tenantId
    ) {
      throw PrescriptionServiceError.notFound(
        "refill_request_not_found",
        "Refill request does not exist.",
      );
    }

    if (role === "doctor" && prescription.prescriberType === "veterinarian") {
      throw PrescriptionServiceError.forbidden(
        "doctor_required_for_human",
        "Only a doctor may review refills for a human prescription.",
      );
    }
    if (role === "veterinarian" && prescription.prescriberType === "doctor") {
      throw PrescriptionServiceError.forbidden(
        "vet_required_for_animal",
        "Only a veterinarian may review refills for an animal prescription.",
      );
    }

    return request;
  }

  private requirePrescriberActor(actor: PrescriptionActor): void {
    if (!PRESCRIBER_ROLES.has(actor.role.toLowerCase())) {
      throw PrescriptionServiceError.forbidden(
        "role_cannot_decide_refill",
        "Only the prescribing doctor or veterinarian can review refill requests.",
      );
    }
  }

  private assertPendingForClinicalHold(request: RefillRequest): void {
    if (request.status !== "pending_doctor_approval") {
      throw PrescriptionServiceError.conflict(
        "invalid_request_status",
        "Clinical holds can only be recorded while the refill is pending review.",
        { currentStatus: request.status },
      );
    }
  }
}

function buildClinicalHolds(request: RefillRequest): RefillReviewClinicalHolds {
  return {
    followUpRequested: request.reviewStatus === "follow_up_requested" ||
      request.followUpRequestedAt != null,
    manualReviewFlagged: request.reviewStatus === "manual_review_required" ||
      request.manualReviewRequiredAt != null,
    reviewStatus: request.reviewStatus,
    reviewNote: request.reviewNote,
    reviewedAt: request.reviewedAt,
    reviewedByUserId: request.reviewedByUserId,
    followUpRequestedAt: request.followUpRequestedAt,
    manualReviewRequiredAt: request.manualReviewRequiredAt,
  };
}

function urgencyRank(u: RefillReviewUrgency): number {
  if (u === "overdue") return 0;
  if (u === "due_soon") return 1;
  return 2;
}

export const refillReviewService = new RefillReviewService();
