import type { PositioningEntitySignals } from "../types/positioning.ts";

const NEUTRAL = 0.5;

/** Clamp to 0–1; undefined → neutral. */
export function normalizeSignal(value: number | undefined): number {
  if (value == null || !Number.isFinite(value)) return NEUTRAL;
  return Math.min(1, Math.max(0, value));
}

/** Distance: 0 km → 1, at or beyond max → 0. */
export function distanceSignal(
  distanceKm: number | undefined,
  maxDistanceKm = 50,
): number {
  if (distanceKm == null || !Number.isFinite(distanceKm)) return NEUTRAL;
  if (distanceKm <= 0) return 1;
  if (distanceKm >= maxDistanceKm) return 0;
  return 1 - distanceKm / maxDistanceKm;
}

/**
 * Subscription tier contribution on 0–5 scale (capped).
 * Does not dominate ranking when mapped through weight budget.
 */
export function subscriptionTierScore(signals: PositioningEntitySignals): number {
  const tier = (signals.subscriptionTier ?? "").toLowerCase();
  if (tier.includes("enterprise") || tier.includes("max") || tier.includes("pharma_max")) {
    return 5;
  }
  if (tier.includes("pro") || tier.includes("growth") || tier.includes("plus")) {
    return 3;
  }
  if (tier.includes("basic") || tier.includes("free") || tier.includes("starter")) {
    return 1;
  }
  if (signals.subscriptionPriceCents != null && signals.subscriptionPriceCents > 0) {
    const euros = signals.subscriptionPriceCents / 100;
    if (euros >= 150) return 5;
    if (euros >= 60) return 3;
    return 1;
  }
  return 2;
}

/** Loyalty/referral/seniority — capped low contribution via weight budget. */
export function loyaltySignal(signals: PositioningEntitySignals): number {
  let score = NEUTRAL;
  if (signals.tenantAgeDays != null && signals.tenantAgeDays > 0) {
    const years = signals.tenantAgeDays / 365;
    score = Math.min(1, 0.3 + years * 0.15);
  }
  if (signals.loyaltyLevel != null && signals.loyaltyLevel > 0) {
    score = Math.max(score, Math.min(1, signals.loyaltyLevel / 10));
  }
  if (signals.referralCount != null && signals.referralCount > 0) {
    score = Math.max(score, Math.min(1, 0.4 + Math.log10(signals.referralCount + 1) * 0.2));
  }
  return score;
}

export function availabilitySignal(
  signals: PositioningEntitySignals,
  entityType: "pharmacy" | "supplier" | "marketplace_product",
): number {
  let base = normalizeSignal(signals.availability);
  if (signals.openNow === true) base = Math.max(base, 0.85);
  if (signals.expressDeliveryAvailable === true && entityType === "pharmacy") {
    base = Math.max(base, 0.75);
  }
  if (entityType === "supplier" && signals.fulfilmentReliability != null) {
    const fulfil = normalizeSignal(signals.fulfilmentReliability);
    base = base * 0.4 + fulfil * 0.6;
  }
  return base;
}

export function buildWhyLabels(
  components: {
    distance: number;
    availability: number;
    relevance: number;
    subscription: number;
    visibilityBoost: number;
  },
  signals: PositioningEntitySignals,
  sponsoredLabel: string | null,
): string[] {
  const why: string[] = [];
  if (components.distance >= 15) why.push("Nearby");
  if (signals.openNow) why.push("Open now");
  if (signals.expressDeliveryAvailable) why.push("Express delivery available");
  if (components.relevance >= 18) why.push("Strong match for your search");
  if (components.availability >= 14) why.push("Good availability");
  if (components.subscription >= 3) why.push("Active subscription tier");
  if (sponsoredLabel === "featured") why.push("Featured visibility campaign");
  if (sponsoredLabel === "sponsored") why.push("Sponsored visibility campaign");
  if (sponsoredLabel === "promoted") why.push("Promoted visibility campaign");
  return why;
}
