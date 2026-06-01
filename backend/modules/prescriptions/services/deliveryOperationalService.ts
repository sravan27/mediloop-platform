/**
 * Delivery operational workspace — list, detail, and safe manual transitions.
 *
 * Pickup and deliver always require QR scan (scan_required). This service
 * never reads prescription or medication tables.
 */

import type { ResolvedActiveContext } from "../../auth/types/activeContext.ts";
import {
  clientIpForAudit,
  recordAuditEvent,
} from "../../auth/services/auditEventService.ts";
import {
  canAssignDeliveries,
  canMarkFailed,
  canMarkInTransit,
  isDeliveryMembershipRole,
} from "../authorization/deliveryCapabilities.ts";
import {
  deliveryCourierRepository,
  type DeliveryCourierRepository,
} from "../repositories/deliveryCourierRepository.ts";
import {
  DeliveryOperationalQueryRepository,
  DeliveryRepository,
  deliveryRepository,
} from "../repositories/deliveryRepository.ts";
import {
  DeliveryProviderTenantRepository,
  deliveryProviderTenantRepository,
} from "../repositories/deliveryProviderTenantRepository.ts";
import type { DeliveryActor } from "../types/deliveryActor.ts";
import {
  DeliveryScanService,
  deliveryScanService,
} from "./deliveryScanService.ts";
import type {
  AssignDeliveryBody,
  CourierDeliveryScanBody,
  DeliveryOperationalDetail,
  DeliveryOperationalListResponse,
  DeliveryOperationalQueue,
  MarkDeliveryFailedBody,
} from "../types/deliveryOperational.ts";
import type { DeliveryScanBody } from "../types/index.ts";
import type { DeliveryFailureReason } from "../types/statuses.ts";
import { PrescriptionServiceError } from "./errors.ts";
import {
  deliveryGovernanceService,
  type DeliveryGovernanceService,
} from "./deliveryGovernanceService.ts";
import {
  computePromisedBy,
  defaultServiceLevelFromMetadata,
} from "./deliverySlaService.ts";
import {
  assertNoClinicalLeak,
  toOperationalDetail,
  toOperationalListItem,
} from "./deliveryLogisticsMapper.ts";
import {
  deliveryRouteEstimateService,
  type DeliveryRouteEstimateService,
} from "./deliveryRouteEstimateService.ts";
import { resolveRouteEndpoints } from "./deliveryRouteEndpoints.ts";
import type { DeliveryServiceLevel } from "../types/deliveryGovernance.ts";

const VALID_QUEUES = new Set<DeliveryOperationalQueue>([
  "ready_for_pickup",
  "assigned",
  "in_transit",
  "completed",
  "all",
]);

const FAILURE_REASONS = new Set<DeliveryFailureReason>([
  "patient_absent",
  "qr_missing",
  "address_issue",
  "package_damaged",
  "refused",
  "other",
]);

const SERVICE_LEVELS = new Set<DeliveryServiceLevel>([
  "express_4h",
  "same_day",
  "standard_24h",
  "scheduled",
]);

export class DeliveryOperationalService {
  constructor(
    private readonly deliveryRepo: DeliveryRepository = deliveryRepository,
    private readonly operationalQuery: DeliveryOperationalQueryRepository =
      new DeliveryOperationalQueryRepository(),
    private readonly providerTenantRepo: DeliveryProviderTenantRepository =
      deliveryProviderTenantRepository,
    private readonly governance: DeliveryGovernanceService =
      deliveryGovernanceService,
    private readonly courierRepo: DeliveryCourierRepository =
      deliveryCourierRepository,
    private readonly scanService: DeliveryScanService = deliveryScanService,
    private readonly routeEstimateService: Pick<
      DeliveryRouteEstimateService,
      "getCachedView"
    > = deliveryRouteEstimateService,
    private readonly auditFn: typeof recordAuditEvent = recordAuditEvent,
  ) {}

  async scanAsCourier(
    actor: DeliveryActor,
    body: CourierDeliveryScanBody,
  ) {
    await this.governance.requirePolicyAccepted(actor);
    if (actor.role !== "delivery_courier") {
      throw PrescriptionServiceError.forbidden(
        "courier_only",
        "Only couriers can use authenticated QR scan.",
      );
    }

    const scanBody: DeliveryScanBody = {
      token: body.token,
      intent: body.intent,
      recipientType: body.recipientType,
      recipientName: body.recipientName ?? null,
      failureReason: body.failureReason as DeliveryScanBody["failureReason"],
      geoLat: body.geoLat ?? null,
      geoLng: body.geoLng ?? null,
    };

    return await this.scanService.handleScan(
      {
        providerId: actor.deliveryProviderId,
        apiKeyId: `jwt:${actor.userId}`,
        authenticatedCourierUserId: actor.userId,
        scanActorSource: "mediloop_courier_jwt",
        ipAddress: actor.ipAddress,
        userAgent: actor.userAgent,
      },
      scanBody,
    );
  }

