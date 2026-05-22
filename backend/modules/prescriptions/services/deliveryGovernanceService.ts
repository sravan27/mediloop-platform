/**
 * Delivery governance — workspace profile, policy, courier roster, handover status.
 */

import { postgresService } from "../../../shared/services/postgresService.ts";
import {
  clientIpForAudit,
  recordAuditEvent,
} from "../../auth/services/auditEventService.ts";
import {
  canAcknowledgeDeliveryPolicy,
  canManageDeliveryCouriers,
} from "../authorization/deliveryCapabilities.ts";
import {
  DELIVERY_PARTNER_POLICY_VERSION,
} from "../constants/deliveryPartnerPolicy.ts";
import {
  deliveryCourierRepository,
  type DeliveryCourierRepository,
} from "../repositories/deliveryCourierRepository.ts";
import {
  deliveryProviderProfileRepository,
  type DeliveryProviderProfileRepository,
} from "../repositories/deliveryProviderProfileRepository.ts";
import type { DeliveryActor } from "../types/deliveryActor.ts";
import type {
  AddDeliveryCourierBody,
  DeliveryCourierListItem,
  DeliveryWorkspaceProfile,
  PharmacyCourierHandoverStatus,
  UpdateDeliveryCourierBody,
} from "../types/deliveryGovernance.ts";
import type { Delivery } from "../types/delivery.ts";
import { PrescriptionServiceError } from "./errors.ts";
import { buildHandoverStatus } from "./deliveryHandoverService.ts";

export class DeliveryGovernanceService {
  constructor(
    private readonly profileRepo: DeliveryProviderProfileRepository =
      deliveryProviderProfileRepository,
    private readonly courierRepo: DeliveryCourierRepository =
      deliveryCourierRepository,
  ) {}

  async getWorkspaceProfile(
    actor: DeliveryActor,
  ): Promise<DeliveryWorkspaceProfile> {
    const profile = await this.requireProvider(actor);
    return this.toWorkspaceProfile(profile);
  }

  async acknowledgePolicy(actor: DeliveryActor): Promise<DeliveryWorkspaceProfile> {
    if (!canAcknowledgeDeliveryPolicy(actor.role)) {
      throw PrescriptionServiceError.forbidden(
        "cannot_acknowledge_policy",
        "Only delivery admins can acknowledge the partner policy.",
      );
    }
    const updated = await this.profileRepo.acknowledgePolicy({
      providerId: actor.deliveryProviderId,
      userId: actor.userId,
      policyVersion: DELIVERY_PARTNER_POLICY_VERSION,
    });
    if (!updated) {
      throw PrescriptionServiceError.notFound(
        "provider_not_found",
        "Delivery provider not found.",
      );
    }
    await this.audit(actor, "delivery.policy_acknowledged", actor.deliveryProviderId, {
      policyVersion: DELIVERY_PARTNER_POLICY_VERSION,
    });
    return this.toWorkspaceProfile(updated);
  }

  async listCouriers(actor: DeliveryActor): Promise<DeliveryCourierListItem[]> {
    await this.requireOperationalProvider(actor);
    const rows = await this.courierRepo.listForProvider(actor.deliveryProviderId);
    const memberships = await this.loadMembershipRoles(
      actor.deliveryTenantId,
      rows.map((r) => r.userId),
    );
    return rows.map((r) => ({
      userId: r.userId,
      displayName: r.displayName,
      phone: r.phone,
      status: r.status,
      membershipRole: memberships.get(r.userId) ?? "delivery_courier",
      handlingAcknowledged: Boolean(r.handlingAckAt),
      createdAt: r.createdAt,
      updatedAt: r.updatedAt,
    }));
  }

  async addCourier(
    actor: DeliveryActor,
    body: AddDeliveryCourierBody,
  ): Promise<DeliveryCourierListItem> {
    if (!canManageDeliveryCouriers(actor.role)) {
      throw PrescriptionServiceError.forbidden(
        "cannot_manage_couriers",
        "Only delivery admins and dispatchers can manage couriers.",
      );
    }
    await this.requirePolicyAccepted(actor);

    const email = body.email?.trim().toLowerCase();
    const displayName = body.displayName?.trim();
    if (!email || !displayName) {
      throw PrescriptionServiceError.badRequest(
        "invalid_courier_input",
        "email and displayName are required.",
      );
    }

    const userResult = await postgresService.query(
      `SELECT id::text AS id FROM auth.users WHERE LOWER(email) = $1 LIMIT 1`,
      [email],
    );
    if (!userResult.rows.length) {
      throw PrescriptionServiceError.notFound(
        "user_not_found",
        "No Mediloop user exists for this email. Invite them to register first.",
      );
    }
    const userId = String((userResult.rows[0] as { id: string }).id);

    const membershipResult = await postgresService.query(
      `INSERT INTO public.user_tenants (user_id, tenant_id, role, status, is_active, is_primary)
       VALUES ($1::uuid, $2::uuid, 'delivery_courier', 'active', true, false)
       ON CONFLICT (user_id, tenant_id) DO UPDATE SET
         role = 'delivery_courier',
         is_active = true,
         status = 'active'
       RETURNING id::text AS id`,
      [userId, actor.deliveryTenantId],
    );
    const membershipId = String((membershipResult.rows[0] as { id: string }).id);

    const row = await this.courierRepo.upsertActive({
      deliveryProviderId: actor.deliveryProviderId,
      userId,
      membershipId,
      displayName,
      phone: body.phone?.trim() ?? null,
    });

    await this.audit(actor, "delivery.courier_added", userId, { email, displayName });

    return {
      userId: row.userId,
      displayName: row.displayName,
      phone: row.phone,
      status: row.status,
      membershipRole: "delivery_courier",
      handlingAcknowledged: Boolean(row.handlingAckAt),
      createdAt: row.createdAt,
      updatedAt: row.updatedAt,
    };
  }

