/**
 * RefillApprovalService — Phase 2 PR 9.
 *
 * Doctor / vet decision endpoints for a `refill_request`:
 *
 *   - `approveRequest(actor, requestId, body)`
 *       1. Tenant + role-scope the request (only the prescribing
 *          tenant's doctors/vets; veterinarians for animal scripts).
 *       2. Resolve the destination pharmacy_tenant_id. Priority:
 *            (a) `body.pharmacyTenantId` (doctor override at decision
 *                time);
 *            (b) `refill_request.pharmacy_tenant_id` (set when patient
 *                created the request);
 *            (c) `auth.users.preferred_pharmacy_tenant_id` (patient
 *                profile default).
 *          A request with NONE of the above → 400
 *          `missing_pharmacy_tenant_id`.
 *       3. In one transaction:
 *            - guarded UPDATE pending_doctor_approval → approved,
 *              stamping doctor user id + decision time + chosen
 *              pharmacy_tenant_id;
 *            - INSERT a new `pharmacy_prescription_inbox` row with
 *              `refill_request_id = request.id` (Choice A4 — refills
 *              re-enter the existing inbox flow, no special bypass).
 *              The partial unique index on
 *              `(refill_request_id) WHERE refill_request_id IS NOT NULL`
 *              defends against a duplicate insert on a concurrent
 *              approval;
 *            - guarded UPDATE approved → sent_to_pharmacy;
 *            - atomic plan refills_used++ (auto-ends plan at cap);
 *            - emit outbox events: refill.approved,
 *              refill.sent_to_pharmacy, recurring_plan.ended (if the
 *              plan just exhausted its cap).
 *
 *   - `rejectRequest(actor, requestId, body)`
 *       Doctor/vet declines; transition to rejected. The plan stays
 *       active (the prescriber can still decide to end it via a
 *       separate call if the rejection is final). Emits
 *       `refill.rejected` for the patient notification handler.
 *
 * Concurrency model: every state-changing UPDATE is a guarded
 * WHERE-status clause. Two concurrent approvals of the same request
 * end up with one winner and one 409.
 */

import { type Context as _Context } from "oak";
import {
  PharmacyInboxRepository,
  pharmacyInboxRepository,
  PrescriptionRepository,
  prescriptionRepository,
  RecurringPlanRepository,
  recurringPlanRepository,
  RefillRequestRepository,
  refillRequestRepository,
  UserPreferencesRepository,
  userPreferencesRepository,
} from "../repositories/index.ts";
import { OutboxRepository } from "../../shared/events/outboxRepository.ts";
import {
  type QueryRunner,
  withTransaction,
} from "../../../shared/services/transaction.ts";
import { logFhirAuditEvent } from "../../fhir/fhir.audit.ts";
import { PrescriptionServiceError } from "./errors.ts";
import type { PrescriptionActor } from "./prescriptionService.ts";
import {
  resolveSecuredRefillMintDecision,
} from "./securedRefillPolicy.ts";
import {
  SecuredPrescriptionRefillMintService,
  securedPrescriptionRefillMintService,
} from "./securedPrescriptionRefillMint.ts";
import type {
  ApprovedRefillResult,
  ApproveRefillBody,
  Prescription,
  RecurringPrescriptionPlan,
  RefillRequest,
  RejectedRefillResult,
  RejectRefillBody,
} from "../types/index.ts";

type WithTransactionFn = typeof withTransaction;

const UUID_RE =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

const PRESCRIBER_ROLES: ReadonlySet<string> = new Set([
  "doctor",
  "veterinarian",
]);

function isUuid(v: unknown): v is string {
  return typeof v === "string" && UUID_RE.test(v.trim());
}

/**
 * Repository surface for inserting an inbox row from an approved
 * refill. We do NOT call `pharmacyInboxRepository.create` directly
 * because that path inserts WITHOUT `refill_request_id`. The
 * approval flow needs the FK set so the partial unique index
 * (migration_083) protects against duplicate refill routings.
 *
 * Rather than touching `PharmacyInboxRepository.create`'s signature
 * (which is used by the non-refill PR-3 routing), we expose a
 * dedicated `createForRefill` method.
 */
