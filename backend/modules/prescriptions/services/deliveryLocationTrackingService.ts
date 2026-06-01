/**
 * Live GPS tracking — courier ingest, provider latest/history, patient view.
 * No prescription or medication fields in any response.
 */

import {
  clientIpForAudit,
  recordAuditEvent,
} from "../../auth/services/auditEventService.ts";
import {
  deliveryLocationUpdateRepository,
  type DeliveryLocationUpdateRepository,
} from "../repositories/deliveryLocationUpdateRepository.ts";
import {
  DeliveryOperationalQueryRepository,
} from "../repositories/deliveryRepository.ts";
import {
  pharmacyOrderRepository,
  type PharmacyOrderRepository,
} from "../repositories/pharmacyOrderRepository.ts";
import type { DeliveryActor } from "../types/deliveryActor.ts";
import type {
  DeliveryLocationBroadcastPayload,
  DeliveryLocationHistoryResponse,
  DeliveryLocationLatestResponse,
  DeliveryLocationPoint,
  PatientDeliveryTrackingView,
  PostDeliveryLocationBody,
} from "../types/deliveryLocationTracking.ts";
import type { Delivery } from "../types/delivery.ts";
import { PrescriptionServiceError } from "./errors.ts";
import {
  deliveryGovernanceService,
  type DeliveryGovernanceService,
} from "./deliveryGovernanceService.ts";
import {
  isDeliveryActiveForLocationTracking,
  maskCourierDisplayName,
  validateCoordinates,
} from "./deliveryLocationTrackingRules.ts";
import { assertNoClinicalLeak } from "./deliveryLogisticsMapper.ts";
import {
  deliveryRouteEstimateService,
  type DeliveryRouteEstimateService,
} from "./deliveryRouteEstimateService.ts";

const FORBIDDEN_TRACKING_PAYLOAD_KEYS = [
  "medication",
  "prescription",
  "diagnosis",
  "patientAddress",
  "patientPhone",
  "items",
  "amount",
];

function assertTrackingPayloadSafe(payload: Record<string, unknown>): void {
  assertNoClinicalLeak(payload);
  for (const key of Object.keys(payload)) {
    const lower = key.toLowerCase();
    if (
      FORBIDDEN_TRACKING_PAYLOAD_KEYS.some((f) => lower.includes(f.toLowerCase()))
    ) {
      throw new Error(`tracking payload leak guard: forbidden key ${key}`);
    }
  }
}

/** Patient tracking may include orderId; still blocks clinical fields. */
function assertPatientTrackingPayloadSafe(payload: Record<string, unknown>): void {
  const json = JSON.stringify(payload).toLowerCase();
  const forbidden = [
    "medication",
    "prescription",
    "diagnosis",
    "patientaddress",
    "patientphone",
    "patientname",
    "adherence",
  ];
  for (const key of forbidden) {
    if (json.includes(key)) {
      throw new Error(`patient_tracking_leak:${key}`);
    }
  }
}

function parseOptionalNumber(
  value: unknown,
  field: string,
): number | null {
  if (value == null) return null;
  const n = Number(value);
  if (!Number.isFinite(n)) {
    throw PrescriptionServiceError.badRequest(
      "invalid_number",
      `${field} must be a finite number.`,
    );
  }
  return n;
}

function parseRecordedAt(raw: string | null | undefined): string {
  if (!raw?.trim()) return new Date().toISOString();
  const ms = Date.parse(raw);
  if (!Number.isFinite(ms)) {
    throw PrescriptionServiceError.badRequest(
      "invalid_recorded_at",
      "recordedAt must be a valid ISO timestamp.",
    );
  }
  const ageMs = Date.now() - ms;
  if (ageMs > 10 * 60 * 1000) {
    throw PrescriptionServiceError.badRequest(
      "stale_recorded_at",
      "recordedAt is too far in the past.",
    );
  }
  if (ms > Date.now() + 60_000) {
    throw PrescriptionServiceError.badRequest(
      "future_recorded_at",
      "recordedAt cannot be in the future.",
    );
  }
  return new Date(ms).toISOString();
}

function toBroadcastPayload(
  deliveryId: string,
  point: DeliveryLocationPoint,
): DeliveryLocationBroadcastPayload {
  const payload = {
    deliveryId,
    latitude: point.latitude,
    longitude: point.longitude,
    accuracyMeters: point.accuracyMeters,
    heading: point.heading,
    speedMps: point.speedMps,
    recordedAt: point.recordedAt,
  };
  assertTrackingPayloadSafe(payload as unknown as Record<string, unknown>);
  return payload;
}

