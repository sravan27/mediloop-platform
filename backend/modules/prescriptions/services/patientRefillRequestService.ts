/**
 * Patient-initiated refill request — shared by refill-requests and
 * recurring-plans routes. Does not approve, route to pharmacy, or
 * create orders.
 */

import { OutboxRepository } from "../../shared/events/outboxRepository.ts";
import {
  withTransaction,
  type QueryRunner,
} from "../../../shared/services/transaction.ts";
import {
  prescriptionRepository,
  PrescriptionRepository,
  recurringPlanRepository,
  RecurringPlanRepository,
  refillRequestRepository,
  RefillRequestRepository,
} from "../repositories/index.ts";
import { PrescriptionServiceError } from "./errors.ts";
import type { PrescriptionActor } from "./prescriptionService.ts";
import type { RefillRequest } from "../types/index.ts";

export interface CreatePatientRefillRequestInput {
  recurringPlanId: string;
  pharmacyTenantId?: string | null;
}

export class PatientRefillRequestService {
  constructor(
    private readonly planRepo: RecurringPlanRepository = recurringPlanRepository,
    private readonly requestRepo: RefillRequestRepository = refillRequestRepository,
    private readonly prescriptionRepo: PrescriptionRepository = prescriptionRepository,
    private readonly outbox: OutboxRepository = new OutboxRepository(),
    private readonly txRunner: typeof withTransaction = withTransaction,
  ) {}

  async create(
    actor: PrescriptionActor,
    input: CreatePatientRefillRequestInput,
  ): Promise<RefillRequest> {
    if (actor.role.toLowerCase() !== "patient") {
      throw PrescriptionServiceError.forbidden(
        "patient_only",
        "Only patients can request a refill through this action.",
      );
    }

    const plan = await this.planRepo.findById(input.recurringPlanId);
    if (!plan || plan.patientId !== actor.userId) {
      throw PrescriptionServiceError.notFound(
        "plan_not_found",
        "Recurring plan does not exist.",
      );
    }
    if (plan.status !== "active") {
      throw PrescriptionServiceError.conflict(
        "plan_not_active",
        `Cannot request a refill: plan is in status "${plan.status}".`,
        { currentStatus: plan.status },
      );
    }
    if (plan.refillsUsed >= plan.totalAllowedRefills) {
      throw PrescriptionServiceError.conflict(
        "plan_refills_exhausted",
        "All refills on this plan have already been used.",
      );
    }

    const existingOpen = await this.requestRepo.findOpenForPlan(plan.id);
    if (existingOpen) {
      throw PrescriptionServiceError.conflict(
        "open_request_exists",
        "An open refill request already exists for this plan.",
        { existingRequestId: existingOpen.id, status: existingOpen.status },
      );
    }

    const prescription = await this.prescriptionRepo.findById(
      plan.prescriptionId,
    );
    if (!prescription) {
      throw PrescriptionServiceError.notFound(
        "prescription_not_found",
        "Underlying prescription could not be located.",
      );
    }

    const pharmacyTenantId = input.pharmacyTenantId ?? null;

    return await this.txRunner(async (runner: QueryRunner) => {
      const row = await this.requestRepo.create(
        {
          recurringPlanId: plan.id,
          prescriptionItemId: plan.prescriptionItemId,
          patientId: plan.patientId,
          triggeredBy: "patient",
          pharmacyTenantId,
        },
        runner,
      );
      await this.outbox.appendEvent(
        {
          eventType: "refill.request_created",
          aggregateType: "refill_request",
          aggregateId: row.id,
          tenantId: prescription.professionalTenantId,
          payload: {
            refillRequestId: row.id,
            recurringPlanId: plan.id,
            prescriptionId: prescription.id,
            prescriptionItemId: plan.prescriptionItemId,
            patientId: plan.patientId,
            animalId: prescription.animalId,
            prescriberUserId: prescription.prescriberUserId,
            prescriberType: prescription.prescriberType,
            professionalTenantId: prescription.professionalTenantId,
            cycleType: plan.cycleType,
            triggeredBy: "patient",
            pharmacyTenantId,
            planRefillsRemaining: plan.totalAllowedRefills - plan.refillsUsed,
          },
        },
        runner,
      );
      return row;
    });
  }
}

export const patientRefillRequestService = new PatientRefillRequestService();
