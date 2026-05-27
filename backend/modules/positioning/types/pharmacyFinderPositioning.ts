import type { PositioningScoreComponents } from "./positioning.ts";
import type { VisibilityCampaignLabel } from "../../visibility/types/visibilityCampaign.ts";

export interface PharmacyFinderInputItem {
  id: string;
  name: string;
  source: "database" | "overpass";
  tenantId?: string | null;
  distanceKm?: number | null;
  address?: string | null;
  city?: string | null;
  hasPhone?: boolean;
  hasHours?: boolean;
  isActive?: boolean;
}

export interface PharmacyFinderPositioningMeta {
  positioningScore: number;
  baseScore: number;
  sponsoredLabel: VisibilityCampaignLabel | null;
  campaignId: string | null;
  labels: string[];
  scoreComponents?: PositioningScoreComponents;
  why?: string[];
}

export interface PharmacyFinderPositioningDebugRow {
  id: string;
  name: string;
  currentRank: number;
  proposedRank: number;
  finalScore: number;
  baseScore: number;
  components: PositioningScoreComponents;
  sponsoredLabel: VisibilityCampaignLabel | null;
  why: string[];
  eligible: boolean;
}

export interface PharmacyFinderPositioningRequest {
  pharmacies: PharmacyFinderInputItem[];
  searchQuery?: string;
  countryCode?: string;
  anchorLat?: number;
  anchorLng?: number;
  maxDistanceKm?: number;
}

export interface PharmacyFinderPositioningResponse {
  sortMode: "legacy" | "positioning";
  shadowMode: boolean;
  applyMode: boolean;
  pharmacies: Array<
    PharmacyFinderInputItem & {
      positioning?: PharmacyFinderPositioningMeta | null;
    }
  >;
  positioningDebug?: PharmacyFinderPositioningDebugRow[];
  comparisonSummary?: {
    total: number;
    rankChanges: number;
    topProposedIds: string[];
  };
}
