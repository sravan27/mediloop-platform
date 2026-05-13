/**
 * Phase 2 PR 1 — Prescription drafting service.
 * Phase 2 PR 3 — outbox hardening: createDraft is now transactional.
 *
 * Composes `PrescriptionRepository` with the domain-event outbox and the
 * `clinical_audit_logs` writer so all three side-effects fan out from a
 * single transactional boundary.
 *
 * Scope intentionally limited to the *drafting* flow:
 *   - createDraft         → POST /api/prescriptions
 *   - addItem             → POST /api/prescriptions/:id/items
 *   - updateDraft         → PATCH /api/prescriptions/:id
 *
 * The pharmacy / payment / delivery / refill flows are explicitly out of
 * scope (later PRs in Phase 2).
 *
 * ## Attribution (Option C)
 * Every mutating method requires a `PrescriptionActor` carrying both
 * `tenantId` and `membershipId`, sourced from `ctx.state.activeContext` —
 * the route layer is responsible for that extraction. The service refuses
 * to write a row without both. This is enforced *here* (defence in depth)
 * even though `activeContextMiddleware` already returns 403 if either
 * value is missing.
 *
 * ## Event semantics
 * Only the initial draft creation emits a domain event
 * (`prescription.draft_created`). Item additions and PATCH-style draft
 * updates write audit-log rows but do *not* emit a separate outbox event —
 * the next interesting business signal is `prescription.validated`, which
 * is the concern of Phase 2 PR 2.
 *
 * ## Atomicity (PR 3)
 * `createDraft` opens a single `withTransaction` boundary and runs all
 * three writes — prescription INSERT, outbox INSERT, audit-log INSERT —
 * through the same shared client. If any one fails (e.g. the outbox
 * INSERT hits a constraint, the audit row violates an FK, or HAPI loses
 * the connection mid-sequence) the BEGIN is rolled back and no
 * prescription is observable. Audit-log writes use `propagateErrors:true`
 * inside the transaction so audit failures abort the whole commit too —
 * a prescription without its audit row is a compliance gap we won't
 * tolerate.
 *
 * `addItem` and `updateDraft` mutate a *single* row plus a single audit
 * entry; they currently use sequential writes (no surrounding tx).
 * Upgrading them is straightforward and tracked for follow-up.
 */

import type {
  AddPrescriptionItemInput,
  CountryCode,
  CreatePrescriptionDraftInput,
  PrescriberType,
  Prescription,
  PrescriptionItem,
  PrescriptionRecurrenceType,
  PrescriptionType,
  UpdatePrescriptionDraftPatch,
} from "../types/index.ts";
import { ALL_COUNTRY_CODES } from "../types/statuses.ts";
import { PrescriptionRepository } from "../repositories/prescriptionRepository.ts";
import { OutboxRepository } from "../../shared/events/outboxRepository.ts";
import { logFhirAuditEvent } from "../../fhir/fhir.audit.ts";
import {
  type QueryRunner,
  withTransaction,
} from "../../../shared/services/transaction.ts";
import { PrescriptionServiceError } from "./errors.ts";

/**
 * Same signature as `withTransaction` but injectable so unit tests can
 * pass a passthrough runner that doesn't open a real Postgres BEGIN.
 */
export type WithTransactionFn = <T>(
  fn: (runner: QueryRunner) => Promise<T>,
) => Promise<T>;

/**
 * Caller identity passed in from the route layer. The route resolves all
 * fields from `ctx.state.user` + `ctx.state.activeContext` so the service
 * never sees raw HTTP context.
 */
export interface PrescriptionActor {
  userId: string;
  /** JWT role; mapped to PrescriberType by the service. */
  role: string;
  /** From `ctx.state.activeContext.tenantId`. */
  tenantId: string;
  /** From `ctx.state.activeContext.membershipId`. */
  membershipId: string;
  /** Optional, used purely for audit-log enrichment. */
  ipAddress?: string;
  userAgent?: string;
  requestId?: string;
}

/**
 * Request body for `POST /api/prescriptions`. Only fields the route layer
 * accepts from the client; tenant / prescriber identity is *never* trusted
 * from the body.
 */
