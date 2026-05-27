/**
 * Pharmacy marketplace publishing — subscription entitlement (billing gate).
 *
 * Compliance guards are separate; entitlement never overrides Rx/secured/controlled blocks.
 */

import { SubscriptionService } from "../../payments/services/subscriptionService.ts";
import { PrescriptionServiceError } from "./errors.ts";
import type {
  PharmacyMarketplaceDisabledReason,
  PharmacyMarketplaceEntitlements,
} from "../types/pharmacyMarketplaceEntitlement.ts";
import { PharmacyMarketplaceListingRepository } from "../repositories/pharmacyMarketplaceListingRepository.ts";

const PUBLISHING_FEATURE_KEY = "pharmacy_marketplace_publishing";
const LISTING_LIMIT_FEATURE_KEY = "marketplace_listing_limit";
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

export class PharmacyMarketplaceEntitlementService {
  constructor(
    private readonly subscriptionService = new SubscriptionService(),
    private readonly listingRepo = new PharmacyMarketplaceListingRepository(),
  ) {}

  /**
   * Pharmacy tenant id is used as subscriptions.organization_id for pharmacy workspaces.
   */
  async getPharmacyMarketplaceEntitlements(
    pharmacyTenantId: string,
  ): Promise<PharmacyMarketplaceEntitlements> {
    const currentPublished = await this.listingRepo.countPublishedListings(
      pharmacyTenantId,
    );

    const subscription = await this.subscriptionService
      .getActiveSubscriptionByOrganization(pharmacyTenantId);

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

  async assertPublishingEnabled(pharmacyTenantId: string): Promise<void> {
    const ent = await this.getPharmacyMarketplaceEntitlements(pharmacyTenantId);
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
  reason?: PharmacyMarketplaceDisabledReason,
): string {
  switch (reason) {
    case "subscription_missing":
      return "An active pharmacy subscription is required to publish marketplace listings.";
    case "plan_missing_feature":
      return "Marketplace publishing is available with Pharma Max.";
    case "subscription_inactive":
      return "Your pharmacy subscription is not active.";
    case "limit_reached":
      return "You have reached the maximum number of published marketplace listings for your plan.";
    default:
      return "Marketplace publishing is not available for this pharmacy.";
  }
}

export const pharmacyMarketplaceEntitlementService =
  new PharmacyMarketplaceEntitlementService();
