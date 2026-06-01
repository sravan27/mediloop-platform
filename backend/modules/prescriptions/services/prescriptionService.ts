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
  PrescriptionStatus,
  PrescriptionType,
  UpdatePrescriptionDraftPatch,
  UpdatePrescriptionItemPatch,
} from "../types/index.ts";
import {
  ALL_COUNTRY_CODES,
  ALL_PRESCRIPTION_STATUSES,
} from "../types/statuses.ts";
import { PrescriptionRepository } from "../repositories/prescriptionRepository.ts";
import { PrescriptionSnapshotRepository } from "../repositories/prescriptionSnapshotRepository.ts";
import { OutboxRepository } from "../../shared/events/outboxRepository.ts";
import { logFhirAuditEvent } from "../../fhir/fhir.audit.ts";
import {
  type QueryRunner,
  withTransaction,
} from "../../../shared/services/transaction.ts";
import { PrescriptionServiceError } from "./errors.ts";
import { jurisdictionFromCountryCode } from "./jurisdictionHints.ts";
import { prescriberHasPatientAccess } from "./prescriberPatientAccess.ts";
import {
  buildScopeForActor,
  decodeListCursor,
  encodeListCursor,
  isVisibleToActor,
} from "./visibility.ts";
import {
  buildSignedSnapshot,
  hashSnapshot,
} from "./signedSnapshotBuilder.ts";
import { buildDocumentVerificationMetadata } from "../document/prescriptionDocumentVerification.ts";
import { loadPrescriberSigningAssets } from "../document/prescriberSigningAssets.ts";
import {
  mergeItemDosageFields,
  parseStructuredDosage,
} from "../dosage/structuredDosage.ts";
import {
  enrichPrescriptionWithPartyDisplay,
  enrichPrescriptionsWithPartyDisplay,
  type PrescriptionWithPartyDisplay,
} from "./prescriptionPartyDisplay.ts";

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
  /** Audit: how jurisdiction/country was chosen on the client (e.g. patient_address). */
  jurisdictionSource?: string | null;
}

/**
 * Query-string-derived parameters for `GET /api/prescriptions`. Every
 * field is optional and may arrive as a string (or `undefined`) from
 * the route layer; the service normalises and validates.
 */
export interface ListPrescriptionsQuery {
  /** Page size, 1..100. Default 20. */
  limit?: number | string | null;
  /** Opaque cursor returned by a previous list response. */
  cursor?: string | null;
  /** Filter by exact PrescriptionStatus. */
  status?: string | null;
  /** ISO timestamp lower bound on `created_at`. */
  createdAfter?: string | null;
  /** ISO timestamp upper bound on `created_at`. */
  createdBefore?: string | null;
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
    private readonly snapshotRepo: PrescriptionSnapshotRepository =
      new PrescriptionSnapshotRepository(),
    private readonly enrichPrescriptions: typeof enrichPrescriptionsWithPartyDisplay =
      enrichPrescriptionsWithPartyDisplay,
    private readonly enrichPrescription: typeof enrichPrescriptionWithPartyDisplay =
      enrichPrescriptionWithPartyDisplay,
    private readonly hasPatientAccess: typeof prescriberHasPatientAccess =
      prescriberHasPatientAccess,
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