function makeInboxCreateForRefill(repo: PharmacyInboxRepository) {
  return async (
    input: {
      prescriptionId: string;
      pharmacyTenantId: string;
      patientId: string;
      refillRequestId: string;
      sentByUserId: string;
      sentByMembershipId: string;
    },
    runner: QueryRunner,
  ): Promise<string> => {
    // Inline SQL (rather than a new repo method) keeps the diff
    // surface small. If the refill-routing query grows past trivial
    // we'll promote it to a proper method on PharmacyInboxRepository.
    const { rows } = await runner.query(
      `INSERT INTO pharmacy_prescription_inbox (
         prescription_id,
         pharmacy_tenant_id,
         sent_by_user_id,
         routed_by_membership_id,
         patient_id,
         refill_request_id,
         status
       )
       VALUES ($1, $2, $3, $4, $5, $6, 'received')
       RETURNING id::text AS id`,
      [
        input.prescriptionId,
        input.pharmacyTenantId,
        input.sentByUserId,
        input.sentByMembershipId,
        input.patientId,
        input.refillRequestId,
      ],
    );
    if (rows.length === 0) {
      throw new Error("pharmacy_prescription_inbox.refill insert returned no row");
    }
    return String((rows[0] as Record<string, unknown>).id);
  };
}

export class RefillApprovalService {
  private readonly createInboxForRefill: ReturnType<
    typeof makeInboxCreateForRefill
  >;

  constructor(
    private readonly requestRepo: RefillRequestRepository =
      refillRequestRepository,
    private readonly planRepo: RecurringPlanRepository = recurringPlanRepository,
    private readonly prescriptionRepo: PrescriptionRepository =
      prescriptionRepository,
    private readonly inboxRepo: PharmacyInboxRepository =
      pharmacyInboxRepository,
    private readonly userPrefsRepo: UserPreferencesRepository =
      userPreferencesRepository,
    private readonly outbox: OutboxRepository = new OutboxRepository(),
    private readonly txRunner: WithTransactionFn = withTransaction,
    private readonly securedRefillMint: SecuredPrescriptionRefillMintService =
      securedPrescriptionRefillMintService,
    private readonly auditFn: typeof logFhirAuditEvent = logFhirAuditEvent,
  ) {
    this.createInboxForRefill = makeInboxCreateForRefill(this.inboxRepo);
  }

  // -------------------------------------------------------------
  // APPROVE
  // -------------------------------------------------------------

