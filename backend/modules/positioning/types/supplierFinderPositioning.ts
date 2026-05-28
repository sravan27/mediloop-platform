import type { PositioningScoreComponents } from "./positioning.ts";
import type { VisibilityCampaignLabel } from "../../visibility/types/visibilityCampaign.ts";

export interface SupplierFinderInputItem {
  id: string;
  companyName: string;
  categories: string[];
  country: string;
  region?: string | null;
  isActive: boolean;
  hasActiveCatalog: boolean;
  marketplaceParticipation: boolean;
  otcCatalogAvailable: boolean;
  fulfilmentReliability?: number;
}

export interface SupplierFinderPositioningRequest {
  suppliers: SupplierFinderInputItem[];
  searchQuery?: string;
  countryCode?: string;
  categoryFilter?: string[];
}

export interface SupplierFinderPositioningMeta {
  positioningScore: number;
  baseScore: number;
  sponsoredLabel: VisibilityCampaignLabel | null;
  campaignId: string | null;
  labels: string[];
  scoreComponents?: PositioningScoreComponents;
  why?: string[];
}

export interface SupplierFinderPositioningDebugRow {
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

export interface SupplierFinderPositioningResponse {
  sortMode: "legacy" | "positioning";
  shadowMode: boolean;
  applyMode: boolean;
  suppliers: Array<
    SupplierFinderInputItem & {
      positioning: SupplierFinderPositioningMeta | null;
    }
  >;
  positioningDebug?: SupplierFinderPositioningDebugRow[];
  comparisonSummary?: {
    total: number;
    rankChanges: number;
    topProposedIds: string[];
  };
}
