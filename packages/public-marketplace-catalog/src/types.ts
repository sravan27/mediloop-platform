export type ProductRegulationType =
  | "otc"
  | "parapharmacy"
  | "wellness"
  | "prescription_required"
  | "secured_prescription_required"
  | "pharmacy_only"
  | "controlled_substance";

export type ProductVisibility =
  | "public_marketplace"
  | "private_pharmacy_inventory"
  | "b2b_supplier_catalogue";

export type MarketplaceDisplayMode = "purchasable" | "reference_only";

export interface CatalogProduct {
  id: string;
  name: string;
  description: string;
  price: number;
  image: string;
  category: string;
  subcategory?: string;
  type: string;
  brand: string;
  stock: number;
  createdAt?: Date;
  /** @deprecated Use regulationType — kept for legacy mock rows */
  prescription_required?: boolean;
  regulationType?: ProductRegulationType;
  visibility?: ProductVisibility;
  marketplaceDisplayMode?: MarketplaceDisplayMode;
}

export interface BuyerEligibility {
  isAuthenticated: boolean;
  roles: string[];
  tenantTypes: string[];
}
