import type {
  PositioningEntityInput,
  PositioningEligibilityResult,
  PositioningSearchContext,
} from "../types/positioning.ts";
import { isMarketplaceProductBoostEligible } from "../../visibility/services/marketplaceBoostEligibility.ts";

export function assessPositioningEligibility(
  entity: PositioningEntityInput,
  context: PositioningSearchContext = {},
): PositioningEligibilityResult {
  const reasons: string[] = [];
  const s = entity.signals ?? {};

  if (s.isActive === false) {
    reasons.push("inactive_entity");
  }
  if (s.geographyMatch === false) {
    reasons.push("geography_mismatch");
  }
  if (s.categoryMatch === false) {
    reasons.push("category_mismatch");
  }
  if (s.availability === 0) {
    reasons.push("unavailable");
  }

  if (entity.entityType === "marketplace_product" && s.marketplaceProductFacts) {
    if (!isMarketplaceProductBoostEligible(s.marketplaceProductFacts)) {
      reasons.push("marketplace_compliance_ineligible");
    }
  }

  void context;
  const eligible = reasons.length === 0;
  return { eligible, reasons };
}
