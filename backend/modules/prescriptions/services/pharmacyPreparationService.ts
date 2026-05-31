/**
 * Phase 2 PR 4 — pharmacy preparation vertical slice.
 *
 *   POST /api/pharmacy/prescriptions/:inboxId/start-preparation
 *   GET  /api/pharmacy/prescriptions/:inboxId/preparation
 *
 * What this service does
 * ----------------------
 *   - Pharmacist opens an `accepted` inbox row and flips it to
 *     `preparing` (start-preparation). Single guarded transition;
 *     the inbox repo UPDATE is keyed on `WHERE status='accepted'`,
 *     so concurrent start attempts surface a 409 to the loser.
 *   - On both endpoints, looks up the prescription items and runs
 *     a live availability check against the pharmacy's stock +
 *     supplier-order backlog. Returns per-item tags plus a roll-up.
 *
 * What this service deliberately does NOT do (deferred to later PRs)
 * -----------------------------------------------------------------
 *   - Reserve or deduct stock. PR 4 is strictly read-only against
 *     `pharmacy_stock_items`. Reservation lands when basket
 *     assembly + payment land.
 *   - Persist an availability snapshot. The audit log captures the
 *     per-item snapshot at start-preparation time; the live GET
 *     re-computes against current stock so the pharmacist always
 *     sees up-to-date numbers. We may introduce a dedicated
 *     `pharmacy_preparation_snapshots` table when basket assembly
 *     needs deterministic references.
 *   - Create payment / packaging / shipment artefacts.
 *
 * Atomicity
 * ---------
 *   `startPreparation` runs inside `withTransaction`:
 *     1. inbox UPDATE accepted -> preparing      (guarded)
 *     2. outbox INSERT pharmacy.preparation_started
 *     3. audit insert
 *   Either all three commit together, or none do. The availability
 *   read happens outside the tx (read-only, no consistency hazard).
 */

import { logFhirAuditEvent } from "../../fhir/fhir.audit.ts";
import { OutboxRepository } from "../../shared/events/outboxRepository.ts";
import { PharmacyInboxRepository } from "../repositories/pharmacyInboxRepository.ts";
import { PharmacyStockRepository } from "../repositories/pharmacyStockRepository.ts";
import { PrescriptionRepository } from "../repositories/prescriptionRepository.ts";
import { RefillRequestRepository } from "../repositories/refillRequestRepository.ts";
import { pharmacyShortageTransferRequestRepository } from "../repositories/pharmacyShortageTransferRequestRepository.ts";
import { SecuredPrescriptionArtifactRepository } from "../repositories/securedPrescriptionArtifactRepository.ts";
import { resolveArtifactLifecycleStatus } from "./securedArtifactStatus.ts";
import {
  PrescriptionDocumentPharmacyService,
  prescriptionDocumentPharmacyService,
} from "./prescriptionDocumentPharmacyService.ts";
import {
  type QueryRunner,
  withTransaction,
} from "../../../shared/services/transaction.ts";
import type {
  MedicationCodeSystem,
  PharmacyInboxItem,
  PharmacyStockItem,
  PreparationItemAvailability,
  PreparationSecuredRefillInfo,
  PreparationSummary,
  PrescriptionItem,
} from "../types/index.ts";
import {
  computeItemAvailability,
  computeOverallStatus,
} from "./availabilityComputer.ts";
import { PrescriptionServiceError } from "./errors.ts";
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

function isUuid(v: unknown): v is string {
  return typeof v === "string" && UUID_RE.test(v.trim());
}

export class PharmacyPreparationService {
  constructor(
    private readonly inboxRepo: PharmacyInboxRepository =
      new PharmacyInboxRepository(),
    private readonly prescriptionRepo: PrescriptionRepository =
      new PrescriptionRepository(),
    private readonly stockRepo: PharmacyStockRepository =
      new PharmacyStockRepository(),
    private readonly refillRepo: RefillRequestRepository =
      new RefillRequestRepository(),
    private readonly securedArtifactRepo: SecuredPrescriptionArtifactRepository =
      new SecuredPrescriptionArtifactRepository(),
    private readonly documentTrustService: PrescriptionDocumentPharmacyService =
      prescriptionDocumentPharmacyService,
    private readonly outbox: OutboxRepository = new OutboxRepository(),
    private readonly auditFn: typeof logFhirAuditEvent = logFhirAuditEvent,
    private readonly txRunner: WithTransactionFn = withTransaction,
  ) {}

