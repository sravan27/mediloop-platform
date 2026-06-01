/**
 * Phase 2 PR 3 — pharmacy-side inbox API.
 *
 *   GET  /api/pharmacy/prescriptions          → list, scoped to actor's pharmacy
 *   GET  /api/pharmacy/prescriptions/:id      → single inbox row + prescription
 *   POST /api/pharmacy/prescriptions/:id/accept
 *   POST /api/pharmacy/prescriptions/:id/reject
 *
 * Scope
 * -----
 * Every read and write is scoped to `actor.tenantId` (the pharmacy
 * tenant). A pharmacist whose active tenant is not the inbox row's
 * pharmacy gets a 404 — we hide existence to avoid leaking
 * cross-pharmacy traffic.
 *
 * Accept / reject lifecycle
 * -------------------------
 *   - accept (received → accepted)
 *       Atomic: flip inbox row to `accepted` AND flip prescription
 *       to `sent_to_pharmacy`. Both inserts run through the same
 *       `withTransaction` boundary; either both land or neither do.
 *       Emits `pharmacy.prescription_accepted`.
 *
 *   - reject (received → rejected)
 *       Atomic: flip inbox row to `rejected`. The prescription's own
 *       status stays at `signed` so the patient can re-route to a
 *       different pharmacy. Emits `pharmacy.prescription_rejected`.
 *
 * Both transitions are guarded by `WHERE status='received'` in the
 * repo, so concurrent accept/reject attempts produce a single winner
 * and the loser sees `null` → 409.
 *
 * `preparing | ready | dispensed | cancelled` transitions are out of
 * scope for PR 3.
 */

import type {
  PharmacyInboxItem,
  PharmacyInboxListItem,
  PharmacyInboxUploadTrustSummary,
  PreparationUploadedDocumentTrust,
  Prescription,
  PrescriptionItem,
  RejectPharmacyInboxBody,
} from "../types/index.ts";
import { PharmacyInboxRepository } from "../repositories/pharmacyInboxRepository.ts";
import { PrescriptionRepository } from "../repositories/prescriptionRepository.ts";
import { pharmacyShortageTransferRequestRepository } from "../repositories/pharmacyShortageTransferRequestRepository.ts";
import { OutboxRepository } from "../../shared/events/outboxRepository.ts";
import { logFhirAuditEvent } from "../../fhir/fhir.audit.ts";
import {
  PrescriptionDocumentPharmacyService,
  prescriptionDocumentPharmacyService,
} from "./prescriptionDocumentPharmacyService.ts";
import {
  enrichPrescriptionWithPartyDisplay,
  lookupUserProfileHints,
} from "./prescriptionPartyDisplay.ts";
import {
  type QueryRunner,
  withTransaction,
} from "../../../shared/services/transaction.ts";
import { PrescriptionServiceError } from "./errors.ts";
import type {
  PrescriptionActor,
  WithTransactionFn,
} from "./prescriptionService.ts";

const UUID_RE =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

const DEFAULT_LIST_LIMIT = 20;
const MAX_LIST_LIMIT = 100;

const PHARMACY_ROLES: ReadonlySet<string> = new Set([
  "pharmacist",
  "pharmacy_owner",
]);

function isUuid(v: unknown): v is string {
  return typeof v === "string" && UUID_RE.test(v.trim());
}

export interface ListPharmacyInboxQuery {
  /** Page size, 1..100. Default 20. */
  limit?: number | string | null;
  /** Filter to a single status. Default = no filter (all statuses). */
  status?: string | null;
}

export interface PharmacyInboxDetail {
  inbox: PharmacyInboxItem;
  prescription: Awaited<ReturnType<typeof enrichPrescriptionWithPartyDisplay>>;
  items: PrescriptionItem[];
}

export class PharmacyInboxService {
  constructor(
    private readonly inboxRepo: PharmacyInboxRepository =
      new PharmacyInboxRepository(),
    private readonly prescriptionRepo: PrescriptionRepository =
      new PrescriptionRepository(),
    private readonly outbox: OutboxRepository = new OutboxRepository(),
    private readonly auditFn: typeof logFhirAuditEvent = logFhirAuditEvent,
    private readonly txRunner: WithTransactionFn = withTransaction,
    private readonly documentTrustService: PrescriptionDocumentPharmacyService =
      prescriptionDocumentPharmacyService,
    private readonly lookupProfileHints: typeof lookupUserProfileHints =
      lookupUserProfileHints,
    private readonly enrichPrescription: typeof enrichPrescriptionWithPartyDisplay =
      enrichPrescriptionWithPartyDisplay,
  ) {}

