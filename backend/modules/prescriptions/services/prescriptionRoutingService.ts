/**
 * Phase 2 PR 3 — patient-controlled pharmacy routing.
 *
 *   POST /api/prescriptions/:id/route-to-pharmacy
 *   Body: { pharmacyTenantId?: string | null }
 *
 * Semantic model
 * --------------
 * Signing only makes a prescription "eligible for fulfilment"; it does
 * NOT auto-populate any pharmacy's inbox. The patient explicitly picks
 * the fulfilment pharmacy via this route:
 *
 *   targetPharmacyTenantId =
 *     body.pharmacyTenantId
 *     ?? auth.users.preferred_pharmacy_tenant_id (the patient's default)
 *
 * If both are missing the route returns 400 `no_pharmacy_selected` so
 * the UI can prompt the patient. An override is *per-routing* — we
 * deliberately do not mutate the stored default here. Surfacing
 * "save as my default pharmacy" is a separate user-preferences route
 * (out of scope for PR 3).
 *
 * Atomicity
 * ---------
 * The inbox row, the `prescription.routed_to_pharmacy` outbox event,
 * and the `clinical_audit_logs` row all land in a single transaction.
 * If any one fails the entire write rolls back, leaving no observable
 * inbox row and no outbox event.
 *
 * The strict-handler-driven alternative (emit event, let an outbox
 * handler create the inbox row) was considered and rejected: the
 * service must enforce "no duplicate routing to the same pharmacy"
 * and "block routing once one pharmacy has accepted", both of which
 * read the inbox table — making async handler-driven inbox creation
 * fragile under concurrent calls. Standard CQRS-with-outbox here:
 * sync state write + event for downstream side-effects.
 *
 * Guards (in order)
 * -----------------
 *   1. actor.role is a patient role (`patient`)
 *   2. prescription exists
 *   3. actor.userId === prescription.patientId
 *   4. prescription.status === 'signed'
 *   5. target pharmacy resolves (body override, else patient default)
 *   6. target tenant exists, is_active, is a pharmacy
 *   7. no existing inbox row for this (prescription, pharmacy) pair
 *   8. no other pharmacy already accepted this prescription
 *
 * 1 → 403 role_cannot_route
 * 2 → 404 prescription_not_found
 * 3 → 403 not_patient_of_prescription
 * 4 → 409 prescription_not_signed
 * 5 → 400 no_pharmacy_selected
 * 6 → 400 invalid_target_pharmacy
 * 7 → 409 already_routed_to_pharmacy
 * 8 → 409 already_accepted_elsewhere
 */

import type {
  CreatePharmacyInboxInput,
  PharmacyInboxItem,
  RouteToPharmacyBody,
} from "../types/index.ts";
import { PharmacyInboxRepository } from "../repositories/pharmacyInboxRepository.ts";
import { PrescriptionRepository } from "../repositories/prescriptionRepository.ts";
import {
  TenantsLookupRepository,
  UserPreferencesRepository,
} from "../repositories/routingLookupRepository.ts";
import { OutboxRepository } from "../../shared/events/outboxRepository.ts";
import { logFhirAuditEvent } from "../../fhir/fhir.audit.ts";
import {
  type QueryRunner,
  withTransaction,
} from "../../../shared/services/transaction.ts";
import { PrescriptionServiceError } from "./errors.ts";
import type { PrescriptionActor, WithTransactionFn } from "./prescriptionService.ts";
import { tryAutoLinkSingleRecentUpload } from "./prescriptionDocumentLinkService.ts";
import {
  canActorRoutePrescription,
  isPatientRoutingActor,
  isPrescriberRoutingActor,
  routingPatientUserId,
} from "./prescriptionRoutingPolicy.ts";
const UUID_RE =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

function isUuid(v: unknown): v is string {
  return typeof v === "string" && UUID_RE.test(v.trim());
}

export class PrescriptionRoutingService {
  constructor(
    private readonly prescriptionRepo: PrescriptionRepository =
      new PrescriptionRepository(),
    private readonly inboxRepo: PharmacyInboxRepository =
      new PharmacyInboxRepository(),
    private readonly userPrefsRepo: UserPreferencesRepository =
      new UserPreferencesRepository(),
    private readonly tenantsRepo: TenantsLookupRepository =
      new TenantsLookupRepository(),
    private readonly outbox: OutboxRepository = new OutboxRepository(),
    private readonly auditFn: typeof logFhirAuditEvent = logFhirAuditEvent,
    private readonly txRunner: WithTransactionFn = withTransaction,
    private readonly notifyPatientOfPrescriberRouting: NotifyPatientOfRoutingFn =
      defaultNotifyPatientOfPrescriberRouting,
  ) {}