export class DeliveryLocationTrackingService {
  constructor(
    private readonly operationalQuery: DeliveryOperationalQueryRepository =
      new DeliveryOperationalQueryRepository(),
    private readonly locationRepo: DeliveryLocationUpdateRepository =
      deliveryLocationUpdateRepository,
    private readonly governance: DeliveryGovernanceService =
      deliveryGovernanceService,
    private readonly orderRepo: Pick<PharmacyOrderRepository, "findById"> =
      pharmacyOrderRepository,
    private readonly routeEstimates: DeliveryRouteEstimateService =
      deliveryRouteEstimateService,
    private readonly auditFn: typeof recordAuditEvent = recordAuditEvent,
  ) {}

  async postCourierLocation(
    actor: DeliveryActor,
    deliveryId: string,
    body: PostDeliveryLocationBody,
  ): Promise<DeliveryLocationBroadcastPayload> {
    if (actor.role !== "delivery_courier") {
      throw PrescriptionServiceError.forbidden(
        "courier_only",
        "Only assigned couriers can post live location updates.",
      );
    }
    await this.governance.requirePolicyAccepted(actor);

    const row = await this.requireCourierAssignedRow(actor, deliveryId);
    const delivery = row.delivery;

    if (!isDeliveryActiveForLocationTracking(delivery)) {
      throw PrescriptionServiceError.conflict(
        "tracking_not_active",
        "Live tracking is not allowed for this delivery status.",
        { status: delivery.status },
      );
    }

    const coord = validateCoordinates(body.latitude, body.longitude);
    if (!coord.ok) {
      throw PrescriptionServiceError.badRequest(
        "invalid_coordinates",
        coord.reason,
      );
    }

    const point = await this.locationRepo.insert({
      deliveryId,
      deliveryProviderTenantId: actor.deliveryTenantId,
      courierUserId: actor.userId,
      courierMembershipId: actor.membershipId,
      latitude: body.latitude,
      longitude: body.longitude,
      accuracyMeters: parseOptionalNumber(body.accuracyMeters, "accuracyMeters"),
      heading: parseOptionalNumber(body.heading, "heading"),
      speedMps: parseOptionalNumber(body.speedMps, "speedMps"),
      recordedAt: parseRecordedAt(body.recordedAt),
    });

    await this.auditFn({
      userId: actor.userId,
      tenantId: actor.deliveryTenantId,
      membershipId: actor.membershipId,
      role: actor.role,
      action: "delivery.location_updated",
      resourceType: "deliveries",
      resourceId: deliveryId,
      outcome: "success",
      ipAddress: clientIpForAudit(actor.ipAddress),
      userAgent: actor.userAgent ?? null,
      requestId: actor.requestId ?? null,
      metadata: {
        latitude: point.latitude,
        longitude: point.longitude,
        recordedAt: point.recordedAt,
      },
    });

    void this.routeEstimates.refreshAfterLocationUpdate(
      deliveryId,
      delivery.promisedBy,
    );

    const broadcast = toBroadcastPayload(deliveryId, point);
    // WebSocket fan-out (delivery.location_updated) — next PR.
    return broadcast;
  }

  async getLatestForProvider(
    actor: DeliveryActor,
    deliveryId: string,
  ): Promise<DeliveryLocationLatestResponse> {
    await this.governance.requirePolicyAccepted(actor);
    const row = await this.requireProviderAccessRow(actor, deliveryId);
    const trackingActive = isDeliveryActiveForLocationTracking(row.delivery);
    const location = await this.locationRepo.findLatestByDeliveryId(deliveryId);
    const response = {
      deliveryId,
      trackingActive,
      location,
    };
    assertTrackingPayloadSafe(response as unknown as Record<string, unknown>);
    return response;
  }

  async getHistoryForProvider(
    actor: DeliveryActor,
    deliveryId: string,
    limit: number,
  ): Promise<DeliveryLocationHistoryResponse> {
    if (actor.role === "delivery_courier") {
      throw PrescriptionServiceError.forbidden(
        "history_denied",
        "Couriers cannot read location history.",
      );
    }
    await this.governance.requirePolicyAccepted(actor);
    const row = await this.requireProviderAccessRow(actor, deliveryId);
    const trackingActive = isDeliveryActiveForLocationTracking(row.delivery);
    const items = await this.locationRepo.listRecentByDeliveryId(
      deliveryId,
      limit,
    );
    const response = { deliveryId, trackingActive, items };
    assertTrackingPayloadSafe(response as unknown as Record<string, unknown>);
    return response;
  }