export interface CreateDraftBody {
  countryCode: CountryCode;
  patientId: string;
  animalId?: string | null;
  prescriptionType: PrescriptionType;
  recurrenceType: PrescriptionRecurrenceType;
  clinicalContext?: string | null;
}

const PRESCRIBER_ROLE_MAP: Record<string, PrescriberType> = {
  doctor: "doctor",
  veterinarian: "veterinarian",
  vet: "veterinarian",
  dentist: "dentist",
  midwife: "midwife",
};

const UUID_RE =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

function isUuid(v: unknown): v is string {
  return typeof v === "string" && UUID_RE.test(v.trim());
}

function isCountryCode(v: unknown): v is CountryCode {
  return typeof v === "string" &&
    (ALL_COUNTRY_CODES as readonly string[]).includes(v);
}

function rolePrescriberType(role: string): PrescriberType | null {
  return PRESCRIBER_ROLE_MAP[(role || "").toLowerCase()] ?? null;
}

/**
 * Statuses where the draft is still owned by the prescriber and may be
 * edited / have items added. Once a prescription moves past
 * `clinically_validated` (i.e. it has been signed or transmitted) it
 * becomes immutable to the drafting routes — later Phase 2 PRs add the
 * signing / submission flows on top.
 */
const EDITABLE_DRAFT_STATUSES = new Set([
  "draft",
  "clinically_validated",
]);

export class PrescriptionService {
  constructor(
    private readonly repo: PrescriptionRepository = new PrescriptionRepository(),
    private readonly outbox: OutboxRepository = new OutboxRepository(),
    private readonly auditFn: typeof logFhirAuditEvent = logFhirAuditEvent,
    private readonly txRunner: WithTransactionFn = withTransaction,
  ) {}

  // ---------------------------------------------------------------------------
  // createDraft — POST /api/prescriptions
  // ---------------------------------------------------------------------------