  // ---------------------------------------------------------------------------
  // List + read
  // ---------------------------------------------------------------------------

  async list(
    actor: PrescriptionActor,
    query: ListPharmacyInboxQuery = {},
  ): Promise<{ items: PharmacyInboxListItem[] }> {
    this.requirePharmacyActor(actor);

    const limit = parseLimit(query.limit);
    const status = query.status ? parseStatus(query.status) : null;

    const items = await this.inboxRepo.listForPharmacy(actor.tenantId, {
      limit,
      status,
    });
    const enriched = await Promise.all(
      items.map(async (inbox) => ({
        ...inbox,
        uploadTrustSummary: await this.buildUploadTrustSummary(inbox),
        patientDisplayName: null as string | null,
      })),
    );
    const patientIds = [
      ...new Set(
        enriched.map((row) => row.patientId).filter((id): id is string =>
          Boolean(id)
        ),
      ),
    ];
    const patientHints = await this.lookupProfileHints(patientIds);
    return {
      items: enriched.map((row) => ({
        ...row,
        patientDisplayName: row.patientId
          ? patientHints.get(row.patientId)?.fullName ?? null
          : null,
      })),
    };
  }

  private async buildUploadTrustSummary(
    inbox: PharmacyInboxItem,
  ): Promise<PharmacyInboxUploadTrustSummary | null> {
    const trust = await this.documentTrustService.buildTrustSummaryForInbox(
      inbox,
    );
    if (!trust) return null;
    return {
      trustStatus: trust.trustStatus,
      doctorAttestationStatus: deriveDoctorAttestationStatus(trust),
    };
  }

