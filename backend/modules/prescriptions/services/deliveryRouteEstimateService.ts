/**
 * Route / ETA computation — non-blocking; failures yield unavailable.
 */

import {
  deliveryLocationUpdateRepository,
} from "../repositories/deliveryLocationUpdateRepository.ts";
import {
  DeliveryOperationalQueryRepository,
} from "../repositories/deliveryRepository.ts";
import {
  deliveryRouteEstimateRepository,
  type DeliveryRouteEstimateRepository,
} from "../repositories/deliveryRouteEstimateRepository.ts";
import type { DeliveryActor } from "../types/deliveryActor.ts";
import type {
  DeliveryRouteEstimateView,
  GeoPoint,
  PatientDeliveryEtaSummary,
} from "../types/deliveryRouting.ts";
import {
  pharmacyOrderRepository,
  type PharmacyOrderRepository,
} from "../repositories/pharmacyOrderRepository.ts";
import { PrescriptionServiceError } from "./errors.ts";
import {
  deliveryGovernanceService,
  type DeliveryGovernanceService,
} from "./deliveryGovernanceService.ts";
import {
  computeEtaVsPromisedStatus,
  formatEstimatedArrivalLabel,
  formatEtaLabel,
  remainingSecondsFromArrival,
} from "./deliveryEtaStatusService.ts";
import {
  buildNavigationLinks,
  resolveRouteEndpoints,
} from "./deliveryRouteEndpoints.ts";
import {
  createDeliveryRoutingProvider,
} from "./routing/createDeliveryRoutingProvider.ts";
import type { DeliveryRoutingProvider } from "./routing/deliveryRoutingProvider.ts";
import { assertNoClinicalLeak } from "./deliveryLogisticsMapper.ts";

const STALE_MS = 10 * 60 * 1000;

function assertRoutePayloadSafe(payload: Record<string, unknown>): void {
  const json = JSON.stringify(payload).toLowerCase();
  for (const key of [
    "medication",
    "prescription",
    "diagnosis",
    "adherence",
  ]) {
    if (json.includes(key)) throw new Error(`route_estimate_leak:${key}`);
  }
}

function rowToView(
  deliveryId: string,
  row: Awaited<
    ReturnType<DeliveryRouteEstimateRepository["findByDeliveryId"]>
  >,
  destination: GeoPoint | null,
  promisedBy: string | null,
): DeliveryRouteEstimateView {
  if (!row || row.etaConfidence === "unavailable") {
    const view: DeliveryRouteEstimateView = {
      deliveryId,
      estimatedDistanceMeters: null,
      estimatedDurationSeconds: null,
      estimatedArrivalAt: null,
      etaConfidence: "unavailable",
      etaStatus: "unavailable",
      routingProvider: "unavailable",
      routePolyline: null,
      computedAt: row?.computedAt ?? null,
      etaLabel: "ETA not available yet",
      remainingDistanceMeters: null,
      remainingDurationSeconds: null,
      navigation: buildNavigationLinks(destination),
    };
    assertRoutePayloadSafe(view as unknown as Record<string, unknown>);
    return view;
  }

  const remainingDurationSeconds = remainingSecondsFromArrival(
    row.estimatedArrivalAt,
  );
  const etaStatus = computeEtaVsPromisedStatus({
    estimatedArrivalAt: row.estimatedArrivalAt,
    promisedBy,
  });

  const view: DeliveryRouteEstimateView = {
    deliveryId,
    estimatedDistanceMeters: row.estimatedDistanceMeters,
    estimatedDurationSeconds: row.estimatedDurationSeconds,
    estimatedArrivalAt: row.estimatedArrivalAt,
    etaConfidence: "estimated",
    etaStatus,
    routingProvider: row.routingProvider as DeliveryRouteEstimateView["routingProvider"],
    routePolyline: row.routePolyline,
    computedAt: row.computedAt,
    etaLabel: formatEtaLabel(remainingDurationSeconds, "estimated"),
    remainingDistanceMeters: row.estimatedDistanceMeters,
    remainingDurationSeconds,
    navigation: buildNavigationLinks(destination),
  };
  assertRoutePayloadSafe(view as unknown as Record<string, unknown>);
  return view;
}

export class DeliveryRouteEstimateService {
  constructor(
    private readonly operationalQuery: DeliveryOperationalQueryRepository =
      new DeliveryOperationalQueryRepository(),
    private readonly estimateRepo: DeliveryRouteEstimateRepository =
      deliveryRouteEstimateRepository,
    private readonly locationRepo = deliveryLocationUpdateRepository,
    private readonly governance: DeliveryGovernanceService =
      deliveryGovernanceService,
    private readonly routingProvider: DeliveryRoutingProvider =
      createDeliveryRoutingProvider(),
    private readonly orderRepo: Pick<PharmacyOrderRepository, "findById"> =
      pharmacyOrderRepository,
  ) {}

  async getCachedView(
    deliveryId: string,
    promisedBy: string | null,
    destination: GeoPoint | null,
  ): Promise<DeliveryRouteEstimateView> {
    const row = await this.estimateRepo.findByDeliveryId(deliveryId);
    return rowToView(deliveryId, row, destination, promisedBy);
  }

