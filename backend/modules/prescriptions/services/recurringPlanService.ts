/**
 * RecurringPlanService — Phase 2 PR 9 (Choice A1: prescriber-driven).
 *
 * Owns the lifecycle of `recurring_prescription_plans`:
 *
 *   1. `createPlan(actor, prescriptionId, itemId, body)`
 *      Pre-conditions:
 *        - actor is `doctor` or `veterinarian`;
 *        - actor's tenant matches `prescriptions.professional_tenant_id`
 *          (cross-tenant prescribers can't recurr each other's items);
 *        - prescription is `signed` (or further along) — drafts cannot
 *          have recurring plans set up;
 *        - prescription_item belongs to the prescription;
 *        - no `active` plan already exists for the item (the partial
 *          unique index makes it a hard error, but we pre-check for a
 *          cleaner 409);
 *        - `prescribed_quantity` AND `frequency_per_day` are present
 *          and positive (Choice 2.A — strict reject; box_size and
 *          dose_amount default to 1).
 *      Effects:
 *        - INSERT plan row (status='active', refills_used=0);
 *        - compute the first consumption estimate using the
 *          prescription's `signed_at` (or `created_at` fallback) as
 *          `dispensedAt`, populating `next_eligible_refill_date`;
 *        - emit `recurring_plan.created`.
 *
 *   2. `pausePlan(actor, planId)`     active   -> paused
 *   3. `resumePlan(actor, planId)`    paused   -> active
 *   4. `endPlan(actor, planId, reason)` active|paused -> ended
 *   5. `cancelPlan(actor, planId, reason)` any open -> cancelled
 *      (only the prescribing tenant's doctors/vets can do these).
 *
 * Audit + outbox land per transition.
 */

import { extractConsumptionInputs } from "../dosage/structuredDosage.ts";
import {
  ConsumptionEstimateService,
} from "./consumptionEstimateService.ts";
import {
  RecurringPlanRepository,
  recurringPlanRepository,
} from "../repositories/recurringPlanRepository.ts";
import {
  PrescriptionRepository,
  prescriptionRepository,
} from "../repositories/prescriptionRepository.ts";
import { OutboxRepository } from "../../shared/events/outboxRepository.ts";
import {
  type QueryRunner,
  withTransaction,
} from "../../../shared/services/transaction.ts";
import { logFhirAuditEvent } from "../../fhir/fhir.audit.ts";
import { PrescriptionServiceError } from "./errors.ts";
import type { PrescriptionActor } from "./prescriptionService.ts";
import type {
  CreateRecurringPlanBody,
  RecurringPlanStatus,
  RecurringPrescriptionPlan,
} from "../types/index.ts";
import { normalizeSecuredRefillMode } from "./securedRefillPolicy.ts";
import { consumptionEstimateRepository } from "../repositories/consumptionEstimateRepository.ts";

type WithTransactionFn = typeof withTransaction;

const UUID_RE =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

/** Roles allowed to create / lifecycle a recurring plan. Vet-ready
 *  because animal prescriptions need approval from a veterinarian,
 *  not a human-medicine doctor. */
const PRESCRIBER_ROLES: ReadonlySet<string> = new Set([
  "doctor",
  "veterinarian",
]);

function isUuid(v: unknown): v is string {
  return typeof v === "string" && UUID_RE.test(v.trim());
}

function todayIso(): string {
  const now = new Date();
  const yyyy = now.getUTCFullYear();
  const mm = String(now.getUTCMonth() + 1).padStart(2, "0");
  const dd = String(now.getUTCDate()).padStart(2, "0");
  return `${yyyy}-${mm}-${dd}`;
}

export class RecurringPlanService {
  constructor(
    private readonly planRepo: RecurringPlanRepository = recurringPlanRepository,
    private readonly prescriptionRepo: PrescriptionRepository =
      prescriptionRepository,
    private readonly estimateSvc: ConsumptionEstimateService =
      new ConsumptionEstimateService(
        consumptionEstimateRepository,
        recurringPlanRepository,
      ),
    private readonly outbox: OutboxRepository = new OutboxRepository(),
    private readonly txRunner: WithTransactionFn = withTransaction,
    private readonly auditFn: typeof logFhirAuditEvent = logFhirAuditEvent,
  ) {}

  // -------------------------------------------------------------
  // CREATE
  // -------------------------------------------------------------