  // ---------------------------------------------------------------------------
  // POST /api/pharmacy/prescriptions/:inboxId/start-preparation
  // ---------------------------------------------------------------------------

  /**
   * Flip an `accepted` inbox row to `preparing` and return the
   * initial preparation summary (inbox + prescription + per-item
   * availability + overall roll-up).
   *
   * Error map:
   *   - 400 invalid_inbox_id            non-UUID `:inboxId`
   *   - 401 missing_actor               no authenticated user
   *   - 403 missing_active_context      pharmacist with no active tenant
   *   - 403 role_cannot_access_pharmacy_inbox  non-pharmacy role
   *   - 404 inbox_not_found             row missing OR cross-pharmacy
   *   - 409 invalid_inbox_status        current status != accepted
   *   - 409 concurrent_status_change    guarded UPDATE returned 0 rows
   */
  async startPreparation(
    actor: PrescriptionActor,
    inboxId: string,
  ): Promise<PreparationSummary> {
    this.requirePharmacyActor(actor);

    if (!isUuid(inboxId)) {
      throw PrescriptionServiceError.badRequest(
        "invalid_inbox_id",
        "Inbox id must be a UUID.",
      );
    }

    const existing = await this.inboxRepo.findById(inboxId);
    if (!existing || existing.pharmacyTenantId !== actor.tenantId) {
      throw PrescriptionServiceError.notFound(
        "inbox_not_found",
        "Pharmacy inbox row does not exist.",
      );
    }

    if (existing.status !== "accepted") {
      throw PrescriptionServiceError.conflict(
        "invalid_inbox_status",
        `Inbox row is in status "${existing.status}" and cannot start preparation.`,
        { currentStatus: existing.status, expectedStatus: "accepted" },
      );
    }

    const prescription = await this.prescriptionRepo.findById(
      existing.prescriptionId,
    );
    if (!prescription) {
      // ON DELETE CASCADE means this should never happen; defensive
      // 404 mirrors PharmacyInboxService.getById behaviour.
      throw PrescriptionServiceError.notFound(
        "prescription_not_found",
        "Underlying prescription no longer exists.",
      );
    }

    await this.assertPreparationAllowed(existing, prescription);

    const allItems = await this.prescriptionRepo.listItems(prescription.id);
    const items = await this.filterItemsForTransferInbox(existing, allItems);
    const preparationStartedAt = new Date().toISOString();

    // Compute the snapshot first so we can include it in the audit
    // payload that lives inside the transaction. Stock reads have no
    // tx side effects; they are safe to do outside the boundary.
    const itemsAvailability = await this.computeItemsAvailability(
      actor.tenantId,
      items,
    );
    const overallStatus = computeOverallStatus(itemsAvailability);

    const updatedInbox = await this.txRunner(async (runner: QueryRunner) => {
      const flipped = await this.inboxRepo.markPreparing(
        inboxId,
        {
          preparationStartedAt,
          preparationStartedByMembershipId: actor.membershipId ?? null,
        },
        runner,
      );
      if (!flipped) {
        const current = await this.inboxRepo.findById(inboxId);
        throw PrescriptionServiceError.conflict(
          "concurrent_status_change",
          "Inbox row changed concurrently; please reload.",
          { currentStatus: current?.status ?? "unknown" },
        );
      }

      await this.outbox.appendEvent(
        {
          eventType: "pharmacy.preparation_started",
          aggregateType: "prescription",
          aggregateId: prescription.id,
          tenantId: prescription.professionalTenantId,
          payload: {
            prescriptionId: prescription.id,
            inboxId: flipped.id,
            pharmacyTenantId: flipped.pharmacyTenantId,
            patientId: flipped.patientId,
            preparationStartedAt,
            overallStatus,
            itemCount: itemsAvailability.length,
            // Compact roll-up only — downstream consumers can fetch
            // the full preparation via the GET endpoint if needed.
            tagCounts: countTags(itemsAvailability),
          },
          metadata: {
            startedByUserId: actor.userId,
            startedByMembershipId: actor.membershipId ?? null,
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
          patientId: prescription.patientId,
          action: "update",
          resourceType: "Prescription",
          resourceId: prescription.id,
          purpose: "pharmacy.preparation_started",
          outcome: "success",
          ipAddress: actor.ipAddress,
          userAgent: actor.userAgent,
          prescriptionId: prescription.id,
          actorTenantId: actor.tenantId,
          actorRole: actor.role,
          metadata: {
            membershipId: actor.membershipId ?? null,
            inboxId: flipped.id,
            pharmacyTenantId: flipped.pharmacyTenantId,
            preparationStartedAt,
            overallStatus,
            // The audit log is the immutable record of what the
            // pharmacist saw at start time. We persist the full
            // per-item snapshot (tags + qty + alternatives) so we
            // can later answer "what did the system show when they
            // started?" — important when a downstream substitution
            // dispute escalates.
            availabilitySnapshot: itemsAvailability,
          },
        },
        { runner, propagateErrors: true },
      );

      return flipped;
    });

    return await this.buildSummary({
      inbox: updatedInbox,
      prescription,
      items: itemsAvailability,
      overallStatus,
    });
  }

  // ---------------------------------------------------------------------------
  // GET /api/pharmacy/prescriptions/:inboxId/preparation
  // ---------------------------------------------------------------------------

  /**
   * Live preparation view. Only valid while the inbox row is in
   * `preparing` — we don't want pharmacists looking at availability
   * for orders they haven't claimed yet (use the existing inbox
   * detail endpoint for that) or orders that have been dispensed
   * already (use the order/dispense endpoints, future PRs).
   *
   * Error map:
   *   - 400 invalid_inbox_id            non-UUID
   *   - 404 inbox_not_found             missing OR cross-pharmacy
   *   - 409 invalid_inbox_status        not in `preparing`
   */
  async getPreparation(
    actor: PrescriptionActor,
    inboxId: string,
  ): Promise<PreparationSummary> {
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

    if (inbox.status !== "preparing") {
      throw PrescriptionServiceError.conflict(
        "invalid_inbox_status",
        `Inbox row is in status "${inbox.status}"; preparation view is only available while preparing.`,
        { currentStatus: inbox.status, expectedStatus: "preparing" },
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

    const allItems = await this.prescriptionRepo.listItems(prescription.id);
    const items = await this.filterItemsForTransferInbox(inbox, allItems);
    const itemsAvailability = await this.computeItemsAvailability(
      actor.tenantId,
      items,
    );
    const overallStatus = computeOverallStatus(itemsAvailability);

    return await this.buildSummary({
      inbox,
      prescription,
      items: itemsAvailability,
      overallStatus,
    });
  }

  // ---------------------------------------------------------------------------
  // Availability computation
  // ---------------------------------------------------------------------------

  /**
   * Loads stock + supplier-order info in three bulk queries (one
   * per concern) and feeds them into the pure `computeItemAvailability`
   * function for each prescription line. O(1) lookups inside the
   * loop; the upstream queries are O(items) themselves.
   */
  private async computeItemsAvailability(
    pharmacyTenantId: string,
    items: ReadonlyArray<PrescriptionItem>,
  ): Promise<PreparationItemAvailability[]> {
    if (items.length === 0) return [];

    const exactCodes = items.map((it) => ({
      code: it.medicationCode,
      codeSystem: it.medicationCodeSystem,
    }));
    const genericCodes = items.map((it) => ({
      code: it.medicationCode,
      codeSystem: it.medicationCodeSystem,
      genericGroupCode: it.genericGroupCode,
    }));

    const [exactRows, genericRows, pendingInfo] = await Promise.all([
      this.stockRepo.findExactByMedicationCodes(pharmacyTenantId, exactCodes),
      this.stockRepo.findGenericAlternatives(pharmacyTenantId, genericCodes),
      this.stockRepo.findPendingSupplierOrderInfo(pharmacyTenantId, exactCodes),
    ]);

    const exactByKey = new Map<string, PharmacyStockItem>();
    for (const row of exactRows) {
      exactByKey.set(makeKey(row.medicationCode, row.medicationCodeSystem), row);
    }

    // Index generic alternatives by `generic_group_code` for fast
    // lookup. A single group can have many alternatives; we keep them
    // in the order returned by the repo (qty desc, name asc).
    const genericByGroup = new Map<string, PharmacyStockItem[]>();
    for (const row of genericRows) {
      if (!row.genericGroupCode) continue;
      const bucket = genericByGroup.get(row.genericGroupCode) ?? [];
      bucket.push(row);
      genericByGroup.set(row.genericGroupCode, bucket);
    }

    return items.map((item) => {
      const exact =
        exactByKey.get(makeKey(item.medicationCode, item.medicationCodeSystem)) ??
        null;
      const alternatives = item.genericGroupCode
        ? (genericByGroup.get(item.genericGroupCode) ?? [])
        : [];
      const pending = pendingInfo.get(
        makeKey(item.medicationCode, item.medicationCodeSystem),
      );
      return computeItemAvailability({
        item,
        exactStock: exact,
        genericAlternatives: alternatives,
        hasPendingSupplierOrder: pending != null,
        expectedRestockDate: pending?.expectedRestockDate ?? null,
      });
    });
  }

  // ---------------------------------------------------------------------------
  // Guards / helpers
  // ---------------------------------------------------------------------------

  /**
   * Guards start-preparation: cancelled prescriptions, rejected refills,
   * and invalid secured-refill artifacts must not enter preparation.
   */
  private async assertPreparationAllowed(
    inbox: PharmacyInboxItem,
    prescription: NonNullable<
      Awaited<ReturnType<PrescriptionRepository["findById"]>>
    >,
  ): Promise<void> {
    if (prescription.status === "cancelled") {
      throw PrescriptionServiceError.conflict(
        "prescription_cancelled",
        "This prescription was cancelled and cannot be prepared.",
        { prescriptionStatus: prescription.status },
      );
    }

    if (!inbox.refillRequestId) return;

    const refill = await this.refillRepo.findById(inbox.refillRequestId);
    if (!refill) {
      throw PrescriptionServiceError.conflict(
        "refill_link_broken",
        "Refill request linked to this inbox row no longer exists.",
        { refillRequestId: inbox.refillRequestId },
      );
    }

    if (
      refill.status === "rejected" ||
      refill.status === "cancelled"
    ) {
      throw PrescriptionServiceError.conflict(
        "invalid_refill_status",
        `Refill request is "${refill.status}" and cannot be prepared.`,
        { refillStatus: refill.status },
      );
    }

    if (refill.status === "pending_doctor_approval") {
      throw PrescriptionServiceError.conflict(
        "refill_pending_approval",
        "Refill request is still awaiting prescriber approval.",
        { refillStatus: refill.status },
      );
    }

    if (refill.securedArtifactId) {
      const artifact = await this.securedArtifactRepo.findById(
        refill.securedArtifactId,
      );
      const lifecycle = artifact
        ? toPreparationArtifactLifecycle(
          resolveArtifactLifecycleStatus(artifact),
        )
        : "unavailable";
      if (
        lifecycle === "revoked" ||
        lifecycle === "expired" ||
        lifecycle === "unavailable"
      ) {
        throw PrescriptionServiceError.conflict(
          "secured_refill_not_valid",
          "Secured refill authorization is not valid for preparation.",
          {
            artifactLifecycleStatus: lifecycle,
            securedArtifactId: refill.securedArtifactId,
          },
        );
      }
    }
  }

  private requirePharmacyActor(actor: PrescriptionActor): void {
    if (!actor || !actor.userId || !actor.role) {
      throw PrescriptionServiceError.unauthorized(
        "missing_actor",
        "Authenticated user is required.",
      );
    }
    if (!actor.tenantId) {
      throw PrescriptionServiceError.forbidden(
        "missing_active_context",
        "Active pharmacy tenant context is required.",
      );
    }
    if (!PHARMACY_ROLES.has(actor.role.toLowerCase())) {
      throw PrescriptionServiceError.forbidden(
        "role_cannot_access_pharmacy_inbox",
        "Only pharmacy roles may access pharmacy inboxes.",
        { role: actor.role },
      );
    }
  }

  private async buildSummary(input: {
    inbox: PharmacyInboxItem;
    prescription: Awaited<ReturnType<PrescriptionRepository["findById"]>>;
    items: PreparationItemAvailability[];
    overallStatus: "ready_to_assemble" | "needs_attention";
  }): Promise<PreparationSummary> {
    const { inbox, prescription, items, overallStatus } = input;
    if (!prescription) {
      // Should be impossible at this point (callers already 404 on
      // missing prescription), but the type narrowing is helpful.
      throw PrescriptionServiceError.notFound(
        "prescription_not_found",
        "Underlying prescription no longer exists.",
      );
    }
    const securedRefill = await this.loadSecuredRefillInfo(inbox);
    const uploadedDocumentTrust = await this.documentTrustService
      .buildTrustSummaryForInbox(inbox);

    return {
      inbox,
      prescription: {
        id: prescription.id,
        patientId: prescription.patientId,
        professionalTenantId: prescription.professionalTenantId,
        countryCode: prescription.countryCode,
        prescriberType: prescription.prescriberType,
        prescriptionType: prescription.prescriptionType,
        signedAt: prescription.signedAt,
        status: prescription.status,
        prescriptionSecurityLevel: prescription.prescriptionSecurityLevel,
      },
      preparationStartedAt: inbox.preparationStartedAt ?? "",
      preparationStartedByMembershipId: inbox.preparationStartedByMembershipId,
      items,
      overallStatus,
      securedRefill,
      uploadedDocumentTrust,
    };
  }

  private async loadSecuredRefillInfo(
    inbox: PharmacyInboxItem,
  ): Promise<PreparationSecuredRefillInfo | null> {
    if (!inbox.refillRequestId) return null;

    const refill = await this.refillRepo.findById(inbox.refillRequestId);
    if (!refill) return null;

    let artifactLifecycleStatus: PreparationSecuredRefillInfo["artifactLifecycleStatus"] =
      "unavailable";

    if (refill.securedArtifactId) {
      const artifact = await this.securedArtifactRepo.findById(
        refill.securedArtifactId,
      );
      if (artifact) {
        artifactLifecycleStatus = toPreparationArtifactLifecycle(
          resolveArtifactLifecycleStatus(artifact),
        );
      }
    }

    return {
      refillRequestId: refill.id,
      securedArtifactId: refill.securedArtifactId,
      artifactLifecycleStatus,
    };
  }

  private async filterItemsForTransferInbox(
    inbox: PharmacyInboxItem,
    items: PrescriptionItem[],
  ): Promise<PrescriptionItem[]> {
    if (
      inbox.inboxSource !== "shortage_transfer" ||
      !inbox.shortageTransferRequestId
    ) {
      return items;
    }
    const transferItems = await pharmacyShortageTransferRequestRepository
      .listItems(inbox.shortageTransferRequestId);
    const allowed = new Set(
      transferItems.map((row) => row.prescriptionItemId),
    );
    return items.filter((item) => allowed.has(item.id));
  }
}

function toPreparationArtifactLifecycle(
  status: ReturnType<typeof resolveArtifactLifecycleStatus>,
): PreparationSecuredRefillInfo["artifactLifecycleStatus"] {
  if (
    status === "valid" ||
    status === "revoked" ||
    status === "superseded" ||
    status === "expired"
  ) {
    return status;
  }
  return "unavailable";
}

function makeKey(code: string, codeSystem: MedicationCodeSystem): string {
  return `${code}|${codeSystem}`;
}

function countTags(
  items: ReadonlyArray<PreparationItemAvailability>,
): Record<string, number> {
  const counts: Record<string, number> = {};
  for (const it of items) {
    counts[it.primaryTag] = (counts[it.primaryTag] ?? 0) + 1;
    if (it.hasGenericAlternative) {
      counts.generic_available = (counts.generic_available ?? 0) + 1;
    }
  }
  return counts;
}

export const pharmacyPreparationService = new PharmacyPreparationService();