  async updateCourier(
    actor: DeliveryActor,
    courierUserId: string,
    body: UpdateDeliveryCourierBody,
  ): Promise<DeliveryCourierListItem> {
    if (!canManageDeliveryCouriers(actor.role)) {
      throw PrescriptionServiceError.forbidden(
        "cannot_manage_couriers",
        "Only delivery admins and dispatchers can manage couriers.",
      );
    }
    await this.requirePolicyAccepted(actor);

    const updated = await this.courierRepo.updateCourier({
      deliveryProviderId: actor.deliveryProviderId,
      userId: courierUserId,
      displayName: body.displayName?.trim(),
      phone: body.phone ?? undefined,
      status: body.status,
    });
    if (!updated) {
      throw PrescriptionServiceError.notFound(
        "courier_not_found",
        "Courier not found for this provider.",
      );
    }

    await this.audit(actor, "delivery.courier_updated", courierUserId, {
      status: body.status ?? updated.status,
    });

    return {
      userId: updated.userId,
      displayName: updated.displayName,
      phone: updated.phone,
      status: updated.status,
      membershipRole: "delivery_courier",
      handlingAcknowledged: Boolean(updated.handlingAckAt),
      createdAt: updated.createdAt,
      updatedAt: updated.updatedAt,
    };
  }

  async acknowledgeCourierHandling(actor: DeliveryActor): Promise<void> {
    if (actor.role !== "delivery_courier") {
      throw PrescriptionServiceError.forbidden(
        "courier_only",
        "Only couriers can acknowledge handling instructions.",
      );
    }
    await this.courierRepo.acknowledgeHandling(
      actor.deliveryProviderId,
      actor.userId,
    );
  }

  async getPharmacyHandoverStatus(
    delivery: Delivery | null,
    courierDisplayName: string | null,
  ): Promise<PharmacyCourierHandoverStatus | null> {
    if (!delivery) return null;
    return buildHandoverStatus(delivery, courierDisplayName);
  }

  async requireOperationalProvider(actor: DeliveryActor): Promise<void> {
    const profile = await this.requireProvider(actor);
    if (profile.onboardingStatus === "suspended") {
      throw PrescriptionServiceError.forbidden(
        "delivery_provider_suspended",
        "Delivery provider is suspended.",
      );
    }
  }

  async requirePolicyAccepted(actor: DeliveryActor): Promise<void> {
    await this.requireOperationalProvider(actor);
    const profile = await this.profileRepo.findById(actor.deliveryProviderId);
    if (
      !profile?.policyAcceptedAt ||
      profile.policyVersion !== DELIVERY_PARTNER_POLICY_VERSION
    ) {
      throw PrescriptionServiceError.forbidden(
        "delivery_policy_not_accepted",
        "Delivery partner policy must be acknowledged before operational actions.",
        { requiredVersion: DELIVERY_PARTNER_POLICY_VERSION },
      );
    }
  }

  private async requireProvider(actor: DeliveryActor) {
    const profile = await this.profileRepo.findById(actor.deliveryProviderId);
    if (!profile) {
      throw PrescriptionServiceError.notFound(
        "provider_not_found",
        "Delivery provider not found.",
      );
    }
    return profile;
  }

  private toWorkspaceProfile(
    profile: Awaited<ReturnType<DeliveryProviderProfileRepository["findById"]>> & {},
  ): DeliveryWorkspaceProfile {
    const needsAck = !profile.policyAcceptedAt ||
      profile.policyVersion !== DELIVERY_PARTNER_POLICY_VERSION;
    return {
      deliveryProviderId: profile.id,
      legalName: profile.legalName,
      tradingName: profile.tradingName,
      contactEmail: profile.contactEmail,
      contactPhone: profile.contactPhone,
      businessRegistrationNumber: profile.businessRegistrationNumber,
      operatingCountries: profile.operatingCountries,
      serviceAreas: profile.serviceAreas,
      onboardingStatus: profile.onboardingStatus,
      policyVersion: profile.policyVersion,
      policyAcceptedAt: profile.policyAcceptedAt,
      policyAcknowledgementRequired: needsAck,
      currentPolicyVersion: DELIVERY_PARTNER_POLICY_VERSION,
    };
  }

  private async loadMembershipRoles(
    tenantId: string,
    userIds: string[],
  ): Promise<Map<string, string>> {
    if (!userIds.length) return new Map();
    const { rows } = await postgresService.query(
      `SELECT user_id::text AS user_id, LOWER(role) AS role
         FROM public.user_tenants
        WHERE tenant_id = $1::uuid
          AND user_id = ANY($2::uuid[])`,
      [tenantId, userIds],
    );
    const map = new Map<string, string>();
    for (const row of rows as { user_id: string; role: string }[]) {
      map.set(row.user_id, row.role);
    }
    return map;
  }

  private async audit(
    actor: DeliveryActor,
    action: string,
    resourceId: string,
    metadata: Record<string, unknown>,
  ): Promise<void> {
    await recordAuditEvent({
      userId: actor.userId,
      tenantId: actor.deliveryTenantId,
      membershipId: actor.membershipId,
      role: actor.role,
      action,
      resourceType: "delivery_providers",
      resourceId,
      outcome: "success",
      ipAddress: clientIpForAudit(actor.ipAddress),
      userAgent: actor.userAgent ?? null,
      requestId: actor.requestId ?? null,
      metadata,
    });
  }
}

export const deliveryGovernanceService = new DeliveryGovernanceService();
