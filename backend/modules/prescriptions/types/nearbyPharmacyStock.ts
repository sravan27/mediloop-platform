import type { PharmacyShortageTransferMatchType } from "./pharmacyShortageTransferCandidate.ts";

export type NearbyPharmacyEstimatedAvailability =
  | "in_stock"
  | "partial"
  | "unknown";

export interface NearbyPharmacyCandidate {
  pharmacyTenantId: string;
  pharmacyName: string;
  distanceKm: number;
  matchType: PharmacyShortageTransferMatchType;
  availableItemCount: number;
  missingItemCount: number;
  totalItemCount: number;
  estimatedAvailability: NearbyPharmacyEstimatedAvailability;
  addressSummary: string | null;
  openingStatus: string | null;
  deliveryAvailable: boolean | null;
  /** UI hint — transfer workflow is PR3. */
  selectAction: "select_candidate_intent";
}

export interface NearbyPharmacyStockLookupResult {
  notificationId: string;
  searchRadiusKm: number;
  anchorLat: number;
  anchorLng: number;
  allItemsAvailable: NearbyPharmacyCandidate[];
  partialItemsAvailable: NearbyPharmacyCandidate[];
  selectedCandidatePharmacyTenantId: string | null;
}

export interface SelectTransferCandidateInput {
  candidatePharmacyTenantId: string;
}