  async createDraft(
    actor: PrescriptionActor,
    body: CreateDraftBody,
  ): Promise<Prescription> {
    this.requireActor(actor);

    const prescriberType = rolePrescriberType(actor.role);
    if (!prescriberType) {
      throw PrescriptionServiceError.forbidden(
        "role_cannot_prescribe",
        "Your role is not allowed to create prescriptions.",
        { role: actor.role },
      );
    }

    if (!isCountryCode(body.countryCode)) {
      throw PrescriptionServiceError.badRequest(
        "invalid_country_code",
        "countryCode must be one of: " + ALL_COUNTRY_CODES.join(", "),
      );
    }
    if (!isUuid(body.patientId)) {
      throw PrescriptionServiceError.badRequest(
        "invalid_patient_id",
        "patientId must be a UUID.",
      );
    }
    if (body.animalId != null && !isUuid(body.animalId)) {
      throw PrescriptionServiceError.badRequest(
        "invalid_animal_id",
        "animalId must be a UUID when provided.",
      );
    }
    if (prescriberType === "veterinarian" && !body.animalId) {
      throw PrescriptionServiceError.badRequest(
        "vet_requires_animal",
        "Veterinarian prescriptions must reference an animalId.",
      );
    }
    if (prescriberType !== "veterinarian" && body.animalId) {
      throw PrescriptionServiceError.badRequest(
        "non_vet_with_animal",
        "Only veterinarian prescriptions may reference an animalId.",
      );
    }
    if (body.prescriptionType !== "normal" && body.prescriptionType !== "secure") {
      throw PrescriptionServiceError.badRequest(
        "invalid_prescription_type",
        "prescriptionType must be 'normal' or 'secure'.",
      );
    }
    if (
      body.recurrenceType !== "one_off" &&
      body.recurrenceType !== "recurring"
    ) {
      throw PrescriptionServiceError.badRequest(
        "invalid_recurrence_type",
        "recurrenceType must be 'one_off' or 'recurring'.",
      );
    }
    if (
      body.clinicalContext != null &&
      typeof body.clinicalContext !== "string"
    ) {
      throw PrescriptionServiceError.badRequest(
        "invalid_clinical_context",
        "clinicalContext must be a string when provided.",
      );
    }

    const draftInput: CreatePrescriptionDraftInput = {
      countryCode: body.countryCode,
      patientId: body.patientId,
      animalId: body.animalId ?? null,
      prescriberUserId: actor.userId,
      professionalTenantId: actor.tenantId,
      createdByMembershipId: actor.membershipId,
      prescriberType,
      prescriptionType: body.prescriptionType,
      recurrenceType: body.recurrenceType,
      clinicalContext: body.clinicalContext ?? null,
    };

    // PR 3 hardening: prescription + outbox + audit are committed together
    // or not at all. Any thrown error inside the callback triggers ROLLBACK.
    return await this.txRunner(async (runner) => {
      const rx = await this.repo.createDraft(draftInput, runner);

      await this.outbox.appendEvent(
        {
          eventType: "prescription.draft_created",
          aggregateType: "prescription",
          aggregateId: rx.id,
          tenantId: rx.professionalTenantId,
          payload: {
            countryCode: rx.countryCode,
            patientId: rx.patientId,
            animalId: rx.animalId,
            prescriberUserId: rx.prescriberUserId,
            prescriberType: rx.prescriberType,
            prescriptionType: rx.prescriptionType,
            recurrenceType: rx.recurrenceType,
          },
          metadata: {
            membershipId: actor.membershipId,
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
          patientId: rx.patientId,
          action: "create",
          resourceType: "Prescription",
          resourceId: rx.id,
          purpose: "prescription.draft_created",
          outcome: "success",
          ipAddress: actor.ipAddress,
          userAgent: actor.userAgent,
          prescriptionId: rx.id,
          actorTenantId: actor.tenantId,
          actorRole: actor.role,
          metadata: {
            membershipId: actor.membershipId,
            prescriberType: rx.prescriberType,
            prescriptionType: rx.prescriptionType,
          },
        },
        // Inside the tx: failures bubble up so the whole commit aborts.
        { runner, propagateErrors: true },
      );

      return rx;
    });
  }

  // ---------------------------------------------------------------------------
  // addItem — POST /api/prescriptions/:id/items
  // ---------------------------------------------------------------------------

  async addItem(
    actor: PrescriptionActor,
    prescriptionId: string,
    body: Omit<AddPrescriptionItemInput, "prescriptionId">,
  ): Promise<PrescriptionItem> {
    this.requireActor(actor);

    if (!isUuid(prescriptionId)) {
      throw PrescriptionServiceError.badRequest(
        "invalid_prescription_id",
        "Prescription id must be a UUID.",
      );
    }

    const rx = await this.repo.findById(prescriptionId);
    if (!rx) {
      throw PrescriptionServiceError.notFound(
        "prescription_not_found",
        "Prescription does not exist.",
      );
    }

    this.assertOwnedByActor(rx, actor);
    this.assertEditableDraft(rx);

    this.assertItemBodyShape(body);

    const item = await this.repo.addItem({
      prescriptionId,
      medicationCode: body.medicationCode,
      medicationCodeSystem: body.medicationCodeSystem,
      medicationName: body.medicationName,
      activeSubstance: body.activeSubstance ?? null,
      dosageForm: body.dosageForm ?? null,
      strength: body.strength ?? null,
      prescribedQuantity: body.prescribedQuantity,
      unit: body.unit,
      boxSize: body.boxSize ?? null,
      doseAmount: body.doseAmount ?? null,
      doseUnit: body.doseUnit ?? null,
      frequencyPerDay: body.frequencyPerDay ?? null,
      durationDays: body.durationDays ?? null,
      route: body.route ?? null,
      substitutionAllowed: body.substitutionAllowed,
      genericGroupCode: body.genericGroupCode ?? null,
      isControlledOrSecured: body.isControlledOrSecured,
      instructions: body.instructions ?? null,
    });

    await this.auditFn({
      actorUserId: actor.userId,
      tenantId: actor.tenantId,
      patientId: rx.patientId,
      action: "update",
      resourceType: "Prescription",
      resourceId: prescriptionId,
      purpose: "prescription.draft_item_added",
      outcome: "success",
      ipAddress: actor.ipAddress,
      userAgent: actor.userAgent,
      prescriptionId,
      actorTenantId: actor.tenantId,
      actorRole: actor.role,
      metadata: {
        membershipId: actor.membershipId,
        itemId: item.id,
        medicationCode: item.medicationCode,
        medicationCodeSystem: item.medicationCodeSystem,
      },
    });

    return item;
  }

  // ---------------------------------------------------------------------------
  // updateDraft — PATCH /api/prescriptions/:id
  // ---------------------------------------------------------------------------

  async updateDraft(
    actor: PrescriptionActor,
    prescriptionId: string,
    patch: Partial<{
      clinicalContext: string | null;
      expiresAt: string | null;
      prescriptionType: PrescriptionType;
      recurrenceType: PrescriptionRecurrenceType;
      cancellationReason: string | null;
    }>,
  ): Promise<Prescription> {
    this.requireActor(actor);

    if (!isUuid(prescriptionId)) {
      throw PrescriptionServiceError.badRequest(
        "invalid_prescription_id",
        "Prescription id must be a UUID.",
      );
    }

    const rx = await this.repo.findById(prescriptionId);
    if (!rx) {
      throw PrescriptionServiceError.notFound(
        "prescription_not_found",
        "Prescription does not exist.",
      );
    }

    this.assertOwnedByActor(rx, actor);
    this.assertEditableDraft(rx);
    this.assertPatchBodyShape(patch);

    const sqlPatch: UpdatePrescriptionDraftPatch = {};

    if (patch.clinicalContext !== undefined) {
      sqlPatch.clinicalContext = patch.clinicalContext;
    }
    if (patch.expiresAt !== undefined) {
      sqlPatch.expiresAt = patch.expiresAt;
    }
    if (patch.prescriptionType !== undefined) {
      sqlPatch.prescriptionType = patch.prescriptionType;
    }
    if (patch.recurrenceType !== undefined) {
      sqlPatch.recurrenceType = patch.recurrenceType;
    }
    // A cancellation patch is special: it transitions the row to
    // `cancelled` and stamps `cancelled_at`. We allow it from the drafting
    // route because the prescriber may want to discard an in-progress draft.
    if (patch.cancellationReason !== undefined) {
      sqlPatch.cancellationReason = patch.cancellationReason;
      sqlPatch.cancelledAt = new Date().toISOString();
      sqlPatch.status = "cancelled";
    }

    const updated = await this.repo.updateDraft(prescriptionId, sqlPatch);
    if (!updated) {
      // Defensive — we just fetched the row, but the DB could have evicted it
      // between calls (e.g. a parallel admin delete). Treat as 404.
      throw PrescriptionServiceError.notFound(
        "prescription_not_found",
        "Prescription disappeared between read and write.",
      );
    }

    await this.auditFn({
      actorUserId: actor.userId,
      tenantId: actor.tenantId,
      patientId: updated.patientId,
      action: "update",
      resourceType: "Prescription",
      resourceId: prescriptionId,
      purpose: sqlPatch.status === "cancelled"
        ? "prescription.draft_cancelled"
        : "prescription.draft_updated",
      outcome: "success",
      ipAddress: actor.ipAddress,
      userAgent: actor.userAgent,
      prescriptionId,
      actorTenantId: actor.tenantId,
      actorRole: actor.role,
      metadata: {
        membershipId: actor.membershipId,
        patchedFields: Object.keys(sqlPatch),
      },
    });

    return updated;
  }

  // ---------------------------------------------------------------------------
  // Guards
  // ---------------------------------------------------------------------------

  private requireActor(actor: PrescriptionActor): void {
    if (!actor || !actor.userId || !actor.tenantId || !actor.membershipId) {
      throw PrescriptionServiceError.forbidden(
        "missing_active_context",
        "Active tenant + membership are required.",
      );
    }
  }

  private assertOwnedByActor(
    rx: Prescription,
    actor: PrescriptionActor,
  ): void {
    if (rx.professionalTenantId !== actor.tenantId) {
      throw PrescriptionServiceError.forbidden(
        "tenant_mismatch",
        "Prescription belongs to a different tenant than the active context.",
      );
    }
    if (rx.prescriberUserId !== actor.userId) {
      throw PrescriptionServiceError.forbidden(
        "not_prescriber",
        "Only the originating prescriber may edit a draft prescription.",
      );
    }
  }

  private assertEditableDraft(rx: Prescription): void {
    if (!EDITABLE_DRAFT_STATUSES.has(rx.status)) {
      throw PrescriptionServiceError.conflict(
        "prescription_not_editable",
        `Prescription is in status "${rx.status}" and cannot be edited via the drafting routes.`,
        { currentStatus: rx.status },
      );
    }
  }

  private assertItemBodyShape(
    body: Omit<AddPrescriptionItemInput, "prescriptionId">,
  ): void {
    if (!body || typeof body !== "object") {
      throw PrescriptionServiceError.badRequest(
        "invalid_body",
        "Request body must be a JSON object.",
      );
    }
    if (typeof body.medicationCode !== "string" || !body.medicationCode) {
      throw PrescriptionServiceError.badRequest(
        "invalid_medication_code",
        "medicationCode is required.",
      );
    }
    if (
      typeof body.medicationCodeSystem !== "string" ||
      !body.medicationCodeSystem
    ) {
      throw PrescriptionServiceError.badRequest(
        "invalid_medication_code_system",
        "medicationCodeSystem is required.",
      );
    }
    if (typeof body.medicationName !== "string" || !body.medicationName) {
      throw PrescriptionServiceError.badRequest(
        "invalid_medication_name",
        "medicationName is required.",
      );
    }
    if (
      typeof body.prescribedQuantity !== "number" ||
      !Number.isFinite(body.prescribedQuantity) ||
      body.prescribedQuantity <= 0
    ) {
      throw PrescriptionServiceError.badRequest(
        "invalid_prescribed_quantity",
        "prescribedQuantity must be a positive number.",
      );
    }
    if (typeof body.unit !== "string" || !body.unit) {
      throw PrescriptionServiceError.badRequest(
        "invalid_unit",
        "unit is required (e.g. 'tablet', 'ml').",
      );
    }
  }

  private assertPatchBodyShape(patch: unknown): void {
    if (!patch || typeof patch !== "object") {
      throw PrescriptionServiceError.badRequest(
        "invalid_body",
        "Request body must be a JSON object.",
      );
    }
    const p = patch as Record<string, unknown>;

    if (
      "prescriptionType" in p &&
      p.prescriptionType !== "normal" &&
      p.prescriptionType !== "secure"
    ) {
      throw PrescriptionServiceError.badRequest(
        "invalid_prescription_type",
        "prescriptionType must be 'normal' or 'secure'.",
      );
    }
    if (
      "recurrenceType" in p &&
      p.recurrenceType !== "one_off" &&
      p.recurrenceType !== "recurring"
    ) {
      throw PrescriptionServiceError.badRequest(
        "invalid_recurrence_type",
        "recurrenceType must be 'one_off' or 'recurring'.",
      );
    }
    if (
      "expiresAt" in p &&
      p.expiresAt !== null &&
      typeof p.expiresAt !== "string"
    ) {
      throw PrescriptionServiceError.badRequest(
        "invalid_expires_at",
        "expiresAt must be an ISO-8601 string or null.",
      );
    }
    if (
      "clinicalContext" in p &&
      p.clinicalContext !== null &&
      typeof p.clinicalContext !== "string"
    ) {
      throw PrescriptionServiceError.badRequest(
        "invalid_clinical_context",
        "clinicalContext must be a string or null.",
      );
    }
    if (
      "cancellationReason" in p &&
      p.cancellationReason !== null &&
      typeof p.cancellationReason !== "string"
    ) {
      throw PrescriptionServiceError.badRequest(
        "invalid_cancellation_reason",
        "cancellationReason must be a string or null.",
      );
    }
  }

}

/**
 * Default singleton used by the route layer. Tests instantiate
 * `PrescriptionService` directly with stubbed dependencies.
 */
export const prescriptionService = new PrescriptionService();