  /**
   * Single inbox row scoped to the pharmacy. Returns prescription +
   * items in the same response so the pharmacy UI doesn't need a
   * second round-trip to render the order.
   */
  async getById(
    actor: PrescriptionActor,
    inboxId: string,
  ): Promise<PharmacyInboxDetail> {
    this.requirePharmacyActor(actor);

    if (!isUuid(inboxId)) {
      throw PrescriptionServiceError.badRequest(
        "invalid_inbox_id",
        "Inbox id must be a UUID.",
      );
    }

    const inbox = await this.inboxRepo.findById(inboxId);
    if (!inbox || inbox.pharmacyTenantId !== actor.tenantId) {
      // 404 (not 403) — pharmacies can't enumerate other pharmacies'
      // inboxes.
      throw PrescriptionServiceError.notFound(
        "inbox_not_found",
        "Pharmacy inbox row does not exist.",
      );
    }

    const prescription = await this.prescriptionRepo.findById(
      inbox.prescriptionId,
    );
    if (!prescription) {
      // Inbox row exists but prescription was deleted — should never
      // happen given the ON DELETE CASCADE, but defend anyway.
      throw PrescriptionServiceError.notFound(
        "prescription_not_found",
        "Underlying prescription no longer exists.",
      );
    }

    const allItems = await this.prescriptionRepo.listItems(prescription.id);
    const items = await this.filterItemsForTransferInbox(inbox, allItems);
    const enrichedPrescription = await this.enrichPrescription(
      prescription,
    );
    return { inbox, prescription: enrichedPrescription, items };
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

  // ---------------------------------------------------------------------------
  // Accept (received → accepted; prescription signed → sent_to_pharmacy)
  // ---------------------------------------------------------------------------

  async accept(
    actor: PrescriptionActor,
    inboxId: string,
  ): Promise<PharmacyInboxItem> {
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

    if (inbox.status !== "received") {
      throw PrescriptionServiceError.conflict(
        "invalid_inbox_status",
        `Inbox row is in status "${inbox.status}" and cannot be accepted.`,
        { currentStatus: inbox.status, expectedStatus: "received" },
      );
    }

    const acceptedAt = new Date().toISOString();

    return await this.txRunner(async (runner: QueryRunner) => {
      const updatedInbox = await this.inboxRepo.markAccepted(
        inboxId,
        {
          acceptedAt,
          acceptedByMembershipId: actor.membershipId ?? null,
        },
        runner,
      );
      if (!updatedInbox) {
        const current = await this.inboxRepo.findById(inboxId);
        throw PrescriptionServiceError.conflict(
          "concurrent_status_change",
          "Inbox row changed concurrently; please reload.",
          { currentStatus: current?.status ?? "unknown" },
        );
      }

      // Flip the underlying prescription. We rely on the guarded
      // transition (`signed → sent_to_pharmacy`); anything else is a
      // 409. This also protects against the patient cancelling the
      // prescription mid-accept — the prescription row would be in
      // 'cancelled' and the UPDATE would no-op.
      const updatedRx = await this.prescriptionRepo.markSentToPharmacy(
        updatedInbox.prescriptionId,
        runner,
      );
      if (!updatedRx) {
        const current = await this.prescriptionRepo.findById(
          updatedInbox.prescriptionId,
        );
        throw PrescriptionServiceError.conflict(
          "prescription_not_in_signed_state",
          `Prescription is in status "${current?.status ?? "unknown"}" and cannot be moved to sent_to_pharmacy.`,
          {
            currentStatus: current?.status ?? "unknown",
            expectedStatus: "signed",
          },
        );
      }

      await this.outbox.appendEvent(
        {
          eventType: "pharmacy.prescription_accepted",
          aggregateType: "prescription",
          aggregateId: updatedRx.id,
          tenantId: updatedRx.professionalTenantId,
          payload: {
            prescriptionId: updatedRx.id,
            inboxId: updatedInbox.id,
            pharmacyTenantId: updatedInbox.pharmacyTenantId,
            patientId: updatedRx.patientId,
            acceptedAt,
            previousPrescriptionStatus: "signed",
            newPrescriptionStatus: "sent_to_pharmacy",
          },
          metadata: {
            acceptedByUserId: actor.userId,
            acceptedByMembershipId: actor.membershipId ?? null,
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
          patientId: updatedRx.patientId,
          action: "update",
          resourceType: "Prescription",
          resourceId: updatedRx.id,
          purpose: "pharmacy.prescription_accepted",
          outcome: "success",
          ipAddress: actor.ipAddress,
          userAgent: actor.userAgent,
          prescriptionId: updatedRx.id,
          actorTenantId: actor.tenantId,
          actorRole: actor.role,
          metadata: {
            membershipId: actor.membershipId ?? null,
            inboxId: updatedInbox.id,
            pharmacyTenantId: updatedInbox.pharmacyTenantId,
            previousPrescriptionStatus: "signed",
            newPrescriptionStatus: "sent_to_pharmacy",
          },
        },
        { runner, propagateErrors: true },
      );

      return updatedInbox;
    });
  }

  // ---------------------------------------------------------------------------
  // Reject (received → rejected; prescription stays signed)
  // ---------------------------------------------------------------------------

  async reject(
    actor: PrescriptionActor,
    inboxId: string,
    body: RejectPharmacyInboxBody = {},
  ): Promise<PharmacyInboxItem> {
    this.requirePharmacyActor(actor);

    if (!isUuid(inboxId)) {
      throw PrescriptionServiceError.badRequest(
        "invalid_inbox_id",
        "Inbox id must be a UUID.",
      );
    }

    const reason = parseRejectReason(body?.reason);

    const inbox = await this.inboxRepo.findById(inboxId);
    if (!inbox || inbox.pharmacyTenantId !== actor.tenantId) {
      throw PrescriptionServiceError.notFound(
        "inbox_not_found",
        "Pharmacy inbox row does not exist.",
      );
    }

    if (inbox.status !== "received") {
      throw PrescriptionServiceError.conflict(
        "invalid_inbox_status",
        `Inbox row is in status "${inbox.status}" and cannot be rejected.`,
        { currentStatus: inbox.status, expectedStatus: "received" },
      );
    }

    const rejectedAt = new Date().toISOString();

    return await this.txRunner(async (runner: QueryRunner) => {
      const updatedInbox = await this.inboxRepo.markRejected(
        inboxId,
        {
          rejectedAt,
          rejectedByMembershipId: actor.membershipId ?? null,
          reason,
        },
        runner,
      );
      if (!updatedInbox) {
        const current = await this.inboxRepo.findById(inboxId);
        throw PrescriptionServiceError.conflict(
          "concurrent_status_change",
          "Inbox row changed concurrently; please reload.",
          { currentStatus: current?.status ?? "unknown" },
        );
      }

      await this.outbox.appendEvent(
        {
          eventType: "pharmacy.prescription_rejected",
          aggregateType: "prescription",
          aggregateId: updatedInbox.prescriptionId,
          // We re-fetch the prescription's tenant via the inbox row,
          // not via a DB read, by caching it on the inbox row at
          // routing time would be cleaner; for now read the
          // prescription explicitly to avoid stale denorm.
          tenantId: await this.tenantIdForPrescription(
            updatedInbox.prescriptionId,
          ),
          payload: {
            prescriptionId: updatedInbox.prescriptionId,
            inboxId: updatedInbox.id,
            pharmacyTenantId: updatedInbox.pharmacyTenantId,
            patientId: updatedInbox.patientId,
            rejectedAt,
            reason,
          },
          metadata: {
            rejectedByUserId: actor.userId,
            rejectedByMembershipId: actor.membershipId ?? null,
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
          patientId: updatedInbox.patientId ?? undefined,
          action: "update",
          resourceType: "Prescription",
          resourceId: updatedInbox.prescriptionId,
          purpose: "pharmacy.prescription_rejected",
          outcome: "success",
          ipAddress: actor.ipAddress,
          userAgent: actor.userAgent,
          prescriptionId: updatedInbox.prescriptionId,
          actorTenantId: actor.tenantId,
          actorRole: actor.role,
          metadata: {
            membershipId: actor.membershipId ?? null,
            inboxId: updatedInbox.id,
            pharmacyTenantId: updatedInbox.pharmacyTenantId,
            reason,
          },
        },
        { runner, propagateErrors: true },
      );

      return updatedInbox;
    });
  }

  // ---------------------------------------------------------------------------
  // Guards / helpers
  // ---------------------------------------------------------------------------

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

  /**
   * Lookup helper for the reject path so the outbox event's
   * `tenantId` matches the prescription's professional tenant
   * (mirrors how routing/accept derive it). Outside a tx — the
   * prescription row isn't being mutated.
   */
  private async tenantIdForPrescription(
    prescriptionId: string,
  ): Promise<string> {
    const rx = await this.prescriptionRepo.findById(prescriptionId);
    // `findById` failure here would be highly unusual (the inbox row
    // is FK'd CASCADE to prescriptions, so we just read it). If it
    // happens, fall back to a placeholder so the outbox INSERT can
    // still proceed; downstream tooling treats `unknown-tenant` as a
    // marker for orphaned events.
    return rx?.professionalTenantId ?? "unknown-tenant";
  }
}

function deriveDoctorAttestationStatus(
  trust: PreparationUploadedDocumentTrust,
): "attested" | "declined" | "pending" | null {
  if (trust.doctorAttestation) {
    const status = trust.doctorAttestation.status.toLowerCase();
    if (status === "attested") return "attested";
    if (status === "declined") return "declined";
    return "pending";
  }
  if (trust.trustStatus === "DOCTOR_ATTESTED") return "attested";
  if (trust.trustStatus === "DOCTOR_ATTESTATION_REQUESTED") return "pending";
  return null;
}

function parseLimit(raw: ListPharmacyInboxQuery["limit"]): number {
  if (raw == null) return DEFAULT_LIST_LIMIT;
  const n = typeof raw === "number" ? raw : Number.parseInt(String(raw), 10);
  if (!Number.isFinite(n) || !Number.isInteger(n) || n < 1) {
    throw PrescriptionServiceError.badRequest(
      "invalid_limit",
      `limit must be an integer in [1, ${MAX_LIST_LIMIT}].`,
    );
  }
  if (n > MAX_LIST_LIMIT) {
    throw PrescriptionServiceError.badRequest(
      "invalid_limit",
      `limit must be ≤ ${MAX_LIST_LIMIT}.`,
    );
  }
  return n;
}

const ALL_INBOX_STATUSES = new Set([
  "received",
  "accepted",
  "rejected",
  "preparing",
  "ready",
  "dispensed",
  "cancelled",
]);

function parseStatus(raw: string): import("../types/index.ts").PharmacyInboxStatus {
  const v = String(raw).toLowerCase();
  if (!ALL_INBOX_STATUSES.has(v)) {
    throw PrescriptionServiceError.badRequest(
      "invalid_status",
      `status must be one of: ${[...ALL_INBOX_STATUSES].join(", ")}.`,
    );
  }
  return v as import("../types/index.ts").PharmacyInboxStatus;
}

function parseRejectReason(raw: unknown): string | null {
  if (raw == null) return null;
  if (typeof raw !== "string") {
    throw PrescriptionServiceError.badRequest(
      "invalid_reason",
      "reason must be a string when provided.",
    );
  }
  const trimmed = raw.trim();
  if (trimmed.length === 0) return null;
  if (trimmed.length > 1000) {
    throw PrescriptionServiceError.badRequest(
      "reason_too_long",
      "reason must be ≤ 1000 characters.",
    );
  }
  return trimmed;
}

export const pharmacyInboxService = new PharmacyInboxService();
