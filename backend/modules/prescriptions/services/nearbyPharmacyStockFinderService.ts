/**
 * PR2 — nearby Mediloop pharmacy stock finder for remaining prescription items.
 *
 * Runs only after explicit patient consent (`request_other_pharmacy`).
 * No prescription transfer, no candidate pharmacy notification, no cross-tenant
 * prescription sharing in this PR.
 */

import { logFhirAuditEvent } from "../../fhir/fhir.audit.ts";
import { OutboxRepository } from "../../shared/events/outboxRepository.ts";
import { haversineDistanceKm } from "../../../shared/utils/haversine.ts";
import {
  type QueryRunner,
  withTransaction,
} from "../../../shared/services/transaction.ts";
import {
  NearbyPharmacyStockRepository,
  nearbyPharmacyStockRepository,
} from "../repositories/nearbyPharmacyStockRepository.ts";
import { PharmacyOrderRepository } from "../repositories/pharmacyOrderRepository.ts";
import {
  PharmacyShortageNotificationRepository,
  pharmacyShortageNotificationRepository,
} from "../repositories/pharmacyShortageNotificationRepository.ts";
import {
  PharmacyShortageTransferCandidateRepository,
  pharmacyShortageTransferCandidateRepository,
} from "../repositories/pharmacyShortageTransferCandidateRepository.ts";
import type {
  NearbyPharmacyCandidate,
  NearbyPharmacyStockLookupResult,
} from "../types/nearbyPharmacyStock.ts";
import type {
  PharmacyShortageNotification,
  PharmacyShortageReason,
} from "../types/pharmacyShortageNotification.ts";
import type { PharmacyShortageTransferMatchType } from "../types/pharmacyShortageTransferCandidate.ts";
import { PrescriptionServiceError } from "./errors.ts";
import type {
  PrescriptionActor,
  WithTransactionFn,
} from "./prescriptionService.ts";

const UUID_RE =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

const PATIENT_ROLES: ReadonlySet<string> = new Set(["patient"]);

const CONSENT_ALLOWED_REASONS: ReadonlySet<PharmacyShortageReason> = new Set([
  "out_of_stock",
  "partial_stock",
  "under_order",
  "discontinued",
  "unavailable",
]);

const DEFAULT_RADIUS_KM = 10;
const FALLBACK_RADIUS_KM = 25;

export interface NearbyPharmacyLookupOptions {
  radiusKm?: number;
  includePartial?: boolean;
  anchorLat?: number;
  anchorLng?: number;
}

function isUuid(v: unknown): v is string {
  return typeof v === "string" && UUID_RE.test(v.trim());
}

function roundKm(value: number): number {
  return Math.round(value * 10) / 10;
}

function deriveMatchType(
  availableItemCount: number,
  totalItemCount: number,
): PharmacyShortageTransferMatchType {
  if (availableItemCount <= 0) return "unknown_stock";
  if (availableItemCount >= totalItemCount) return "all_items_available";
  return "partial_items_available";
}

function toCandidate(
  row: {
    pharmacyTenantId: string;
    pharmacyName: string;
    addressSummary: string | null;
    visitLat: number;
    visitLng: number;
    availableItemCount: number;
    totalItemCount: number;
  },
  distanceKm: number,
): NearbyPharmacyCandidate {
  const missingItemCount = row.totalItemCount - row.availableItemCount;
  const matchType = deriveMatchType(
    row.availableItemCount,
    row.totalItemCount,
  );
  const estimatedAvailability = matchType === "all_items_available"
    ? "in_stock"
    : matchType === "partial_items_available"
    ? "partial"
    : "unknown";

  return {
    pharmacyTenantId: row.pharmacyTenantId,
    pharmacyName: row.pharmacyName,
    distanceKm: roundKm(distanceKm),
    matchType,
    availableItemCount: row.availableItemCount,
    missingItemCount,
    totalItemCount: row.totalItemCount,
    estimatedAvailability,
    addressSummary: row.addressSummary,
    openingStatus: null,
    deliveryAvailable: null,
    selectAction: "select_candidate_intent",
  };
}

