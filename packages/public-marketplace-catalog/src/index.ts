export type {
  BuyerEligibility,
  CatalogProduct,
  MarketplaceDisplayMode,
  ProductRegulationType,
  ProductVisibility,
} from "./types";

export {
  buyerHasPharmacyContext,
  buyerIsApprovedB2BBuyer,
  canProductBeAddedToCart,
  canProductBePubliclyListed,
  isB2BOnly,
  isClinicalReferenceOnly,
  isPharmacyPrivateInventory,
  isPublicMarketplace,
  requiresPrescriptionFlow,
} from "./productGuards";

export {
  CATALOG_COMPLIANCE_FIXTURES,
  DEFAULT_PATIENT_BUYER,
  filterPublicCatalogProducts,
  getCatalogComplianceState,
  normalizeCatalogProduct,
  PRESCRIPTION_REFERENCE_COPY,
  PUBLIC_MARKETPLACE_COMPLIANCE_NOTICE,
  toGuardInput,
} from "./catalogCompliance";

export {
  countCatalogProductsMatching,
  filterAndSortCatalogProducts,
  findCatalogProductById,
  normalizeBrowseProduct,
  paginateCatalogProducts,
  uniqueCatalogBrands,
  uniqueCatalogCategories,
  type CatalogBrowseFilters,
  type CatalogBrowseProduct,
  type CatalogSortKey,
} from "./browseLogic";

export {
  mapCatalogProductToPresentation,
  type CatalogPresentationModel,
} from "./presentationAdapter";

export {
  DEFAULT_MEDILOOP_API_BASE,
  fetchPublicMarketplaceCatalog,
  fetchPublicMarketplaceListings,
  mapPublicListingToCatalogProduct,
  type FetchPublicMarketplaceListingsOptions,
  type PublicMarketplaceListingDto,
} from "./listings";