  async approveRequest(
    actor: PrescriptionActor,
    requestId: string,
    body: ApproveRefillBody = {},
  ): Promise<ApprovedRefillResult> {
    this.requirePrescriberActor(actor);
    if (!isUuid(requestId)) {
      throw PrescriptionServiceError.badRequest(
        "invalid_request_id",
        "Refill request id must be a UUID.",
      );
    }

    const request = await this.requestRepo.findById(requestId);
    if (!request) {
      throw PrescriptionServiceError.notFound(
        "refill_request_not_found",
        "Refill request does not exist.",
      );
    }
    if (request.status !== "pending_doctor_approval") {
      throw PrescriptionServiceError.conflict(
        "invalid_request_status",
        `Cannot approve: request is in status "${request.status}".`,
        { currentStatus: request.status },
      );
    }

    // Load the plan + prescription to enforce tenant + role scope.
    const plan = await this.planRepo.findById(request.recurringPlanId);
    if (!plan) {
      throw PrescriptionServiceError.notFound(
        "plan_not_found",
        "Recurring plan does not exist.",
      );
    }
    if (plan.status !== "active") {
      throw PrescriptionServiceError.conflict(
        "plan_not_active",
        `Cannot approve: recurring plan is in status "${plan.status}".`,
        { currentStatus: plan.status },
      );
    }
    if (plan.refillsUsed >= plan.totalAllowedRefills) {
      throw PrescriptionServiceError.conflict(
        "plan_refills_exhausted",
        "Plan has already reached its total_allowed_refills cap.",
      );
    }

    const prescription = await this.prescriptionRepo.findById(
      plan.prescriptionId,
    );
    if (!prescription || prescription.professionalTenantId !== actor.tenantId) {
      // Same 404 for missing OR wrong-tenant — don't leak existence.
      throw PrescriptionServiceError.notFound(
        "refill_request_not_found",
        "Refill request does not exist.",
      );
    }
    this.requireMatchingProfession(prescription, actor);

    // Resolve destination pharmacy.
    const pharmacyTenantId = await this.resolvePharmacyTenantId(
      body.pharmacyTenantId ?? null,
      request,
      plan.patientId,
    );

    const hasSourceArtifact = await this.securedRefillMint.hasSourceSecuredArtifact(
      prescription.id,
    );
    const mintDecision = resolveSecuredRefillMintDecision(plan, hasSourceArtifact);

    return await this.txRunner(async (runner) => {
      // Approve.
      const approved = await this.requestRepo.markApproved(
        {
          requestId: request.id,
          doctorUserId: actor.userId,
          pharmacyTenantId,
          membershipId: actor.membershipId,
        },
        runner,
      );
      if (!approved) {
        const fresh = await this.requestRepo.findById(request.id, runner);
        throw PrescriptionServiceError.conflict(
          "invalid_request_status",
          `Cannot approve: request transitioned to "${fresh?.status ?? "unknown"}".`,
          { currentStatus: fresh?.status ?? "unknown" },
        );
      }

      let approvedRequest = approved;
      let securedArtifactId: string | null = null;

      if (mintDecision.action === "mint") {
        try {
          const minted = await this.securedRefillMint.mintOnRefillApproval(
            actor,
            prescription.id,
            runner,
            {
              refillRequestId: approved.id,
              recurringPlanId: plan.id,
            },
          );
          securedArtifactId = minted.artifactId;
          const linked = await this.requestRepo.setSecuredArtifactId(
            { requestId: approved.id, securedArtifactId },
            runner,
          );
          if (!linked) {
            throw PrescriptionServiceError.conflict(
              "invalid_request_status",
              "Cannot link secured artifact — refill request state changed.",
            );
          }
          approvedRequest = linked;
        } catch (err) {
          if (mintDecision.required) {
            if (err instanceof PrescriptionServiceError) throw err;
            throw PrescriptionServiceError.conflict(
              "secured_artifact_required",
              "Secured refill artifact is required but could not be created.",
            );
          }
        }
      }

      // Create the inbox row. The partial unique index on
      // (refill_request_id) WHERE refill_request_id IS NOT NULL
      // surfaces a 23505 if a concurrent approval already routed.
      let inboxItemId: string;
      try {
        inboxItemId = await this.createInboxForRefill(
          {
            prescriptionId: prescription.id,
            pharmacyTenantId,
            patientId: plan.patientId,
            refillRequestId: approved.id,
            sentByUserId: actor.userId,
            sentByMembershipId: actor.membershipId,
          },
          runner,
        );
      } catch (err) {
        const msg = err instanceof Error ? err.message : String(err);
        if (msg.includes("23505") || /unique/i.test(msg)) {
          throw PrescriptionServiceError.conflict(
            "inbox_row_exists",
            "An inbox routing already exists for this refill request.",
          );
        }
        throw err;
      }

      // Send-to-pharmacy.
      const sent = await this.requestRepo.markSentToPharmacy(
        approvedRequest.id,
        runner,
      );
      if (!sent) {
        throw PrescriptionServiceError.conflict(
          "invalid_request_status",
          "Cannot send to pharmacy after approval — concurrent state change.",
        );
      }

      // Bump refills_used (auto-ends the plan at cap).
      const bumped = await this.planRepo.bumpRefillsUsed(plan.id, runner);
      if (!bumped) {
        // Plan races with another approval or with a manual end.
        // Surface as conflict so the caller can re-evaluate.
        throw PrescriptionServiceError.conflict(
          "plan_state_changed",
          "Recurring plan state changed while approving the refill.",
        );
      }
      const planEnded = bumped.status === "ended";

      // Outbox.
      await this.outbox.appendEvent(
        {
          eventType: "refill.approved",
          aggregateType: "refill_request",
          aggregateId: sent.id,
          tenantId: prescription.professionalTenantId,
          payload: {
            refillRequestId: sent.id,
            recurringPlanId: plan.id,
            prescriptionId: prescription.id,
            prescriptionItemId: plan.prescriptionItemId,
            patientId: plan.patientId,
            doctorUserId: actor.userId,
            decidedByMembershipId: actor.membershipId,
            pharmacyTenantId,
            pharmacyInboxItemId: inboxItemId,
            securedArtifactId,
            planRefillsUsed: bumped.refillsUsed,
            planRefillsRemaining:
              bumped.totalAllowedRefills - bumped.refillsUsed,
          },
        },
        runner,
      );
      await this.outbox.appendEvent(
        {
          eventType: "refill.sent_to_pharmacy",
          aggregateType: "refill_request",
          aggregateId: sent.id,
          tenantId: prescription.professionalTenantId,
          payload: {
            refillRequestId: sent.id,
            recurringPlanId: plan.id,
            prescriptionId: prescription.id,
            patientId: plan.patientId,
            pharmacyTenantId,
            pharmacyInboxItemId: inboxItemId,
          },
        },
        runner,
      );
      if (planEnded) {
        await this.outbox.appendEvent(
          {
            eventType: "recurring_plan.ended",
            aggregateType: "recurring_plan",
            aggregateId: bumped.id,
            tenantId: prescription.professionalTenantId,
            payload: {
              recurringPlanId: bumped.id,
              prescriptionId: prescription.id,
              patientId: plan.patientId,
              newStatus: "ended",
              previousStatuses: ["active"],
              reason: "refills_cap_reached",
              actedByMembershipId: actor.membershipId,
              actedByUserId: actor.userId,
            },
          },
          runner,
        );
      }

      // Audit. Inside the same tx + propagateErrors so a failed audit
      // row rolls back the approval, the inbox routing, and the
      // refills_used bump together.
      await this.auditFn(
        {
          actorUserId: actor.userId,
          tenantId: actor.tenantId,
          patientId: plan.patientId,
          action: "update",
          resourceType: "RefillRequest",
          resourceId: sent.id,
          purpose: "refill.approved",
          outcome: "success",
          ipAddress: actor.ipAddress,
          userAgent: actor.userAgent,
          prescriptionId: prescription.id,
          actorTenantId: actor.tenantId,
          actorRole: actor.role,
          metadata: {
            refillRequestId: sent.id,
            recurringPlanId: plan.id,
            prescriptionItemId: plan.prescriptionItemId,
            pharmacyTenantId,
            pharmacyInboxItemId: inboxItemId,
            actorMembershipId: actor.membershipId,
            planRefillsUsed: bumped.refillsUsed,
            planRefillsRemaining:
              bumped.totalAllowedRefills - bumped.refillsUsed,
            planEndedNow: planEnded,
            triggeredBy: sent.triggeredBy,
          },
        },
        { runner, propagateErrors: true },
      );

      return {
        request: sent,
        plan: bumped,
        pharmacyInboxItemId: inboxItemId,
        pharmacyTenantId,
        securedArtifactId,
        securedRefillMinted: securedArtifactId != null,
      };
    });
  }

