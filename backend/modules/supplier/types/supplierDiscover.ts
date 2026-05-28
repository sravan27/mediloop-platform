import type { SupplierFinderPositioningMeta } from "../../positioning/types/supplierFinderPositioning.ts";
import type { VisibilityCampaignLabel } from "../../visibility/types/visibilityCampaign.ts";

export interface SupplierDiscoverFilters {
  searchQuery?: string;
  category?: string;
  country?: string;
  featuredOnly?: boolean;
  marketplaceEnabled?: boolean;
  expressDelivery?: boolean;
  otcOnly?: boolean;
}

export interface SupplierDiscoverRow {
  supplierId: string;
  companyName: string;
  legalName: string;
  tradingName: string | null;
  logoUrl: string | null;
  categories: string[];
  country: string;
  region: string | null;
  contactEmail: string;
  hasActiveCatalog: boolean;
  marketplaceParticipation: boolean;
  otcCatalogAvailable: boolean;
  expressDeliveryAvailable: boolean;
  deliveryCapabilities: string[];
  fulfilmentIndicators: string[];
}

export interface SupplierDiscoverItem {
  supplierId: string;
  companyName: string;
  legalName: string;
  tradingName: string | null;
  logoUrl: string | null;
  categories: string[];
  country: string;
  region: string | null;
  deliveryCapabilities: string[];
  fulfilmentIndicators: string[];
  marketplaceParticipation: boolean;
  otcCatalogAvailable: boolean;
  featured: boolean;
  visibility: {
    sponsoredLabel: VisibilityCampaignLabel | null;
    labels: string[];
    campaignId: string | null;
  };
  positioning: SupplierFinderPositioningMeta | null;
  contactEmail: string;
  orderingAvailable: false;
}

export interface SupplierDiscoverResponse {
  sortMode: "legacy" | "positioning";
  shadowMode: boolean;
  applyMode: boolean;
  suppliers: SupplierDiscoverItem[];
  featuredSuppliers: SupplierDiscoverItem[];
  categories: string[];
  positioningDebug?: unknown;
  comparisonSummary?: {
    total: number;
    rankChanges: number;
    topProposedIds: string[];
  };
}
