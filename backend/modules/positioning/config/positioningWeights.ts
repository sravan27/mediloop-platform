import type { PositioningEntityType } from "../types/positioning.ts";

export interface PositioningWeightProfile {
  relevance: number;
  distance: number;
  availability: number;
  quality: number;
  engagement: number;
  loyalty: number;
  subscription: number;
}

/** Component weight budgets (sum ≈ 100 before visibility overlay). */
export const POSITIONING_WEIGHTS: Record<PositioningEntityType, PositioningWeightProfile> = {
  pharmacy: {
    relevance: 25,
    distance: 25,
    availability: 20,
    quality: 10,
    engagement: 8,
    loyalty: 5,
    subscription: 5,
  },
  supplier: {
    relevance: 30,
    distance: 0,
    availability: 15,
    quality: 10,
    engagement: 8,
    loyalty: 5,
    subscription: 7,
  },
  marketplace_product: {
    relevance: 30,
    distance: 0,
    availability: 25,
    quality: 10,
    engagement: 5,
    loyalty: 0,
    subscription: 5,
  },
};

/** Supplier profile reallocates distance weight into fulfilment (stored as availability bucket). */
export const SUPPLIER_FULFILMENT_WEIGHT = 20;
