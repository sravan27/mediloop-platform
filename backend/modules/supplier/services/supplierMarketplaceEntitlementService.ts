/**
 * Supplier marketplace publishing — subscription + manual grant entitlement.
 */

import { SubscriptionService } from "../../payments/services/subscriptionService.ts";
import { PrescriptionServiceError } from "../../prescriptions/services/errors.ts";
import { SupplierMarketplaceListingRepository } from "../repositories/supplierMarketplaceListingRepository.ts";
import {
  supplierMarketplaceEntitlementGrantRepository,
  SupplierMarketplaceEntitlementGrantRepository,
} from "../repositories/supplierMarketplaceEntitlementGrantRepository.ts";
import { SupplierTenantRepository, supplierTenantRepository } from "../repositories/supplierTenantRepository.ts";
import type {
  SupplierMarketplaceDisabledReason,
  SupplierMarketplaceEntitlements,
} from "../types/supplierMarketplaceEntitlement.ts";

const PUBLISHING_FEATURE_KEY = "supplier_marketplace_publishing";
const LISTING_LIMIT_FEATURE_KEY = "supplier_marketplace_listing_limit";
const ACTIVE_STATUSES = new Set(["active", "trial"]);

function parsePlanFeatureBoolean(
  features: Array<{ key: string; pivot_value: string; value_type: string }>,
  key: string,
): boolean {
  const f = features.find((x) => x.key === key);
  if (!f) return false;
  if (f.value_type === "boolean") return f.pivot_value === "true";
  return f.pivot_value === "true" || f.pivot_value === "1";
}

function parsePlanFeatureInt(
  features: Array<{ key: string; pivot_value: string; value_type: string }>,
  key: string,
): number | null {
  const f = features.find((x) => x.key === key);
  if (!f) return null;
  const n = parseInt(f.pivot_value, 10);
  return Number.isFinite(n) && n > 0 ? n : null;
}

export class SupplierMarketplaceEntitlementService {
  constructor(
    private readonly subscriptionService = new SubscriptionService(),
    private readonly listingRepo = new SupplierMarketplaceListingRepository(),
    private readonly grantRepo: SupplierMarketplaceEntitlementGrantRepository =
      supplierMarketplaceEntitlementGrantRepository,
    private readonly supplierTenantRepo: SupplierTenantRepository =
      supplierTenantRepository,
  ) {}

  async getSupplierMarketplaceEntitlements(
    supplierTenantId: string,
  ): Promise<SupplierMarketplaceEntitlements> {
    const currentPublished = await this.listingRepo.countPublishedListings(
      supplierTenantId,
    );

    const supplier = await this.supplierTenantRepo.findByTenantId(
      supplierTenantId,
    );
    if (!supplier || supplier.status !== "active") {
      return {
        enabled: false,
        reason: "supplier_not_active",
        listingLimit: null,
        currentPublishedListings: currentPublished,
        planName: null,
        planKey: null,
      };
    }

    const manualGrant = await this.grantRepo.hasManualGrant(supplierTenantId);
    if (manualGrant) {
      return {
        enabled: true,
        listingLimit: null,
        currentPublishedListings: currentPublished,
        planName: "Manual grant",
        planKey: "manual_grant",
      };
    }

    const subscription = await this.subscriptionService
      .getActiveSubscriptionByOrganization(supplierTenantId);

    if (!subscription) {
      return {
        enabled: false,
        reason: "subscription_missing",
        listingLimit: null,
        currentPublishedListings: currentPublished,
        planName: null,
        planKey: null,
      };
    }

    if (!ACTIVE_STATUSES.has(subscription.status)) {
      return {
        enabled: false,
        reason: "subscription_inactive",
        listingLimit: null,
        currentPublishedListings: currentPublished,
        planName: subscription.plan?.name ?? null,
        planKey: subscription.plan?.key ?? null,
      };
    }

    const planFeatures = (subscription.plan?.features ?? []) as Array<{
      key: string;
      pivot_value: string;
      value_type: string;
    }>;

    const publishingEnabled = parsePlanFeatureBoolean(
      planFeatures,
      PUBLISHING_FEATURE_KEY,
    );

    if (!publishingEnabled) {
      return {
        enabled: false,
        reason: "plan_missing_feature",
        listingLimit: null,
        currentPublishedListings: currentPublished,
        planName: subscription.plan?.name ?? null,
        planKey: subscription.plan?.key ?? null,
      };
    }

    const listingLimit = parsePlanFeatureInt(
      planFeatures,
      LISTING_LIMIT_FEATURE_KEY,
    );

    if (listingLimit != null && currentPublished >= listingLimit) {
      return {
        enabled: false,
        reason: "limit_reached",
        listingLimit,
        currentPublishedListings: currentPublished,
        planName: subscription.plan?.name ?? null,
        planKey: subscription.plan?.key ?? null,
      };
    }

    return {
      enabled: true,
      listingLimit,
      currentPublishedListings: currentPublished,
      planName: subscription.plan?.name ?? null,
      planKey: subscription.plan?.key ?? null,
    };
  }

  async assertPublishingEnabled(supplierTenantId: string): Promise<void> {
    const ent = await this.getSupplierMarketplaceEntitlements(supplierTenantId);
    if (!ent.enabled) {
      throw PrescriptionServiceError.forbidden(
        "marketplace_publishing_not_entitled",
        entitlementMessage(ent.reason),
        { reason: ent.reason, planKey: ent.planKey },
      );
    }
  }
}

function entitlementMessage(
  reason?: SupplierMarketplaceDisabledReason,
): string {
  switch (reason) {
    case "supplier_not_active":
      return "Supplier tenant must be approved and active to publish marketplace listings.";
    case "subscription_missing":
      return "An active supplier subscription is required to publish marketplace listings.";
    case "plan_missing_feature":
      return "Marketplace publishing is not included in your supplier plan.";
    case "subscription_inactive":
      return "Your supplier subscription is not active.";
    case "limit_reached":
      return "You have reached the maximum number of published marketplace listings for your plan.";
    default:
      return "Marketplace publishing is not available for this supplier.";
  }
}

export const supplierMarketplaceEntitlementService =
  new SupplierMarketplaceEntitlementService();