  async getPatientTracking(
    patientUserId: string,
    deliveryId: string,
  ): Promise<PatientDeliveryTrackingView> {
    const row = await this.operationalQuery.findOperationalRowById(deliveryId);
    if (!row) {
      throw PrescriptionServiceError.notFound(
        "delivery_not_found",
        "Delivery not found.",
      );
    }

    const order = await this.orderRepo.findById(row.delivery.orderId);
    if (!order || order.patientId !== patientUserId) {
      throw PrescriptionServiceError.notFound(
        "delivery_not_found",
        "Delivery not found.",
      );
    }

    const trackingActive = isDeliveryActiveForLocationTracking(row.delivery);
    const lastLocation = await this.locationRepo.findLatestByDeliveryId(
      deliveryId,
    );

    const eta = await this.routeEstimates.getPatientEtaSummary(
      patientUserId,
      deliveryId,
    );

    const meta = row.packageMetadata ?? {};
    const response: PatientDeliveryTrackingView = {
      deliveryId,
      orderId: row.delivery.orderId,
      deliveryStatus: row.delivery.status,
      packageStatus: row.packageStatus as PatientDeliveryTrackingView["packageStatus"],
      trackingActive,
      trackingStoppedReason: patientStoppedReason(row.delivery, lastLocation),
      lastLocation,
      courierLabel: maskCourierDisplayName(row.assignedCourierDisplayName),
      eta,
      pharmacyPickupLabel: typeof meta.pharmacyPickupLabel === "string"
        ? meta.pharmacyPickupLabel
        : row.pharmacyTenantName,
      deliveryAreaLabel: typeof meta.deliveryAreaLabel === "string"
        ? meta.deliveryAreaLabel
        : null,
    };
    assertPatientTrackingPayloadSafe(
      response as unknown as Record<string, unknown>,
    );
    return response;
  }

  private async requireCourierAssignedRow(
    actor: DeliveryActor,
    deliveryId: string,
  ) {
    const row = await this.operationalQuery.findOperationalRowById(deliveryId);
    if (!row) {
      throw PrescriptionServiceError.notFound(
        "delivery_not_found",
        "Delivery not found.",
      );
    }
    if (row.delivery.deliveryProviderId !== actor.deliveryProviderId) {
      throw PrescriptionServiceError.forbidden(
        "delivery_access_denied",
        "Delivery belongs to another provider.",
      );
    }
    if (row.delivery.assignedCourierUserId !== actor.userId) {
      throw PrescriptionServiceError.forbidden(
        "delivery_not_assigned_to_courier",
        "You are not the assigned courier for this delivery.",
      );
    }
    if (!row.delivery.assignmentConfirmedAt) {
      throw PrescriptionServiceError.conflict(
        "assignment_not_confirmed",
        "Confirm assignment before starting live tracking.",
      );
    }
    return row;
  }

  private async requireProviderAccessRow(
    actor: DeliveryActor,
    deliveryId: string,
  ) {
    const row = await this.operationalQuery.findOperationalRowById(deliveryId);
    if (!row) {
      throw PrescriptionServiceError.notFound(
        "delivery_not_found",
        "Delivery not found.",
      );
    }
    if (row.delivery.deliveryProviderId !== actor.deliveryProviderId) {
      throw PrescriptionServiceError.forbidden(
        "delivery_access_denied",
        "Delivery belongs to another provider.",
      );
    }
    if (
      actor.role === "delivery_courier" &&
      row.delivery.assignedCourierUserId !== actor.userId
    ) {
      throw PrescriptionServiceError.forbidden(
        "delivery_not_assigned_to_courier",
        "This delivery is assigned to another courier.",
      );
    }
    return row;
  }
}

function patientStoppedReason(
  delivery: Delivery,
  lastLocation: DeliveryLocationPoint | null,
): PatientDeliveryTrackingView["trackingStoppedReason"] {
  if (delivery.status === "delivered") return "delivered";
  if (delivery.status === "failed") return "failed";
  if (delivery.status === "returned_to_pharmacy") return "returned";
  if (!lastLocation) return "not_started";
  return null;
}

export const deliveryLocationTrackingService =
  new DeliveryLocationTrackingService();