  async createPlan(
    actor: PrescriptionActor,
    prescriptionId: string,
    itemId: string,
    body: CreateRecurringPlanBody,
  ): Promise<RecurringPrescriptionPlan> {
    this.requirePrescriberActor(actor);

    if (!isUuid(prescriptionId)) {
      throw PrescriptionServiceError.badRequest(
        "invalid_prescription_id",
        "Prescription id must be a UUID.",
      );
    }
    if (!isUuid(itemId)) {
      throw PrescriptionServiceError.badRequest(
        "invalid_item_id",
        "Prescription item id must be a UUID.",
      );
    }

    this.validateBody(body);

    // Load + tenant-scope the prescription. Cross-tenant prescribers
    // can't see another tenant's prescriptions, so any mismatch
    // (or missing row) returns the same 404 to avoid leaking
    // existence.
    const prescription = await this.prescriptionRepo.findById(prescriptionId);
    if (
      !prescription ||
      prescription.professionalTenantId !== actor.tenantId
    ) {
      throw PrescriptionServiceError.notFound(
        "prescription_not_found",
        "Prescription does not exist.",
      );
    }

    if (
      prescription.status !== "signed" &&
      prescription.status !== "sent_to_patient" &&
      prescription.status !== "sent_to_pharmacy" &&
      prescription.status !== "fulfilled" &&
      prescription.status !== "partially_fulfilled"
    ) {
      throw PrescriptionServiceError.conflict(
        "prescription_not_signed",
        `Cannot create plan: prescription is in status "${prescription.status}".`,
        { currentStatus: prescription.status },
      );
    }

    // Vet check: only veterinarians can set up plans for animal
    // prescriptions, only doctors for human prescriptions. Keeps
    // dosing oversight in the right professional pool.
    if (prescription.animalId != null && actor.role !== "veterinarian") {
      throw PrescriptionServiceError.forbidden(
        "vet_required_for_animal",
        "Only a veterinarian may set up a recurring plan for an animal prescription.",
      );
    }
    if (prescription.animalId == null && actor.role !== "doctor") {
      throw PrescriptionServiceError.forbidden(
        "doctor_required_for_human",
        "Only a doctor may set up a recurring plan for a human prescription.",
      );
    }

    const item = await this.prescriptionRepo.findItemById(itemId);
    if (!item || item.prescriptionId !== prescription.id) {
      throw PrescriptionServiceError.notFound(
        "prescription_item_not_found",
        "Prescription item does not exist on this prescription.",
      );
    }

    const consumption = extractConsumptionInputs(item);
    if (
      !Number.isFinite(item.prescribedQuantity) ||
      item.prescribedQuantity <= 0
    ) {
      throw PrescriptionServiceError.badRequest(
        "missing_consumption_inputs",
        "Prescription item is missing a positive prescribed quantity.",
        { prescribedQuantity: item.prescribedQuantity },
      );
    }
    if (!consumption.canEstimate && !consumption.requiresManualReview) {
      throw PrescriptionServiceError.badRequest(
        "missing_consumption_inputs",
        "Prescription item is missing computable frequency; add structured dosage or frequency before starting a recurring plan.",
        {
          prescribedQuantity: item.prescribedQuantity,
          frequencyPerDay: consumption.frequencyPerDay,
          requiresManualReview: false,
        },
      );
    }

    // 1:1 active-plan guard. The partial unique index defends in
    // depth; we pre-check for a cleaner 409.
    const existingActive = await this.planRepo.findActiveByItemId(item.id);
    if (existingActive) {
      throw PrescriptionServiceError.conflict(
        "active_plan_exists",
        "An active recurring plan already exists for this item.",
        { planId: existingActive.id },
      );
    }

    const startDate = body.startDate ?? todayIso();
    const cycleType = body.cycleType;
    if (
      (cycleType === "days_supply" || cycleType === "custom") &&
      (body.cycleDays == null || body.cycleDays <= 0)
    ) {
      throw PrescriptionServiceError.badRequest(
        "missing_cycle_days",
        `cycleDays is required when cycleType = '${cycleType}'.`,
      );
    }

    // Use the prescription's signing date as the first-dispense
    // anchor if available, else the plan's startDate. The estimate
    // is recomputed by future dispense events.
    const dispensedAt = prescription.signedAt ?? `${startDate}T00:00:00.000Z`;

    return await this.txRunner(async (runner) => {
      // Re-check uniqueness inside the tx to defeat TOCTOU races.
      const stillEmpty = await this.planRepo.findActiveByItemId(item.id, runner);
      if (stillEmpty) {
        throw PrescriptionServiceError.conflict(
          "active_plan_exists",
          "An active recurring plan already exists for this item.",
          { planId: stillEmpty.id },
        );
      }

      const plan = await this.planRepo.create(
        {
          prescriptionId: prescription.id,
          prescriptionItemId: item.id,
          patientId: prescription.patientId,
          cycleType,
          cycleDays: body.cycleDays ?? null,
          totalAllowedRefills: body.totalAllowedRefills,
          startDate,
          endDate: body.endDate ?? null,
          requiresDoctorApprovalEachTime:
            body.requiresDoctorApprovalEachTime ?? true,
          securedRefillMode: normalizeSecuredRefillMode(body.securedRefillMode),
          notes: body.notes ?? null,
        },
        runner,
      );

      await this.outbox.appendEvent(
        {
          eventType: "recurring_plan.created",
          aggregateType: "recurring_plan",
          aggregateId: plan.id,
          tenantId: prescription.professionalTenantId,
          payload: {
            recurringPlanId: plan.id,
            prescriptionId: prescription.id,
            prescriptionItemId: item.id,
            patientId: prescription.patientId,
            animalId: prescription.animalId,
            prescriberUserId: prescription.prescriberUserId,
            prescriberType: prescription.prescriberType,
            cycleType: plan.cycleType,
            totalAllowedRefills: plan.totalAllowedRefills,
            createdByMembershipId: actor.membershipId,
          },
        },
        runner,
      );

      await this.auditFn(
        {
          actorUserId: actor.userId,
          tenantId: actor.tenantId,
          patientId: prescription.patientId,
          action: "create",
          resourceType: "RecurringPrescriptionPlan",
          resourceId: plan.id,
          purpose: "recurring_plan.created",
          outcome: "success",
          ipAddress: actor.ipAddress,
          userAgent: actor.userAgent,
          prescriptionId: prescription.id,
          actorTenantId: actor.tenantId,
          actorRole: actor.role,
          metadata: {
            recurringPlanId: plan.id,
            prescriptionItemId: item.id,
            animalId: prescription.animalId,
            actorMembershipId: actor.membershipId,
            cycleType: plan.cycleType,
            cycleDays: plan.cycleDays,
            totalAllowedRefills: plan.totalAllowedRefills,
            startDate: plan.startDate,
            endDate: plan.endDate,
            prescriberType: prescription.prescriberType,
            requiresDoctorApprovalEachTime:
              plan.requiresDoctorApprovalEachTime,
          },
        },
        { runner, propagateErrors: true },
      );

      return plan;
    }).then(async (plan) => {
      // Compute the first estimate AFTER the plan exists. We don't
      // fold this into the same tx because the estimator emits its
      // own outbox event and writes its own row — a clean second
      // step keeps the seams readable. A consumption-estimate
      // failure should not roll back the plan; the patient still
      // has a valid plan even if the depletion estimate isn't
      // ready yet.
      try {
        await this.estimateSvc.computeAndPersist({
          plan,
          item: {
            id: item.id,
            prescribedQuantity: item.prescribedQuantity,
            doseAmount: item.doseAmount,
            frequencyPerDay: item.frequencyPerDay,
            structuredDosage: item.structuredDosage,
            boxSize: item.boxSize,
            medicationCode: item.medicationCode,
            genericGroupCode: item.genericGroupCode,
          },
          dispensedAt,
          estimateSource: "dosage_formula",
        });
        const refreshed = await this.planRepo.findById(plan.id);
        return refreshed ?? plan;
      } catch (err) {
        // Surface as a warning; the plan itself is fine.
        console.warn(
          `[RecurringPlanService] initial consumption estimate failed for plan=${plan.id}: ${
            err instanceof Error ? err.message : String(err)
          }`,
        );
        return plan;
      }
    });
  }