  // -------------------------------------------------------------
  // REJECT
  // -------------------------------------------------------------

  async rejectRequest(
    actor: PrescriptionActor,
    requestId: string,
    body: RejectRefillBody,
  ): Promise<RejectedRefillResult> {
    this.requirePrescriberActor(actor);
    if (!isUuid(requestId)) {
      throw PrescriptionServiceError.badRequest(
        "invalid_request_id",
        "Refill request id must be a UUID.",
      );
    }
    if (!body.reason || body.reason.trim().length === 0) {
      throw PrescriptionServiceError.badRequest(
        "missing_rejection_reason",
        "A rejection reason is required.",
      );
    }

    const request = await this.requestRepo.findById(requestId);
    if (!request) {
      throw PrescriptionServiceError.notFound(
        "refill_request_not_found",
        "Refill request does not exist.",
      );
    }
    if (request.status !== "pending_doctor_approval") {
      throw PrescriptionServiceError.conflict(
        "invalid_request_status",
        `Cannot reject: request is in status "${request.status}".`,
        { currentStatus: request.status },
      );
    }

    const plan = await this.planRepo.findById(request.recurringPlanId);
    if (!plan) {
      throw PrescriptionServiceError.notFound(
        "plan_not_found",
        "Recurring plan does not exist.",
      );
    }
    const prescription = await this.prescriptionRepo.findById(
      plan.prescriptionId,
    );
    if (!prescription || prescription.professionalTenantId !== actor.tenantId) {
      throw PrescriptionServiceError.notFound(
        "refill_request_not_found",
        "Refill request does not exist.",
      );
    }
    this.requireMatchingProfession(prescription, actor);

    return await this.txRunner(async (runner) => {
      const rejected = await this.requestRepo.markRejected(
        {
          requestId: request.id,
          doctorUserId: actor.userId,
          reason: body.reason,
          membershipId: actor.membershipId,
        },
        runner,
      );
      if (!rejected) {
        const fresh = await this.requestRepo.findById(request.id, runner);
        throw PrescriptionServiceError.conflict(
          "invalid_request_status",
          `Cannot reject: request transitioned to "${fresh?.status ?? "unknown"}".`,
          { currentStatus: fresh?.status ?? "unknown" },
        );
      }

      await this.outbox.appendEvent(
        {
          eventType: "refill.rejected",
          aggregateType: "refill_request",
          aggregateId: rejected.id,
          tenantId: prescription.professionalTenantId,
          payload: {
            refillRequestId: rejected.id,
            recurringPlanId: plan.id,
            prescriptionId: prescription.id,
            patientId: plan.patientId,
            doctorUserId: actor.userId,
            decidedByMembershipId: actor.membershipId,
            reason: body.reason,
          },
        },
        runner,
      );

      await this.auditFn(
        {
          actorUserId: actor.userId,
          tenantId: actor.tenantId,
          patientId: plan.patientId,
          action: "update",
          resourceType: "RefillRequest",
          resourceId: rejected.id,
          purpose: "refill.rejected",
          outcome: "success",
          ipAddress: actor.ipAddress,
          userAgent: actor.userAgent,
          prescriptionId: prescription.id,
          actorTenantId: actor.tenantId,
          actorRole: actor.role,
          metadata: {
            refillRequestId: rejected.id,
            recurringPlanId: plan.id,
            prescriptionItemId: plan.prescriptionItemId,
            actorMembershipId: actor.membershipId,
            reason: body.reason,
            triggeredBy: rejected.triggeredBy,
          },
        },
        { runner, propagateErrors: true },
      );

      return { request: rejected, plan };
    });
  }

