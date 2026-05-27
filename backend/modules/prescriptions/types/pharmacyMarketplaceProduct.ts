import type { ProductRegulationType } from "../../supplier/types/b2bSupplierProduct.ts";
import type {
  MarketplaceListingComplianceStatus,
  MarketplaceListingStatus,
  MarketplaceListingVisibility,
} from "./pharmacyMarketplaceListingLifecycle.ts";
import type { MedicationAvailabilityStatus, MedicationCodeSystem } from "./statuses.ts";

/** Browse row: eligible stock + optional listing overlay (`GET /api/pharmacy/marketplace-products`). */
export interface PharmacyMarketplaceProductListItem {
  stockItemId: string;
  listingId: string | null;
  medicationCode: string;
  medicationCodeSystem: MedicationCodeSystem;
  medicationName: string;
  medicationCatalogId: string | null;
  catalogDisplayName: string | null;
  quantityAvailable: number;
  reorderThreshold: number;
  availabilityStatus: MedicationAvailabilityStatus;
  isLowStock: boolean;
  salePrice: number | null;
  regulatoryType: ProductRegulationType | null;
  publicTitle: string;
  publicSubtitle: string | null;
  publicDescription: string | null;
  publicPrice: string | null;
  imageUrl: string | null;
  categoryLabel: string | null;
  isPubliclyVisible: boolean;
  status: MarketplaceListingStatus | null;
  visibility: MarketplaceListingVisibility | null;
  complianceStatus: MarketplaceListingComplianceStatus | null;
  hasListing: boolean;
  isParapharmacy: boolean;
}

export interface PharmacyMarketplaceListing {
  id: string;
  pharmacyTenantId: string;
  stockItemId: string;
  regulatoryType: ProductRegulationType;
  publicTitle: string;
  publicSubtitle: string | null;
  publicDescription: string | null;
  publicPrice: string | null;
  imageUrl: string | null;
  categoryLabel: string | null;
  isPubliclyVisible: boolean;
  status: MarketplaceListingStatus;
  visibility: MarketplaceListingVisibility;
  complianceStatus: MarketplaceListingComplianceStatus;
  publishedAt: string | null;
  unpublishedAt: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface UpsertPharmacyMarketplaceListingBody {
  regulatoryType?: ProductRegulationType;
  publicTitle?: string;
  publicSubtitle?: string | null;
  publicDescription?: string | null;
  publicPrice?: string | number | null;
  imageUrl?: string | null;
  categoryLabel?: string | null;
  isPubliclyVisible?: boolean;
}