  async getRouteEstimateForProvider(
    actor: DeliveryActor,
    deliveryId: string,
    opts?: { forceRefresh?: boolean },
  ): Promise<DeliveryRouteEstimateView> {
    await this.governance.requirePolicyAccepted(actor);
    const row = await this.requireProviderRow(actor, deliveryId);
    const endpoints = resolveRouteEndpoints(row);
    const existing = await this.estimateRepo.findByDeliveryId(deliveryId);

    const stale = !existing ||
      Date.now() - Date.parse(existing.computedAt) > STALE_MS;
    if (opts?.forceRefresh || stale || !existing) {
      await this.computeAndPersist({
        deliveryId,
        endpoints,
        promisedBy: row.delivery.promisedBy,
        preferCourierOrigin: true,
      });
    }

    const updated = await this.estimateRepo.findByDeliveryId(deliveryId);
    return rowToView(
      deliveryId,
      updated,
      endpoints.destination,
      row.delivery.promisedBy,
    );
  }

  async getPatientEtaSummary(
    patientUserId: string,
    deliveryId: string,
  ): Promise<PatientDeliveryEtaSummary> {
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

    let estimate = await this.estimateRepo.findByDeliveryId(deliveryId);
    if (!estimate) {
      const endpoints = resolveRouteEndpoints(row);
      await this.computeAndPersist({
        deliveryId,
        endpoints,
        promisedBy: row.delivery.promisedBy,
        preferCourierOrigin: false,
      });
      estimate = await this.estimateRepo.findByDeliveryId(deliveryId);
    }

    if (!estimate || estimate.etaConfidence === "unavailable") {
      return {
        etaConfidence: "unavailable",
        etaStatus: "unavailable",
        estimatedArrivalAt: null,
        etaLabel: "ETA not available yet",
        remainingDurationSeconds: null,
      };
    }

    const remainingDurationSeconds = remainingSecondsFromArrival(
      estimate.estimatedArrivalAt,
    );
    const summary: PatientDeliveryEtaSummary = {
      etaConfidence: "estimated",
      etaStatus: computeEtaVsPromisedStatus({
        estimatedArrivalAt: estimate.estimatedArrivalAt,
        promisedBy: row.delivery.promisedBy,
      }),
      estimatedArrivalAt: estimate.estimatedArrivalAt,
      etaLabel: formatEtaLabel(remainingDurationSeconds, "estimated"),
      remainingDurationSeconds,
    };
    assertRoutePayloadSafe(summary as unknown as Record<string, unknown>);
    return summary;
  }

  async refreshAfterLocationUpdate(
    deliveryId: string,
    promisedBy: string | null,
  ): Promise<void> {
    const row = await this.operationalQuery.findOperationalRowById(deliveryId);
    if (!row) return;
    const endpoints = resolveRouteEndpoints(row);
    if (!endpoints.pickup || !endpoints.destination) return;

    const existing = await this.estimateRepo.findByDeliveryId(deliveryId);
    if (existing && Date.now() - Date.parse(existing.computedAt) < 5 * 60 * 1000) {
      return;
    }

    await this.computeAndPersist({
      deliveryId,
      endpoints,
      promisedBy,
      preferCourierOrigin: true,
    });
  }

  async computeAndPersist(input: {
    deliveryId: string;
    endpoints: ReturnType<typeof resolveRouteEndpoints>;
    promisedBy: string | null;
    preferCourierOrigin?: boolean;
  }): Promise<void> {
    const { pickup, destination } = input.endpoints;
    if (!pickup || !destination) {
      await this.estimateRepo.upsertUnavailable(input.deliveryId);
      return;
    }

    let origin = pickup;
    if (input.preferCourierOrigin) {
      const last = await this.locationRepo.findLatestByDeliveryId(
        input.deliveryId,
      );
      if (last) {
        origin = { latitude: last.latitude, longitude: last.longitude };
      }
    }

    try {
      const route = await this.routingProvider.getRoute(
        origin,
        destination,
        new Date().toISOString(),
      );
      const etaStatus = computeEtaVsPromisedStatus({
        estimatedArrivalAt: route.estimatedArrivalAt,
        promisedBy: input.promisedBy,
      });

      await this.estimateRepo.upsert({
        deliveryId: input.deliveryId,
        origin,
        destination,
        estimatedDistanceMeters: route.distanceMeters,
        estimatedDurationSeconds: route.durationSeconds,
        estimatedArrivalAt: route.estimatedArrivalAt,
        etaConfidence: route.confidence,
        etaStatus,
        routingProvider: route.provider,
        routePolyline: route.routePolyline,
      });
    } catch (err) {
      console.warn("[deliveryRouteEstimate] routing failed:", err);
      await this.estimateRepo.upsertUnavailable(input.deliveryId);
    }
  }

  private async requireProviderRow(actor: DeliveryActor, deliveryId: string) {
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

export const deliveryRouteEstimateService = new DeliveryRouteEstimateService();