  // -------------------------------------------------------------
  // Helpers
  // -------------------------------------------------------------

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
        "role_cannot_decide_refill",
        "Only doctors and veterinarians may decide refill requests.",
        { role: actor.role },
      );
    }
  }

  private requireMatchingProfession(
    prescription: Prescription,
    actor: PrescriptionActor,
  ): void {
    if (prescription.animalId != null && actor.role !== "veterinarian") {
      throw PrescriptionServiceError.forbidden(
        "vet_required_for_animal",
        "Only a veterinarian may decide refill requests for an animal prescription.",
      );
    }
    if (prescription.animalId == null && actor.role !== "doctor") {
      throw PrescriptionServiceError.forbidden(
        "doctor_required_for_human",
        "Only a doctor may decide refill requests for a human prescription.",
      );
    }
  }

  private async resolvePharmacyTenantId(
    bodyOverride: string | null,
    request: RefillRequest,
    patientId: string,
  ): Promise<string> {
    if (bodyOverride && isUuid(bodyOverride)) return bodyOverride;
    if (request.pharmacyTenantId) return request.pharmacyTenantId;

    const preferred = await this.userPrefsRepo.findPreferredPharmacyTenantId(
      patientId,
    );
    if (preferred) return preferred;

    throw PrescriptionServiceError.badRequest(
      "missing_pharmacy_tenant_id",
      "No pharmacy could be resolved: provide pharmacyTenantId, set one on the refill request, or configure the patient's preferred pharmacy.",
    );
  }
}