function compareCandidates(a: NearbyPharmacyCandidate, b: NearbyPharmacyCandidate): number {
  const matchRank = (m: PharmacyShortageTransferMatchType) =>
    m === "all_items_available" ? 0 : m === "partial_items_available" ? 1 : 2;
  const rankDiff = matchRank(a.matchType) - matchRank(b.matchType);
  if (rankDiff !== 0) return rankDiff;
  return a.distanceKm - b.distanceKm;
}

export class NearbyPharmacyStockFinderService {
  constructor(
    private readonly shortageRepo: PharmacyShortageNotificationRepository =
      pharmacyShortageNotificationRepository,
    private readonly stockRepo: NearbyPharmacyStockRepository =
      nearbyPharmacyStockRepository,
    private readonly orderRepo: PharmacyOrderRepository =
      new PharmacyOrderRepository(),
    private readonly candidateRepo: PharmacyShortageTransferCandidateRepository =
      pharmacyShortageTransferCandidateRepository,
    private readonly outbox: OutboxRepository = new OutboxRepository(),
    private readonly auditFn: typeof logFhirAuditEvent = logFhirAuditEvent,
    private readonly txRunner: WithTransactionFn = withTransaction,
  ) {}

  async findNearbyPharmaciesForRemainingItems(
    actor: PrescriptionActor,
    notificationId: string,
    options: NearbyPharmacyLookupOptions = {},
  ): Promise<NearbyPharmacyStockLookupResult> {
    this.requirePatientActor(actor);
    if (!isUuid(notificationId)) {
      throw PrescriptionServiceError.badRequest(
        "invalid_notification_id",
        "Notification id must be a UUID.",
      );
    }

    const notification = await this.shortageRepo.findById(notificationId);
    await this.assertConsent(actor, notification);

    const built = await this.buildLookup(
      actor.userId,
      notification!,
      notificationId,
      options,
    );

    await this.txRunner(async (runner: QueryRunner) => {
      for (const candidate of built.ranked) {
        await this.candidateRepo.insertSuggested(
          {
            shortageNotificationId: notificationId,
            patientUserId: actor.userId,
            candidatePharmacyTenantId: candidate.pharmacyTenantId,
            matchType: candidate.matchType,
            distanceKm: candidate.distanceKm,
          },
          runner,
        );
      }

      await this.outbox.appendEvent(
        {
          eventType: "pharmacy.nearby_stock_lookup_performed",
          aggregateType: "pharmacy_shortage_notification",
          aggregateId: notificationId,
          tenantId: notification!.pharmacyTenantId,
          payload: {
            notificationId,
            prescriptionId: notification!.prescriptionId,
            patientId: actor.userId,
            pharmacyTenantId: notification!.pharmacyTenantId,
            searchRadiusKm: built.searchRadiusKm,
            resultCount: built.ranked.length,
            remainingItemCount: built.remainingItemCount,
          },
          metadata: {
            performedByUserId: actor.userId,
            requestId: actor.requestId ?? null,
          },
          correlationId: actor.requestId ?? null,
        },
        runner,
      );

      await this.auditFn(
        {
          actorUserId: actor.userId,
          tenantId: notification!.pharmacyTenantId,
          patientId: actor.userId,
          action: "read",
          resourceType: "PharmacyNearbyStockLookup",
          resourceId: notificationId,
          purpose: "pharmacy.nearby_stock_lookup_performed",
          outcome: "success",
          ipAddress: actor.ipAddress,
          userAgent: actor.userAgent,
          prescriptionId: notification!.prescriptionId,
          actorTenantId: undefined,
          actorRole: actor.role,
          metadata: {
            searchRadiusKm: built.searchRadiusKm,
            resultCount: built.ranked.length,
          },
        },
        { runner },
      );
    });

    return this.toLookupResult(
      notificationId,
      built,
      await this.candidateRepo.findSelectedByNotification(
        notificationId,
        actor.userId,
      ),
    );
  }