  async resolveActor(
    userId: string,
    role: string,
    active: ResolvedActiveContext,
    meta?: { ip?: string; userAgent?: string; requestId?: string },
  ): Promise<DeliveryActor> {
    const membershipRole = active.tenantRole?.toLowerCase() ?? "";
    const effectiveRole = isDeliveryMembershipRole(membershipRole)
      ? membershipRole
      : role.toLowerCase();

    if (!isDeliveryMembershipRole(effectiveRole)) {
      throw PrescriptionServiceError.forbidden(
        "role_cannot_access_delivery",
        "Active workspace must be a delivery partner membership.",
      );
    }

    const link = await this.providerTenantRepo.findByTenantId(active.tenantId);
    if (!link || link.status !== "active") {
      throw PrescriptionServiceError.forbidden(
        "delivery_workspace_inactive",
        "Delivery partner workspace is not active.",
      );
    }

    return {
      userId,
      role: effectiveRole,
      deliveryTenantId: active.tenantId,
      deliveryProviderId: link.deliveryProviderId,
      membershipId: active.membershipId,
      ipAddress: meta?.ip,
      userAgent: meta?.userAgent,
      requestId: meta?.requestId,
    };
  }

  async list(
    actor: DeliveryActor,
    input: { queue?: string | null; limit?: string | null },
  ): Promise<DeliveryOperationalListResponse> {
    await this.governance.requirePolicyAccepted(actor);
    const queue = this.parseQueue(input.queue);
    const limit = this.parseLimit(input.limit);

    let rows = await this.operationalQuery.listOperationalForProvider({
      deliveryProviderId: actor.deliveryProviderId,
      queue,
      limit,
    });

    if (actor.role === "delivery_courier") {
      rows = rows.filter(
        (r) =>
          r.delivery.assignedCourierUserId === actor.userId ||
          (r.delivery.status === "pending_assignment" &&
            r.delivery.deliveryProviderId == null),
      );
    }

    const items = rows.map((row) => {
      const item = toOperationalListItem(row, actor.deliveryProviderId);
      assertNoClinicalLeak(item as unknown as Record<string, unknown>);
      return item;
    });

    return { items };
  }

  async getById(
    actor: DeliveryActor,
    deliveryId: string,
  ): Promise<DeliveryOperationalDetail> {
    await this.governance.requirePolicyAccepted(actor);
    const row = await this.loadAccessibleRow(actor, deliveryId);
    const detail = toOperationalDetail(row, actor.deliveryProviderId);
    const endpoints = resolveRouteEndpoints(row);
    detail.routeEstimate = await this.routeEstimateService.getCachedView(
      deliveryId,
      row.delivery.promisedBy,
      endpoints.destination,
    );
    assertNoClinicalLeak(detail as unknown as Record<string, unknown>);
    return detail;
  }

