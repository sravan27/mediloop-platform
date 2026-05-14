/**
 * Phase C — DoseConfirmationService (PR 9 scaffold).
 *
 * Minimal patient-side write + tenant-/patient-scoped read for
 * `dose_confirmations`. Deliberately scope-limited:
 *
 *   - NO contribution to `adherence_score` yet (the engine reads
 *     `dose_confirmations` only when `dose_confirmation_score`
 *     becomes part of `componentsPresent` — Phase B leaves that
 *     deactivated, see adherenceScoreCalculator).
 *   - NO outbox emission. Phase C+ will add an analytics-only event
 *     once we know what downstream consumers want.
 *   - NO clinical_audit_logs row — these are patient wellness
 *     entries, not clinical decisions. Audit lives implicitly in
 *     the row's `patient_id` + `created_at` + `source`.
 *   - NO severe-risk trigger from `skipped` / `side_effect` /
 *     `ran_out`. Phase C-late will revisit that once we tune false
 *     positives against real patient signal.
 *
 * Visibility / privacy
 * --------------------
 *   - Patient: can write only for plans where they are the subject;
 *     can list only those.
 *   - Doctor / vet: can list (read-only) when the plan's
 *     prescription is in their active prescribing tenant.
 *   - Pharmacist / delivery / other roles: never — the route
 *     guard rejects them before this service is reached.
 *   - All visibility misses return `plan_not_found` (404) instead
 *     of 403 to avoid existence-leak fingerprinting.
 *
 * `note` is opt-in PII. The repository truncates at 280 chars; we
 * additionally reject explicitly-empty notes here so the wire shape
 * stays consistent ("omit OR send `null`" — never "send `\"\"`").
 */

import { PrescriptionServiceError } from "../../prescriptions/services/errors.ts";
import { prescriptionRepository } from "../../prescriptions/repositories/prescriptionRepository.ts";
import { recurringPlanRepository } from "../../prescriptions/repositories/recurringPlanRepository.ts";
import { doseConfirmationRepository } from "../repositories/doseConfirmationRepository.ts";
import type {
  CreateDoseConfirmationBody,
  DoseConfirmation,
  DoseConfirmationActionWire,
} from "../types/index.ts";
import type {
  Prescription,
  RecurringPrescriptionPlan,
} from "../../prescriptions/types/index.ts";

/** Wire-allowed actions. `no_response` is deliberately excluded —
 *  that value is reserved for a future Phase-C cron sweep. */
const ALLOWED_ACTIONS: readonly DoseConfirmationActionWire[] = [
  "taken",
  "skipped",
  "snoozed",
  "side_effect",
  "paused_by_doctor",
  "ran_out",
  "other",
];

const UUID_RE =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

export interface DoseConfirmationActor {
  userId: string;
  role: string;
  tenantId: string;
}

export interface DoseConfirmationServiceDeps {
  planRepo?: typeof recurringPlanRepository;
  rxRepo?: typeof prescriptionRepository;
  doseRepo?: typeof doseConfirmationRepository;
  /** Override `Date.now()` for deterministic tests. */
  now?: () => Date;
}

export class DoseConfirmationService {
  private readonly planRepo: typeof recurringPlanRepository;
  private readonly rxRepo: typeof prescriptionRepository;
  private readonly doseRepo: typeof doseConfirmationRepository;
  private readonly now: () => Date;

  constructor(deps: DoseConfirmationServiceDeps = {}) {
    this.planRepo = deps.planRepo ?? recurringPlanRepository;
    this.rxRepo = deps.rxRepo ?? prescriptionRepository;
    this.doseRepo = deps.doseRepo ?? doseConfirmationRepository;
    this.now = deps.now ?? (() => new Date());
  }

  // ------------------------------------------------------------------
  // Visibility helpers
  // ------------------------------------------------------------------

  private notFound(): never {
    throw PrescriptionServiceError.notFound(
      "plan_not_found",
      "Recurring plan does not exist.",
    );
  }

  /**
   * Load the plan + prescription and verify the actor can see it.
   * Patients must be the plan owner. Doctors/vets must share the
   * prescribing tenant. Superadmin always passes.
   *
   * Wrong-actor cases all collapse to `plan_not_found` so a probe
   * can't distinguish "doesn't exist" from "not yours".
   */
  private async resolvePlanForActor(
    actor: DoseConfirmationActor,
    planId: string,
  ): Promise<{ plan: RecurringPrescriptionPlan; prescription: Prescription }> {
    if (!UUID_RE.test(planId)) this.notFound();
    const plan = await this.planRepo.findById(planId);
    if (!plan) this.notFound();
    const prescription = await this.rxRepo.findById(plan.prescriptionId);
    if (!prescription) this.notFound();

    const role = actor.role.toLowerCase();
    if (role === "patient") {
      if (plan.patientId !== actor.userId) this.notFound();
    } else if (role === "doctor" || role === "veterinarian") {
      if (prescription.professionalTenantId !== actor.tenantId) {
        this.notFound();
      }
    } else if (role !== "superadmin") {
      this.notFound();
    }
    return { plan, prescription };
  }