  async selectTransferCandidate(
    actor: PrescriptionActor,
    notificationId: string,
    candidatePharmacyTenantId: string,
    options: NearbyPharmacyLookupOptions = {},
  ): Promise<{ candidatePharmacyTenantId: string }> {
    this.requirePatientActor(actor);
    if (!isUuid(notificationId) || !isUuid(candidatePharmacyTenantId)) {
      throw PrescriptionServiceError.badRequest(
        "invalid_id",
        "Notification and candidate pharmacy ids must be UUIDs.",
      );
    }

    const notification = await this.shortageRepo.findById(notificationId);
    await this.assertConsent(actor, notification);

    const built = await this.buildLookup(
      actor.userId,
      notification!,
      notificationId,
      options,
    );

    const match = built.ranked.find((c) =>
      c.pharmacyTenantId === candidatePharmacyTenantId
    );
    if (!match) {
      throw PrescriptionServiceError.badRequest(
        "invalid_candidate_pharmacy",
        "Selected pharmacy is not an eligible nearby candidate.",
      );
    }

    await this.candidateRepo.selectCandidate({
      shortageNotificationId: notificationId,
      patientUserId: actor.userId,
      candidatePharmacyTenantId,
      matchType: match.matchType,
      distanceKm: match.distanceKm,
    });

    await this.auditFn({
      actorUserId: actor.userId,
      tenantId: notification!.pharmacyTenantId,
      patientId: actor.userId,
      action: "update",
      resourceType: "PharmacyShortageTransferCandidate",
      resourceId: notificationId,
      purpose: "pharmacy.transfer_candidate.selected",
      outcome: "success",
      ipAddress: actor.ipAddress,
      userAgent: actor.userAgent,
      prescriptionId: notification!.prescriptionId,
      actorTenantId: undefined,
      actorRole: actor.role,
      metadata: {
        candidatePharmacyTenantId,
        matchType: match.matchType,
      },
    });

    return { candidatePharmacyTenantId };
  }

  private async buildLookup(
    patientUserId: string,
    notification: PharmacyShortageNotification,
    notificationId: string,
    options: NearbyPharmacyLookupOptions,
  ): Promise<{
    anchor: { lat: number; lng: number };
    searchRadiusKm: number;
    ranked: NearbyPharmacyCandidate[];
    remainingItemCount: number;
  }> {
    const anchor = await this.resolveAnchor(
      notification.pharmacyTenantId,
      options.anchorLat,
      options.anchorLng,
    );

    const remainingItems = await this.stockRepo.listRemainingItemsForLookup(
      patientUserId,
      notificationId,
      notification.pharmacyOrderId,
    );
    if (remainingItems.length === 0) {
      throw PrescriptionServiceError.conflict(
        "no_remaining_items",
        "No remaining items eligible for nearby stock lookup.",
      );
    }

    const codes = remainingItems.map((item) => ({
      code: item.medicationCode,
      codeSystem: item.medicationCodeSystem,
    }));

    const includePartial = options.includePartial !== false;
    let searchRadiusKm = normalizeRadius(options.radiusKm) ?? DEFAULT_RADIUS_KM;

    let ranked = await this.searchAndRank(
      notification.pharmacyTenantId,
      codes,
      anchor,
      searchRadiusKm,
      includePartial,
    );

    if (ranked.length === 0 && searchRadiusKm < FALLBACK_RADIUS_KM) {
      searchRadiusKm = FALLBACK_RADIUS_KM;
      ranked = await this.searchAndRank(
        notification.pharmacyTenantId,
        codes,
        anchor,
        searchRadiusKm,
        includePartial,
      );
    }

    return {
      anchor,
      searchRadiusKm,
      ranked,
      remainingItemCount: remainingItems.length,
    };
  }

  private toLookupResult(
    notificationId: string,
    built: {
      anchor: { lat: number; lng: number };
      searchRadiusKm: number;
      ranked: NearbyPharmacyCandidate[];
    },
    selected: { candidatePharmacyTenantId: string } | null,
  ): NearbyPharmacyStockLookupResult {
    const allItemsAvailable = built.ranked.filter((c) =>
      c.matchType === "all_items_available"
    );
    const partialItemsAvailable = built.ranked.filter((c) =>
      c.matchType === "partial_items_available"
    );

    return {
      notificationId,
      searchRadiusKm: built.searchRadiusKm,
      anchorLat: built.anchor.lat,
      anchorLng: built.anchor.lng,
      allItemsAvailable,
      partialItemsAvailable,
      selectedCandidatePharmacyTenantId: selected?.candidatePharmacyTenantId ??
        null,
    };
  }