  async assign(
    actor: DeliveryActor,
    deliveryId: string,
    body: AssignDeliveryBody,
  ): Promise<DeliveryOperationalDetail> {
    if (!canAssignDeliveries(actor.role)) {
      throw PrescriptionServiceError.forbidden(
        "cannot_assign_delivery",
        "Your role cannot assign deliveries.",
      );
    }
    await this.governance.requirePolicyAccepted(actor);

    const courierUserId = body.courierUserId?.trim();
    if (!courierUserId) {
      throw PrescriptionServiceError.badRequest(
        "courier_required",
        "courierUserId is required to assign a delivery.",
      );
    }

    const row = await this.loadAccessibleRow(actor, deliveryId, {
      allowUnassignedPool: true,
    });

    if (row.delivery.status !== "pending_assignment") {
      throw PrescriptionServiceError.conflict(
        "invalid_delivery_status",
        `Cannot assign delivery in status "${row.delivery.status}".`,
        { currentStatus: row.delivery.status },
      );
    }

    if (row.packageStatus !== "sealed") {
      throw PrescriptionServiceError.conflict(
        "package_not_ready",
        "Package must be sealed before assignment.",
        { packageStatus: row.packageStatus },
      );
    }

    const courier = await this.courierRepo.findByProviderAndUser(
      actor.deliveryProviderId,
      courierUserId,
    );
    if (!courier || courier.status !== "active") {
      throw PrescriptionServiceError.forbidden(
        "courier_not_active",
        "Courier must be active and belong to your delivery provider.",
      );
    }

    const serviceLevel = this.parseServiceLevel(
      body.serviceLevel,
      row.delivery.metadata,
    );
    const anchorAt = new Date().toISOString();
    const promisedBy = computePromisedBy(
      serviceLevel,
      anchorAt,
      typeof row.delivery.metadata.scheduledAt === "string"
        ? row.delivery.metadata.scheduledAt
        : null,
    );
    if (!promisedBy) {
      throw PrescriptionServiceError.badRequest(
        "invalid_service_level",
        "Could not compute SLA promisedBy for service level.",
      );
    }

    const updated = await this.deliveryRepo.assignToCourier({
      deliveryId,
      deliveryProviderId: actor.deliveryProviderId,
      courierUserId,
      assignedByUserId: actor.userId,
      serviceLevel,
      promisedBy,
      slaAcceptedAt: anchorAt,
    });

    if (!updated) {
      throw PrescriptionServiceError.conflict(
        "assign_failed",
        "Delivery could not be assigned (already taken or invalid state).",
      );
    }

    await this.audit(actor, "delivery.assigned", deliveryId, {
      packageReference: row.packageReference,
      courierUserId,
      serviceLevel,
    });

    const refreshed = await this.operationalQuery.findOperationalRowById(
      deliveryId,
    );
    if (!refreshed) {
      throw PrescriptionServiceError.notFound(
        "delivery_not_found",
        "Delivery not found after assign.",
      );
    }
    return toOperationalDetail(refreshed, actor.deliveryProviderId);
  }

  async confirmAssignment(
    actor: DeliveryActor,
    deliveryId: string,
  ): Promise<DeliveryOperationalDetail> {
    if (actor.role !== "delivery_courier") {
      throw PrescriptionServiceError.forbidden(
        "courier_only",
        "Only the assigned courier can confirm assignment.",
      );
    }
    await this.governance.requirePolicyAccepted(actor);

    const row = await this.loadAccessibleRow(actor, deliveryId, {
      requireAssigned: true,
    });

    if (!row.delivery.assignmentConfirmedAt) {
      const updated = await this.deliveryRepo.confirmCourierAssignment({
        deliveryId,
        courierUserId: actor.userId,
        deliveryProviderId: actor.deliveryProviderId,
      });
      if (!updated) {
        throw PrescriptionServiceError.conflict(
          "confirm_assignment_failed",
          "Assignment could not be confirmed.",
        );
      }
      await this.audit(actor, "delivery.assignment_confirmed", deliveryId, {});
    }

    const refreshed = await this.operationalQuery.findOperationalRowById(
      deliveryId,
    );
    if (!refreshed) {
      throw PrescriptionServiceError.notFound(
        "delivery_not_found",
        "Delivery not found.",
      );
    }
    return toOperationalDetail(refreshed, actor.deliveryProviderId);
  }

  async markInTransit(
    actor: DeliveryActor,
    deliveryId: string,
  ): Promise<DeliveryOperationalDetail> {
    if (!canMarkInTransit(actor.role)) {
      throw PrescriptionServiceError.forbidden(
        "cannot_mark_in_transit",
        "Your role cannot mark deliveries in transit.",
      );
    }

    await this.loadAccessibleRow(actor, deliveryId, { requireAssigned: true });

    const updated = await this.deliveryRepo.markInTransit({
      deliveryId,
      deliveryProviderId: actor.deliveryProviderId,
    });

    if (!updated) {
      throw PrescriptionServiceError.conflict(
        "invalid_delivery_transition",
        "Delivery must be picked up before marking in transit.",
      );
    }

    await this.audit(actor, "delivery.in_transit", deliveryId, {});

    const refreshed = await this.operationalQuery.findOperationalRowById(
      deliveryId,
    );
    if (!refreshed) {
      throw PrescriptionServiceError.notFound(
        "delivery_not_found",
        "Delivery not found.",
      );
    }
    return toOperationalDetail(refreshed, actor.deliveryProviderId);
  }