  // -------------------------------------------------------------
  // LIFECYCLE
  // -------------------------------------------------------------

  async pausePlan(
    actor: PrescriptionActor,
    planId: string,
  ): Promise<RecurringPrescriptionPlan> {
    return await this.transition(
      actor,
      planId,
      ["active"],
      "paused",
      "recurring_plan.paused",
    );
  }

  async resumePlan(
    actor: PrescriptionActor,
    planId: string,
  ): Promise<RecurringPrescriptionPlan> {
    return await this.transition(
      actor,
      planId,
      ["paused"],
      "active",
      "recurring_plan.resumed",
    );
  }

  async endPlan(
    actor: PrescriptionActor,
    planId: string,
    reason: string | null = null,
  ): Promise<RecurringPrescriptionPlan> {
    return await this.transition(
      actor,
      planId,
      ["active", "paused"],
      "ended",
      "recurring_plan.ended",
      reason,
    );
  }

  async cancelPlan(
    actor: PrescriptionActor,
    planId: string,
    reason: string | null = null,
  ): Promise<RecurringPrescriptionPlan> {
    return await this.transition(
      actor,
      planId,
      ["active", "paused"],
      "cancelled",
      "recurring_plan.cancelled",
      reason,
    );
  }

  // -------------------------------------------------------------
  // Internals
  // -------------------------------------------------------------