  async routeToPharmacy(
    actor: PrescriptionActor,
    prescriptionId: string,
    body: RouteToPharmacyBody = {},
  ): Promise<PharmacyInboxItem> {
    this.requireRoutingActor(actor);

    if (!isUuid(prescriptionId)) {
      throw PrescriptionServiceError.badRequest(
        "invalid_prescription_id",
        "Prescription id must be a UUID.",
      );
    }

    if (
      body &&
      body.pharmacyTenantId != null &&
      !isUuid(body.pharmacyTenantId)
    ) {
      throw PrescriptionServiceError.badRequest(
        "invalid_pharmacy_tenant_id",
        "pharmacyTenantId must be a UUID when provided.",
      );
    }

    const rx = await this.prescriptionRepo.findById(prescriptionId);
    if (!rx) {
      throw PrescriptionServiceError.notFound(
        "prescription_not_found",
        "Prescription does not exist.",
      );
    }

    if (!canActorRoutePrescription(rx, actor)) {
      throw PrescriptionServiceError.forbidden(
        isPatientRoutingActor(actor)
          ? "not_patient_of_prescription"
          : "not_prescriber_of_prescription",
        isPatientRoutingActor(actor)
          ? "Only the patient on the prescription may route it."
          : "You may only route prescriptions from your professional workspace.",
      );
    }

    if (rx.status !== "signed") {
      throw PrescriptionServiceError.conflict(
        "prescription_not_signed",
        `Only signed prescriptions may be routed to a pharmacy (current status: ${rx.status}).`,
        { currentStatus: rx.status, expectedStatus: "signed" },
      );
    }

    // Resolve target pharmacy: override first, default second.
    let targetPharmacyTenantId: string | null =
      body && body.pharmacyTenantId ? body.pharmacyTenantId : null;
    const usedDefault = targetPharmacyTenantId == null;

    const routingPatientId = routingPatientUserId(rx, actor);

    if (!targetPharmacyTenantId) {
      targetPharmacyTenantId = await this.userPrefsRepo
        .findPreferredPharmacyTenantId(routingPatientId);
    }

    if (!targetPharmacyTenantId) {
      throw PrescriptionServiceError.badRequest(
        "no_pharmacy_selected",
        "No pharmacy was selected and the patient has no default pharmacy on file.",
      );
    }

    const isValidTarget = await this.tenantsRepo.isActivePharmacyTenant(
      targetPharmacyTenantId,
    );
    if (!isValidTarget) {
      // Same error code whether the tenant doesn't exist, isn't a
      // pharmacy, or isn't active. The patient doesn't need to
      // distinguish; details go to the audit log.
      throw PrescriptionServiceError.badRequest(
        "invalid_target_pharmacy",
        "Target pharmacy does not exist or is not currently active.",
      );
    }

    // Duplicate-pair check (UNIQUE catches it too but a friendly 409
    // beats a 500 from a unique_violation race).
    const existing = await this.inboxRepo.findByPrescriptionAndPharmacy(
      prescriptionId,
      targetPharmacyTenantId,
    );
    if (existing) {
      throw PrescriptionServiceError.conflict(
        "already_routed_to_pharmacy",
        "This prescription has already been routed to this pharmacy.",
        {
          inboxId: existing.id,
          inboxStatus: existing.status,
        },
      );
    }

    // Block re-routing once any pharmacy has accepted responsibility.
    // A *rejected* row does not block — the patient can pick another.
    const accepted = await this.inboxRepo.findActiveAcceptedRow(prescriptionId);
    if (accepted) {
      throw PrescriptionServiceError.conflict(
        "already_accepted_elsewhere",
        "Another pharmacy has already accepted this prescription.",
        {
          acceptedByPharmacyTenantId: accepted.pharmacyTenantId,
          inboxStatus: accepted.status,
        },
      );
    }

    const createInput: CreatePharmacyInboxInput = {
      prescriptionId: rx.id,
      pharmacyTenantId: targetPharmacyTenantId,
      patientId: rx.patientId,
      routedByUserId: actor.userId,
      // Patients may or may not have an active membership context
      // depending on how the patient tenant is wired. The service
      // tolerates null but always logs the user id.
      routedByMembershipId: actor.membershipId ?? null,
    };

    const inboxRow = await this.txRunner(async (runner: QueryRunner) => {
      const created = await this.inboxRepo.create(createInput, runner);

      await this.outbox.appendEvent(
        {
          eventType: "prescription.routed_to_pharmacy",
          aggregateType: "prescription",
          aggregateId: rx.id,
          // Use the prescription's professional tenant as the
          // event's `tenantId` — keeps event partitioning aligned
          // with prescription writes. The pharmacy tenant lives in
          // the payload where downstream handlers can fan out on it.
          tenantId: rx.professionalTenantId,
          payload: {
            prescriptionId: rx.id,
            patientId: rx.patientId,
            prescriptionType: rx.prescriptionType,
            recurrenceType: rx.recurrenceType,
            pharmacyTenantId: targetPharmacyTenantId,
            inboxId: created.id,
            usedDefaultPharmacy: usedDefault,
          },
          metadata: {
            routedByUserId: actor.userId,
            routedByMembershipId: actor.membershipId ?? null,
            routedByRole: actor.role,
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
          action: "update",
          resourceType: "Prescription",
          resourceId: rx.id,
          purpose: "prescription.routed_to_pharmacy",
          outcome: "success",
          ipAddress: actor.ipAddress,
          userAgent: actor.userAgent,
          prescriptionId: rx.id,
          actorTenantId: actor.tenantId,
          actorRole: actor.role,
          metadata: {
            pharmacyTenantId: targetPharmacyTenantId,
            inboxId: created.id,
            usedDefaultPharmacy: usedDefault,
          },
        },
        { runner, propagateErrors: true },
      );

      return created;
    });

    await tryAutoLinkSingleRecentUpload({
      patientId: rx.patientId,
      prescriptionId: rx.id,
      actorUserId: actor.userId,
    });

    return inboxRow;
  }

  /**
   * Resolve the patient's default pharmacy for routing UI (patient or
   * prescriber with visibility on the prescription).
   */
  async getPatientPreferredPharmacy(
    actor: PrescriptionActor,
    prescriptionId: string,
  ): Promise<{ pharmacy: { tenantId: string; displayName: string } | null }> {
    this.requireRoutingActor(actor);

    if (!isUuid(prescriptionId)) {
      throw PrescriptionServiceError.badRequest(
        "invalid_prescription_id",
        "Prescription id must be a UUID.",
      );
    }

    const rx = await this.prescriptionRepo.findById(prescriptionId);
    if (!rx || !canActorRoutePrescription(rx, actor)) {
      throw PrescriptionServiceError.notFound(
        "prescription_not_found",
        "Prescription not found.",
      );
    }

    const tenantId = await this.userPrefsRepo.findPreferredPharmacyTenantId(
      rx.patientId,
    );
    if (!tenantId) {
      return { pharmacy: null };
    }

    const isValid = await this.tenantsRepo.isActivePharmacyTenant(tenantId);
    if (!isValid) {
      return { pharmacy: null };
    }

    const displayName = await this.tenantsRepo.findPharmacyDisplayName(tenantId);
    return {
      pharmacy: displayName
        ? { tenantId, displayName }
        : { tenantId, displayName: "Pharmacy" },
    };
  }

  // ---------------------------------------------------------------------------
  // Guards
  // ---------------------------------------------------------------------------

  /**
   * Patients route their own prescriptions; prescribers route on behalf
   * of the patient to the patient's default pharmacy.
   */
  private requireRoutingActor(actor: PrescriptionActor): void {
    if (!actor || !actor.userId || !actor.role) {
      throw PrescriptionServiceError.unauthorized(
        "missing_actor",
        "Authenticated user is required.",
      );
    }
    if (
      !isPatientRoutingActor(actor) && !isPrescriberRoutingActor(actor)
    ) {
      throw PrescriptionServiceError.forbidden(
        "role_cannot_route",
        "Only the patient or the prescribing clinician may route this prescription.",
        { role: actor.role },
      );
    }
    if (!actor.tenantId) {
      throw PrescriptionServiceError.forbidden(
        "missing_active_context",
        "Active tenant context is required.",
      );
    }
  }
}

export const prescriptionRoutingService = new PrescriptionRoutingService();