    const canPrescribeForPatient = await this.hasPatientAccess(
      actor.userId,
      body.patientId,
      actor.tenantId,
    );
    if (!canPrescribeForPatient) {
      throw PrescriptionServiceError.forbidden(
        "patient_not_accessible",
        "You do not have permission to prescribe for this patient.",
        { patientId: body.patientId },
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
            jurisdiction: rx.jurisdiction ??
              jurisdictionFromCountryCode(rx.countryCode),
            jurisdictionSource: body.jurisdictionSource ?? null,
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
            selectedPatientId: rx.patientId,
            countryCode: rx.countryCode,
            jurisdiction: rx.jurisdiction ??
              jurisdictionFromCountryCode(rx.countryCode),
            jurisdictionSource: body.jurisdictionSource ?? "unspecified",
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

    const parsedStructured = body.structuredDosage != null
      ? parseStructuredDosage(body.structuredDosage)
      : { value: null, warnings: [], requiresManualReview: false };
    const merged = mergeItemDosageFields({
      structuredDosage: parsedStructured.value,
      doseAmount: body.doseAmount ?? null,
      doseUnit: body.doseUnit ?? null,
      frequencyPerDay: body.frequencyPerDay ?? null,
      durationDays: body.durationDays ?? null,
      route: body.route ?? null,
      instructions: body.instructions ?? null,
    });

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
      doseAmount: merged.legacy.doseAmount,
      doseUnit: merged.legacy.doseUnit,
      frequencyPerDay: merged.legacy.frequencyPerDay,
      durationDays: merged.legacy.durationDays,
      route: merged.legacy.route,
      substitutionAllowed: body.substitutionAllowed,
      genericGroupCode: body.genericGroupCode ?? null,
      isControlledOrSecured: body.isControlledOrSecured,
      instructions: merged.legacy.instructions,
      structuredDosage: merged.structuredDosage,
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
  // updateItem — PATCH /api/prescriptions/:prescriptionId/items/:itemId
  // ---------------------------------------------------------------------------

  async updateItem(
    actor: PrescriptionActor,
    prescriptionId: string,
    itemId: string,
    body: UpdatePrescriptionItemPatch,
  ): Promise<PrescriptionItem> {
    this.requireActor(actor);

    if (!isUuid(prescriptionId)) {
      throw PrescriptionServiceError.badRequest(
        "invalid_prescription_id",
        "Prescription id must be a UUID.",
      );
    }
    if (!isUuid(itemId)) {
      throw PrescriptionServiceError.badRequest(
        "invalid_item_id",
        "Item id must be a UUID.",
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

    const existing = await this.repo.findItemById(itemId);
    if (!existing || existing.prescriptionId !== prescriptionId) {
      throw PrescriptionServiceError.notFound(
        "prescription_item_not_found",
        "Prescription item does not exist on this prescription.",
      );
    }

    if (
      body.prescribedQuantity !== undefined &&
      (!Number.isFinite(body.prescribedQuantity) || body.prescribedQuantity <= 0)
    ) {
      throw PrescriptionServiceError.badRequest(
        "invalid_prescribed_quantity",
        "prescribedQuantity must be a positive number.",
      );
    }
    if (body.unit !== undefined && !body.unit.trim()) {
      throw PrescriptionServiceError.badRequest(
        "invalid_unit",
        "unit must be a non-empty string.",
      );
    }

    const parsedStructured = body.structuredDosage !== undefined
      ? parseStructuredDosage(body.structuredDosage)
      : null;
    const merged = mergeItemDosageFields({
      structuredDosage: parsedStructured?.value ?? existing.structuredDosage,
      doseAmount: body.doseAmount ?? existing.doseAmount,
      doseUnit: body.doseUnit ?? existing.doseUnit,
      frequencyPerDay: body.frequencyPerDay ?? existing.frequencyPerDay,
      durationDays: body.durationDays ?? existing.durationDays,
      route: body.route ?? existing.route,
      instructions: body.instructions !== undefined
        ? body.instructions
        : existing.instructions,
    });

    const patch: UpdatePrescriptionItemPatch = {};
    if (body.prescribedQuantity !== undefined) {
      patch.prescribedQuantity = body.prescribedQuantity;
    }
    if (body.unit !== undefined) {
      patch.unit = body.unit.trim();
    }
    if (body.instructions !== undefined) {
      patch.instructions = merged.legacy.instructions;
    }
    if (body.structuredDosage !== undefined) {
      patch.structuredDosage = merged.structuredDosage;
      patch.doseAmount = merged.legacy.doseAmount;
      patch.doseUnit = merged.legacy.doseUnit;
      patch.frequencyPerDay = merged.legacy.frequencyPerDay;
      patch.durationDays = merged.legacy.durationDays;
      patch.route = merged.legacy.route;
      if (body.instructions === undefined) {
        patch.instructions = merged.legacy.instructions;
      }
    }

    const updated = await this.repo.updateItem(itemId, prescriptionId, patch);
    if (!updated) {
      throw PrescriptionServiceError.notFound(
        "prescription_item_not_found",
        "Prescription item does not exist on this prescription.",
      );
    }

    await this.auditFn({
      actorUserId: actor.userId,
      tenantId: actor.tenantId,
      patientId: rx.patientId,
      action: "update",
      resourceType: "Prescription",
      resourceId: prescriptionId,
      purpose: "prescription.draft_item_updated",
      outcome: "success",
      ipAddress: actor.ipAddress,
      userAgent: actor.userAgent,
      prescriptionId,
      actorTenantId: actor.tenantId,
      actorRole: actor.role,
      metadata: {
        membershipId: actor.membershipId,
        itemId: updated.id,
        medicationCode: updated.medicationCode,
      },
    });

    return updated;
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
  // validate — POST /api/prescriptions/:id/validate (Phase 2 PR 2)
  // ---------------------------------------------------------------------------

  /**
   * Transition `draft` → `clinically_validated`.
   *
   * Rules:
   *   - Only the originating prescriber (same `prescriberUserId`,
   *     same `professionalTenantId`) may validate.
   *   - The prescription must currently be in `draft`.
   *   - The prescription must have at least one item — clinical
   *     validation of an empty prescription is nonsensical.
   *
   * Side-effects (all in one transaction):
   *   - prescription row flips status `draft → clinically_validated`.
   *   - `prescription.validated` event appended to the outbox.
   *   - Clinical audit log entry written.
   *
   * Returns the freshly-validated prescription. `clinically_validated`
   * is still patient-invisible (see `visibility.ts`), so pharmacy +
   * patient flows remain unaffected until `sign` is called.
   */
  async validate(
    actor: PrescriptionActor,
    prescriptionId: string,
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

    if (rolePrescriberType(actor.role) == null) {
      throw PrescriptionServiceError.forbidden(
        "role_cannot_prescribe",
        "Only prescriber roles may clinically validate prescriptions.",
        { role: actor.role },
      );
    }
    this.assertOwnedByActor(rx, actor);

    if (rx.status !== "draft") {
      throw PrescriptionServiceError.conflict(
        "invalid_status_transition",
        `Cannot clinically validate a prescription in status "${rx.status}". Required: draft.`,
        { currentStatus: rx.status, expectedStatus: "draft" },
      );
    }

    const items = await this.repo.listItems(prescriptionId);
    if (items.length === 0) {
      throw PrescriptionServiceError.conflict(
        "no_items_to_validate",
        "Cannot clinically validate a prescription with no items.",
      );
    }

    return await this.txRunner(async (runner) => {
      // Guarded transition: the WHERE status='draft' clause is what
      // makes two concurrent validations safe — only one wins.
      const updated = await this.repo.markValidated(prescriptionId, runner);
      if (!updated) {
        // Lost the race: somebody flipped status between our findById
        // and the UPDATE. Re-read to give the caller an accurate code.
        const current = await this.repo.findById(prescriptionId);
        throw PrescriptionServiceError.conflict(
          "concurrent_status_change",
          "Prescription status changed concurrently; please reload.",
          { currentStatus: current?.status ?? "unknown" },
        );
      }

      await this.outbox.appendEvent(
        {
          eventType: "prescription.validated",
          aggregateType: "prescription",
          aggregateId: updated.id,
          tenantId: updated.professionalTenantId,
          payload: {
            previousStatus: "draft",
            newStatus: "clinically_validated",
            itemCount: items.length,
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
          patientId: updated.patientId,
          action: "update",
          resourceType: "Prescription",
          resourceId: updated.id,
          purpose: "prescription.validated",
          outcome: "success",
          ipAddress: actor.ipAddress,
          userAgent: actor.userAgent,
          prescriptionId: updated.id,
          actorTenantId: actor.tenantId,
          actorRole: actor.role,
          metadata: {
            membershipId: actor.membershipId,
            previousStatus: "draft",
            newStatus: "clinically_validated",
            itemCount: items.length,
          },
        },
        { runner, propagateErrors: true },
      );

      return updated;
    });
  }

  // ---------------------------------------------------------------------------
  // sign — POST /api/prescriptions/:id/sign (Phase 2 PR 2)
  // ---------------------------------------------------------------------------

  /**
   * Transition `clinically_validated` → `signed`. Once a prescription
   * is signed it crosses the legal threshold: pharmacy can act on it,
   * the patient can see it, and the FHIR mirror will flip the
   * `MedicationRequest` status to `active`.
   *
   * Rules:
   *   - Only the originating prescriber may sign. (No countersigning
   *     in this PR — a separate role/permission table for that lives
   *     behind future work.)
   *   - Status must be `clinically_validated`.
   *   - Items must still exist (defensive — they can't disappear with
   *     the current code, but the guard is cheap).
   *
   * Side-effects (all atomic):
   *   - `prescriptions.signed_at` is set + status flips.
   *   - `prescription_signed_snapshots` row is inserted with a fresh
   *     JSON payload + SHA-256 hash for tamper detection.
   *   - `prescription.signed` outbox event is appended; the FHIR mirror
   *     handler will pick it up and PUT MedicationRequest with status
   *     `active`.
   *   - Audit log row records who signed, when, and from which tenant.
   */
  async sign(
    actor: PrescriptionActor,
    prescriptionId: string,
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

    if (rolePrescriberType(actor.role) == null) {
      throw PrescriptionServiceError.forbidden(
        "role_cannot_prescribe",
        "Only prescriber roles may sign prescriptions.",
        { role: actor.role },
      );
    }
    this.assertOwnedByActor(rx, actor);

    if (rx.status !== "clinically_validated") {
      throw PrescriptionServiceError.conflict(
        "invalid_status_transition",
        `Cannot sign a prescription in status "${rx.status}". Required: clinically_validated.`,
        {
          currentStatus: rx.status,
          expectedStatus: "clinically_validated",
        },
      );
    }

    const items = await this.repo.listItems(prescriptionId);
    if (items.length === 0) {
      throw PrescriptionServiceError.conflict(
        "no_items_to_sign",
        "Cannot sign a prescription with no items.",
      );
    }

    // Capture `signedAt` once and reuse for both the row update and the
    // snapshot — guarantees the snapshot's `signedAt` exactly matches
    // the row's `signed_at`.
    const signedAt = new Date().toISOString();

    return await this.txRunner(async (runner) => {
      const updated = await this.repo.markSigned(
        prescriptionId,
        signedAt,
        runner,
      );
      if (!updated) {
        const current = await this.repo.findById(prescriptionId);
        throw PrescriptionServiceError.conflict(
          "concurrent_status_change",
          "Prescription status changed concurrently; please reload.",
          { currentStatus: current?.status ?? "unknown" },
        );
      }

      // Build snapshot in two passes: content hash first, then attach
      // document verification metadata (QR/barcode references only).
      const baseSnapshot = buildSignedSnapshot(updated, items, signedAt);
      const contentHash = await hashSnapshot(baseSnapshot);
      const prescriberAssets = await loadPrescriberSigningAssets(actor.userId);
      const documentVerification = buildDocumentVerificationMetadata({
        prescription: updated,
        signedAt,
        snapshotHash: contentHash,
        prescriberAssets,
      });
      const snapshot = buildSignedSnapshot(
        updated,
        items,
        signedAt,
        documentVerification,
      );
      const snapshotHash = await hashSnapshot(snapshot);

      // The repository's UNIQUE constraint on `prescription_id` is the
      // last line of defence against double-signing. If we ever get a
      // 23505 here, the snapshot insert will throw and the whole tx
      // rolls back — leaving the row in `clinically_validated`.
      await this.snapshotRepo.create(
        {
          prescriptionId: updated.id,
          signedAt,
          signedByUserId: actor.userId,
          signedByTenantId: actor.tenantId,
          signedByMembershipId: actor.membershipId,
          snapshot,
          snapshotHash,
        },
        runner,
      );

      await this.outbox.appendEvent(
        {
          eventType: "prescription.signed",
          aggregateType: "prescription",
          aggregateId: updated.id,
          tenantId: updated.professionalTenantId,
          payload: {
            prescriptionId: updated.id,
            patientId: updated.patientId,
            prescriptionType: updated.prescriptionType,
            recurrenceType: updated.recurrenceType,
            previousStatus: "clinically_validated",
            newStatus: "signed",
            signedAt,
            snapshotHash,
            itemCount: items.length,
            verificationReference: documentVerification.verificationReference,
            prescriptionReference: documentVerification.prescriptionReference,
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
          patientId: updated.patientId,
          action: "update",
          resourceType: "Prescription",
          resourceId: updated.id,
          purpose: "prescription.signed",
          outcome: "success",
          ipAddress: actor.ipAddress,
          userAgent: actor.userAgent,
          prescriptionId: updated.id,
          actorTenantId: actor.tenantId,
          actorRole: actor.role,
          metadata: {
            membershipId: actor.membershipId,
            previousStatus: "clinically_validated",
            newStatus: "signed",
            signedAt,
            snapshotHash,
            itemCount: items.length,
            verificationReference: documentVerification.verificationReference,
          },
        },
        { runner, propagateErrors: true },
      );

      return updated;
    });
  }

  // ---------------------------------------------------------------------------
  // Reads (Phase 2 PR 4)
  // ---------------------------------------------------------------------------

  /**
   * List the prescriptions an actor is allowed to see, optionally
   * filtered by status / date and cursor-paginated. Returns both the
   * page and the next cursor (`null` if the page is the last one).
   *
   * Scope is derived from the actor's role:
   *   - prescriber roles → `professional_tenant_id = actor.tenantId`
   *   - patient role → `patient_id = actor.userId` AND only statuses
   *     that have been shared with the patient (see `visibility.ts`).
   *   - any other role → 403 `role_cannot_read_prescriptions`.
   *
   * Errors:
   *   - 400 `invalid_cursor` — opaque cursor failed to decode.
   *   - 400 `invalid_status` — status filter not in the enum.
   *   - 400 `invalid_date` — date filter is not a valid ISO timestamp.
   *   - 400 `invalid_limit` — limit out of [1, 100].
   */
  async list(
    actor: PrescriptionActor,
    query: ListPrescriptionsQuery = {},
  ): Promise<{ items: PrescriptionWithPartyDisplay[]; nextCursor: string | null }> {
    this.requireReader(actor);

    const scope = buildScopeForActor(actor);
    if (scope.kind === "forbidden") {
      throw PrescriptionServiceError.forbidden(
        scope.reason,
        "This role is not allowed to read prescriptions.",
      );
    }

    const limit = parseLimit(query.limit);
    const cursor = parseCursor(query.cursor);
    const status = parseStatus(query.status);
    const createdAfter = parseIsoDate(query.createdAfter, "createdAfter");
    const createdBefore = parseIsoDate(query.createdBefore, "createdBefore");

    // We over-fetch by one to detect "is there a next page". This costs
    // one extra row per page and avoids a separate count() round-trip.
    const overFetched = await this.repo.listScoped(scope, {
      limit: limit + 1,
      cursor,
      status,
      createdAfter,
      createdBefore,
    });

    const items = overFetched.slice(0, limit);
    const hasMore = overFetched.length > limit;
    const nextCursor = hasMore && items.length > 0
      ? encodeListCursor({
        createdAt: items[items.length - 1].createdAt,
        id: items[items.length - 1].id,
      })
      : null;

    const enriched = await this.enrichPrescriptions(items);
    return { items: enriched, nextCursor };
  }

  /**
   * Fetch a single prescription enforced through the actor's scope.
   * Returns 404 (not 403) when the row exists but the actor can't see
   * it — hides existence from the caller, matching standard REST
   * privacy guidance.
   */
  async getById(
    actor: PrescriptionActor,
    prescriptionId: string,
  ): Promise<PrescriptionWithPartyDisplay> {
    this.requireReader(actor);
    assertUuid(prescriptionId, "prescriptionId");

    const rx = await this.repo.findById(prescriptionId);
    if (!rx || !isVisibleToActor(rx, actor)) {
      throw PrescriptionServiceError.notFound(
        "prescription_not_found",
        "Prescription not found.",
      );
    }
    return await this.enrichPrescription(rx);
  }

  /**
   * Fetch items for a prescription, enforcing the same visibility rule
   * as `getById` on the parent row. Returns 404 if the parent isn't
   * visible to the actor — never leaks the items' presence.
   */
  async listItems(
    actor: PrescriptionActor,
    prescriptionId: string,
  ): Promise<PrescriptionItem[]> {
    // Re-uses getById's visibility check; throws 404 on miss / forbidden.
    await this.getById(actor, prescriptionId);
    return await this.repo.listItems(prescriptionId);
  }

  // ---------------------------------------------------------------------------
  // Guards
  // ---------------------------------------------------------------------------

  /**
   * Reader-side actor check. Stricter than nothing, looser than
   * `requireActor`: patient reads still need `userId`, but
   * `membershipId` is informational (patients always have one) so we
   * don't 403 if it ever happens to be missing in tests.
   */
  private requireReader(actor: PrescriptionActor): void {
    if (!actor || !actor.userId || !actor.role) {
      throw PrescriptionServiceError.unauthorized(
        "missing_actor",
        "Authenticated user is required.",
      );
    }
  }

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

// ---------------------------------------------------------------------------
// List-query validation helpers (Phase 2 PR 4)
// ---------------------------------------------------------------------------

const MAX_LIMIT = 100;
const DEFAULT_LIMIT = 20;

function parseLimit(raw: number | string | null | undefined): number {
  if (raw == null || raw === "") return DEFAULT_LIMIT;
  const n = typeof raw === "number" ? raw : Number(raw);
  if (!Number.isFinite(n) || !Number.isInteger(n) || n < 1 || n > MAX_LIMIT) {
    throw PrescriptionServiceError.badRequest(
      "invalid_limit",
      `limit must be an integer in [1, ${MAX_LIMIT}].`,
      { received: raw },
    );
  }
  return n;
}

function parseCursor(
  raw: string | null | undefined,
): { createdAt: string; id: string } | null {
  try {
    return decodeListCursor(raw ?? null);
  } catch {
    throw PrescriptionServiceError.badRequest(
      "invalid_cursor",
      "cursor is malformed or expired; omit it to start from the first page.",
    );
  }
}

function parseStatus(
  raw: string | null | undefined,
): PrescriptionStatus | null {
  if (raw == null || raw === "") return null;
  if (!ALL_PRESCRIPTION_STATUSES.includes(raw as PrescriptionStatus)) {
    throw PrescriptionServiceError.badRequest(
      "invalid_status",
      "status filter is not a recognised PrescriptionStatus.",
      { received: raw, allowed: ALL_PRESCRIPTION_STATUSES },
    );
  }
  return raw as PrescriptionStatus;
}

function parseIsoDate(
  raw: string | null | undefined,
  field: string,
): string | null {
  if (raw == null || raw === "") return null;
  if (typeof raw !== "string" || Number.isNaN(Date.parse(raw))) {
    throw PrescriptionServiceError.badRequest(
      "invalid_date",
      `${field} must be a valid ISO-8601 timestamp.`,
      { received: raw, field },
    );
  }
  return raw;
}

// `assertUuid` reuses the existing `isUuid` predicate (defined near the
// top of this file alongside the create-draft validators) so we have a
// single source of truth for the UUID shape.
function assertUuid(value: unknown, field: string): asserts value is string {
  if (!isUuid(value)) {
    throw PrescriptionServiceError.badRequest(
      "invalid_uuid",
      `${field} must be a valid UUID.`,
      { received: value, field },
    );
  }
}