  private async transition(
    actor: PrescriptionActor,
    planId: string,
    expectedIn: RecurringPlanStatus[],
    newStatus: RecurringPlanStatus,
    eventType:
      | "recurring_plan.paused"
      | "recurring_plan.resumed"
      | "recurring_plan.ended"
      | "recurring_plan.cancelled",
    reason: string | null = null,
  ): Promise<RecurringPrescriptionPlan> {
    this.requirePrescriberActor(actor);

    if (!isUuid(planId)) {
      throw PrescriptionServiceError.badRequest(
        "invalid_plan_id",
        "Plan id must be a UUID.",
      );
    }

    const plan = await this.planRepo.findById(planId);
    if (!plan) {
      throw PrescriptionServiceError.notFound(
        "plan_not_found",
        "Recurring plan does not exist.",
      );
    }

    // Tenant scope: only the prescribing tenant's doctors/vets can
    // lifecycle the plan. We re-load the prescription to read its
    // tenant.
    const prescription = await this.prescriptionRepo.findById(
      plan.prescriptionId,
    );
    if (!prescription || prescription.professionalTenantId !== actor.tenantId) {
      throw PrescriptionServiceError.notFound(
        "plan_not_found",
        "Recurring plan does not exist.",
      );
    }

    return await this.txRunner(async (runner) => {
      const transitioned = await this.planRepo.transitionStatus(
        { planId, expectedIn, newStatus },
        runner,
      );
      if (!transitioned) {
        const fresh = await this.planRepo.findById(planId, runner);
        throw PrescriptionServiceError.conflict(
          "invalid_plan_status",
          `Cannot transition: plan is in status "${fresh?.status ?? "unknown"}".`,
          {
            currentStatus: fresh?.status ?? "unknown",
            allowedFrom: expectedIn,
          },
        );
      }

      await this.outbox.appendEvent(
        {
          eventType,
          aggregateType: "recurring_plan",
          aggregateId: transitioned.id,
          tenantId: prescription.professionalTenantId,
          payload: {
            recurringPlanId: transitioned.id,
            prescriptionId: transitioned.prescriptionId,
            patientId: transitioned.patientId,
            newStatus,
            previousStatuses: expectedIn,
            reason,
            actedByMembershipId: actor.membershipId,
            actedByUserId: actor.userId,
          },
        },
        runner,
      );

      await this.auditFn(
        {
          actorUserId: actor.userId,
          tenantId: actor.tenantId,
          patientId: transitioned.patientId,
          action: "update",
          resourceType: "RecurringPrescriptionPlan",
          resourceId: transitioned.id,
          // purpose mirrors the outbox event name 1:1 so the audit
          // ledger and the event log are correlatable on a string
          // join.
          purpose: eventType,
          outcome: "success",
          ipAddress: actor.ipAddress,
          userAgent: actor.userAgent,
          prescriptionId: transitioned.prescriptionId,
          actorTenantId: actor.tenantId,
          actorRole: actor.role,
          metadata: {
            recurringPlanId: transitioned.id,
            actorMembershipId: actor.membershipId,
            newStatus,
            previousStatuses: expectedIn,
            reason,
          },
        },
        { runner, propagateErrors: true },
      );

      return transitioned;
    });
  }

  private requirePrescriberActor(actor: PrescriptionActor): void {
    if (!actor || !actor.userId) {
      throw PrescriptionServiceError.unauthorized(
        "missing_actor",
        "Authenticated user is required.",
      );
    }
    if (!actor.tenantId) {
      throw PrescriptionServiceError.forbidden(
        "missing_active_context",
        "Active prescriber tenant context is required.",
      );
    }
    if (!PRESCRIBER_ROLES.has(actor.role.toLowerCase())) {
      throw PrescriptionServiceError.forbidden(
        "role_cannot_recur",
        "Only doctors and veterinarians may manage recurring plans.",
        { role: actor.role },
      );
    }
  }

  private validateBody(body: CreateRecurringPlanBody): void {
    if (
      !body.cycleType ||
      (body.cycleType !== "days_supply" &&
        body.cycleType !== "monthly" &&
        body.cycleType !== "custom")
    ) {
      throw PrescriptionServiceError.badRequest(
        "invalid_cycle_type",
        "cycleType must be one of days_supply | monthly | custom.",
      );
    }
    if (
      !Number.isFinite(body.totalAllowedRefills) ||
      body.totalAllowedRefills <= 0
    ) {
      throw PrescriptionServiceError.badRequest(
        "invalid_total_allowed_refills",
        "totalAllowedRefills must be a positive integer.",
      );
    }
  }
}