  private async searchAndRank(
    excludePharmacyTenantId: string,
    codes: ReadonlyArray<{ code: string; codeSystem: string }>,
    anchor: { lat: number; lng: number },
    radiusKm: number,
    includePartial: boolean,
  ): Promise<NearbyPharmacyCandidate[]> {
    const aggregates = await this.stockRepo.aggregateStockAcrossPharmacies(
      excludePharmacyTenantId,
      codes as never,
    );

    const withinRadius = aggregates
      .filter((row) => row.pharmacyTenantId !== excludePharmacyTenantId)
      .map((row) => ({
        row,
        distanceKm: haversineDistanceKm(
          anchor.lat,
          anchor.lng,
          row.visitLat,
          row.visitLng,
        ),
      }))
      .filter(({ distanceKm }) => distanceKm <= radiusKm)
      .map(({ row, distanceKm }) => toCandidate(row, distanceKm));

    const filtered = withinRadius.filter((candidate) => {
      if (candidate.matchType === "all_items_available") return true;
      if (candidate.matchType === "partial_items_available") {
        return includePartial;
      }
      return false;
    });

    return filtered.sort(compareCandidates);
  }

  private async assertConsent(
    actor: PrescriptionActor,
    notification: PharmacyShortageNotification | null,
  ): Promise<void> {
    if (!notification || notification.patientUserId !== actor.userId) {
      throw PrescriptionServiceError.notFound(
        "shortage_notification_not_found",
        "Shortage notification does not exist.",
      );
    }

    if (notification.pharmacyOrderId) {
      const order = await this.orderRepo.findById(notification.pharmacyOrderId);
      if (!order || order.patientId !== actor.userId) {
        throw PrescriptionServiceError.notFound(
          "order_not_found",
          "Prescription order does not exist.",
        );
      }
    }

    if (
      notification.patientChoice !== "request_other_pharmacy" ||
      notification.status !== "acknowledged"
    ) {
      throw PrescriptionServiceError.forbidden(
        "consent_required",
        "Nearby stock lookup requires an acknowledged request for another pharmacy option.",
      );
    }

    if (!CONSENT_ALLOWED_REASONS.has(notification.reason)) {
      throw PrescriptionServiceError.forbidden(
        "consent_required",
        "This shortage reason is not eligible for nearby pharmacy lookup.",
      );
    }
  }

  private async resolveAnchor(
    originalPharmacyTenantId: string,
    anchorLat?: number,
    anchorLng?: number,
  ): Promise<{ lat: number; lng: number }> {
    if (
      anchorLat != null &&
      anchorLng != null &&
      Number.isFinite(anchorLat) &&
      Number.isFinite(anchorLng)
    ) {
      return { lat: anchorLat, lng: anchorLng };
    }

    const pharmacyAnchor = await this.stockRepo.findPharmacyAnchor(
      originalPharmacyTenantId,
    );
    if (pharmacyAnchor) return pharmacyAnchor;

    throw PrescriptionServiceError.badRequest(
      "missing_search_anchor",
      "Provide anchorLat and anchorLng when pharmacy location is unavailable.",
    );
  }

  private requirePatientActor(actor: PrescriptionActor): void {
    if (!actor.userId) {
      throw PrescriptionServiceError.unauthorized(
        "missing_actor",
        "Authentication required.",
      );
    }
    if (!PATIENT_ROLES.has(actor.role)) {
      throw PrescriptionServiceError.forbidden(
        "role_cannot_lookup_nearby_stock",
        "Patient role required.",
      );
    }
  }
}

function normalizeRadius(value: unknown): number | null {
  if (value == null) return null;
  const n = Number(value);
  if (!Number.isFinite(n) || n <= 0 || n > 100) return null;
  return n;
}

export const nearbyPharmacyStockFinderService =
  new NearbyPharmacyStockFinderService();