  // ------------------------------------------------------------------
  // create — patient-only
  // ------------------------------------------------------------------

  async create(
    actor: DoseConfirmationActor,
    body: CreateDoseConfirmationBody,
  ): Promise<DoseConfirmation> {
    const role = actor.role.toLowerCase();
    if (role !== "patient") {
      throw PrescriptionServiceError.forbidden(
        "role_cannot_log_dose",
        "Only patients can log a dose confirmation.",
        { role: actor.role },
      );
    }
    if (!body || typeof body !== "object") {
      throw PrescriptionServiceError.badRequest(
        "invalid_body",
        "Request body must be a JSON object.",
      );
    }
    if (!body.recurringPlanId) {
      throw PrescriptionServiceError.badRequest(
        "missing_plan_id",
        "recurringPlanId is required.",
      );
    }
    if (!ALLOWED_ACTIONS.includes(body.action as DoseConfirmationActionWire)) {
      throw PrescriptionServiceError.badRequest(
        "invalid_action",
        "action must be one of taken | skipped | snoozed | side_effect | paused_by_doctor | ran_out | other.",
      );
    }
    if (body.note !== undefined && body.note !== null) {
      if (typeof body.note !== "string") {
        throw PrescriptionServiceError.badRequest(
          "invalid_note",
          "note must be a string when provided.",
        );
      }
      if (body.note.trim().length === 0) {
        throw PrescriptionServiceError.badRequest(
          "invalid_note",
          "note must not be empty — omit it or send null instead.",
        );
      }
    }
    if (body.scheduledAt && !isIsoTimestamp(body.scheduledAt)) {
      throw PrescriptionServiceError.badRequest(
        "invalid_scheduled_at",
        "scheduledAt must be an ISO-8601 timestamp.",
      );
    }
    if (body.confirmedAt && !isIsoTimestamp(body.confirmedAt)) {
      throw PrescriptionServiceError.badRequest(
        "invalid_confirmed_at",
        "confirmedAt must be an ISO-8601 timestamp.",
      );
    }

    // Visibility check — collapses cross-patient writes to 404
    // (`plan_not_found`) so a probe can't distinguish "not yours"
    // from "doesn't exist".
    const { plan, prescription } = await this.resolvePlanForActor(
      actor,
      body.recurringPlanId,
    );

    // We deliberately accept dose confirmations against any plan
    // status (active / paused / ended / cancelled). Phase C scoring
    // ignores entries against non-active plans anyway, and we
    // don't want to silently drop a patient's "I still took it" log.

    const confirmedAtIso = body.confirmedAt ?? this.now().toISOString();
    const scheduledAtIso = body.scheduledAt ?? null;

    // No outbox. No audit. Single insert.
    return await this.doseRepo.create({
      recurringPlanId: plan.id,
      prescriptionItemId: plan.prescriptionItemId,
      patientId: plan.patientId,
      animalId: prescription.animalId ?? null,
      scheduledAt: scheduledAtIso,
      confirmedAt: confirmedAtIso,
      action: body.action,
      note: body.note ?? null,
      source: "patient_app",
    });
  }

  // ------------------------------------------------------------------
  // listForPlan — patient + same-tenant prescriber + superadmin
  // ------------------------------------------------------------------

  async listForPlan(
    actor: DoseConfirmationActor,
    planId: string,
    options: { limit?: number } = {},
  ): Promise<DoseConfirmation[]> {
    const role = actor.role.toLowerCase();
    if (
      role !== "patient" && role !== "doctor" && role !== "veterinarian" &&
      role !== "superadmin"
    ) {
      // Pharmacist / delivery_provider / etc. never see this surface.
      throw PrescriptionServiceError.notFound(
        "plan_not_found",
        "Recurring plan does not exist.",
      );
    }
    await this.resolvePlanForActor(actor, planId);
    return await this.doseRepo.listForPlan(planId, options);
  }
}

function isIsoTimestamp(s: string): boolean {
  // Cheap surface check — server-side `::timestamptz` cast is the
  // ultimate validator. We just reject obviously wrong shapes so
  // the route returns a clean 400 instead of a cryptic 500.
  if (typeof s !== "string") return false;
  const d = Date.parse(s);
  return Number.isFinite(d);
}

let serviceInstance: DoseConfirmationService | null = null;
export function defaultDoseConfirmationService(): DoseConfirmationService {
  if (!serviceInstance) serviceInstance = new DoseConfirmationService();
  return serviceInstance;
}