  async markFailed(
    actor: DeliveryActor,
    deliveryId: string,
    body: MarkDeliveryFailedBody,
  ): Promise<DeliveryOperationalDetail> {
    if (!canMarkFailed(actor.role)) {
      throw PrescriptionServiceError.forbidden(
        "cannot_mark_failed",
        "Only dispatchers and admins can mark a delivery as failed.",
      );
    }

    const reason = body.failureReason;
    if (!FAILURE_REASONS.has(reason)) {
      throw PrescriptionServiceError.badRequest(
        "invalid_failure_reason",
        "failureReason is not valid.",
      );
    }

    await this.loadAccessibleRow(actor, deliveryId, { requireAssigned: true });

    const updated = await this.deliveryRepo.markFailed({
      deliveryId,
      failureReason: reason,
    });

    if (!updated) {
      throw PrescriptionServiceError.conflict(
        "invalid_delivery_transition",
        "Delivery cannot be marked failed from its current status.",
      );
    }

    await this.audit(actor, "delivery.failed", deliveryId, { failureReason: reason });

    const refreshed = await this.operationalQuery.findOperationalRowById(
      deliveryId,
    );
    if (!refreshed) {
      throw PrescriptionServiceError.notFound(
        "delivery_not_found",
        "Delivery not found.",
      );
    }
    return toOperationalDetail(refreshed, actor.deliveryProviderId);
  }

  rejectScanBypass(action: "pickup" | "deliver"): never {
    throw PrescriptionServiceError.conflict(
      "scan_required",
      `Mark ${action} requires QR scan at /api/delivery/scan — manual bypass is not permitted.`,
      { requiredEndpoint: "/api/delivery/scan" },
    );
  }

  private async loadAccessibleRow(
    actor: DeliveryActor,
    deliveryId: string,
    opts?: { allowUnassignedPool?: boolean; requireAssigned?: boolean },
  ): Promise<
    Awaited<ReturnType<DeliveryOperationalQueryRepository["findOperationalRowById"]>> & {}
  > {
    const row = await this.operationalQuery.findOperationalRowById(deliveryId);
    if (!row) {
      throw PrescriptionServiceError.notFound(
        "delivery_not_found",
        "Delivery does not exist.",
      );
    }

    const providerId = row.delivery.deliveryProviderId;
    const isMine = providerId === actor.deliveryProviderId;
    const inPool = providerId == null &&
      row.delivery.status === "pending_assignment" &&
      row.packageStatus === "sealed";

    if (opts?.requireAssigned && !isMine) {
      throw PrescriptionServiceError.forbidden(
        "delivery_not_assigned",
        "This delivery is not assigned to your provider.",
      );
    }

    if (
      actor.role === "delivery_courier" &&
      row.delivery.assignedCourierUserId &&
      row.delivery.assignedCourierUserId !== actor.userId &&
      !inPool
    ) {
      throw PrescriptionServiceError.forbidden(
        "delivery_not_assigned_to_courier",
        "This delivery is assigned to another courier.",
      );
    }

    if (!isMine && !(opts?.allowUnassignedPool && inPool)) {
      throw PrescriptionServiceError.forbidden(
        "delivery_access_denied",
        "You do not have access to this delivery.",
      );
    }

    return row;
  }

  private parseQueue(raw: string | null | undefined): DeliveryOperationalQueue {
    const q = (raw ?? "all").toLowerCase() as DeliveryOperationalQueue;
    if (!VALID_QUEUES.has(q)) {
      throw PrescriptionServiceError.badRequest(
        "invalid_queue",
        "queue must be ready_for_pickup, assigned, in_transit, completed, or all.",
      );
    }
    return q;
  }

  private parseServiceLevel(
    raw: DeliveryServiceLevel | undefined,
    metadata: Record<string, unknown>,
  ): DeliveryServiceLevel {
    const level = raw ?? defaultServiceLevelFromMetadata(metadata);
    if (!SERVICE_LEVELS.has(level)) {
      throw PrescriptionServiceError.badRequest(
        "invalid_service_level",
        "serviceLevel must be express_4h, same_day, standard_24h, or scheduled.",
      );
    }
    return level;
  }

  private parseLimit(raw: string | null | undefined): number {
    if (raw == null || raw === "") return 100;
    const n = Number.parseInt(raw, 10);
    if (!Number.isFinite(n) || n < 1 || n > 200) {
      throw PrescriptionServiceError.badRequest(
        "invalid_limit",
        "limit must be between 1 and 200.",
      );
    }
    return n;
  }

  private async audit(
    actor: DeliveryActor,
    action: string,
    deliveryId: string,
    metadata: Record<string, unknown>,
  ): Promise<void> {
    await this.auditFn({
      userId: actor.userId,
      tenantId: actor.deliveryTenantId,
      membershipId: actor.membershipId,
      role: actor.role,
      action,
      resourceType: "deliveries",
      resourceId: deliveryId,
      outcome: "success",
      ipAddress: clientIpForAudit(actor.ipAddress),
      userAgent: actor.userAgent ?? null,
      requestId: actor.requestId ?? null,
      metadata,
    });
  }
}

export const deliveryOperationalService = new DeliveryOperationalService();
