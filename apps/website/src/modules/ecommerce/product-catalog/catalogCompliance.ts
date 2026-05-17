import type { BuyerEligibility, MarketplaceDisplayMode, ProductRegulationType, ProductVisibility } from "../types/domain";
import {
  canProductBeAddedToCart,
  canProductBePubliclyListed,
  isClinicalReferenceOnly,
  requiresPrescriptionFlow,
} from "../compliance/productGuards";

/** Shown on reference-only / prescription catalogue rows (not checkout copy). */
export const PRESCRIPTION_REFERENCE_COPY =
  "Prescription-only reference. Fulfilment must go through a signed prescription and pharmacy workflow.";

/** Phrases that must not appear in patient marketplace compliance UI. */
export const FORBIDDEN_MARKETPLACE_UI_PHRASES = [
  "official qr",
  "cpam",
  "cns checkout",
  "prescription checkout",
  "dsp status",
] as const;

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

export const DEFAULT_PATIENT_BUYER: BuyerEligibility = {
  isAuthenticated: true,
  roles: ["patient"],
  tenantTypes: ["personal_health"],
};

export function normalizeCatalogProduct(product: CatalogProduct): CatalogProduct {
  const visibility = product.visibility ?? "public_marketplace";
  let regulationType = product.regulationType ??
    (product.prescription_required ? "prescription_required" : "parapharmacy");

  let marketplaceDisplayMode = product.marketplaceDisplayMode ??
    (requiresPrescriptionFlow(regulationType) ? "reference_only" : "purchasable");

  if (requiresPrescriptionFlow(regulationType)) {
    marketplaceDisplayMode = "reference_only";
  }

  return {
    ...product,
    visibility,
    regulationType,
    marketplaceDisplayMode,
    prescription_required: requiresPrescriptionFlow(regulationType),
  };
}

export function toGuardInput(product: CatalogProduct) {
  const normalized = normalizeCatalogProduct(product);
  return {
    visibility: normalized.visibility!,
    regulationType: normalized.regulationType!,
    marketplaceDisplayMode: normalized.marketplaceDisplayMode,
  };
}

export interface CatalogComplianceState {
  isPubliclyListed: boolean;
  canAddToCart: boolean;
  isReferenceOnly: boolean;
  requiresPrescription: boolean;
  showPrescriptionNotice: boolean;
}

export function getCatalogComplianceState(
  product: CatalogProduct,
  buyer: BuyerEligibility = DEFAULT_PATIENT_BUYER,
): CatalogComplianceState {
  const input = toGuardInput(product);
  const isReferenceOnly = isClinicalReferenceOnly(input);
  return {
    isPubliclyListed: canProductBePubliclyListed(input),
    canAddToCart: canProductBeAddedToCart(input, buyer),
    isReferenceOnly,
    requiresPrescription: requiresPrescriptionFlow(input.regulationType),
    showPrescriptionNotice: isReferenceOnly,
  };
}

export function filterPublicCatalogProducts(products: CatalogProduct[]): CatalogProduct[] {
  return products
    .map(normalizeCatalogProduct)
    .filter((p) => canProductBePubliclyListed(toGuardInput(p)));
}

/** Demo rows for compliance QA — merged into catalog in ProductsPage. */
export const CATALOG_COMPLIANCE_FIXTURES: CatalogProduct[] = [
  {
    id: "rx-ref-amoxicillin",
    name: "Amoxicillin 500mg (reference)",
    description: "FHIR Medication reference — not sold via marketplace cart",
    price: 0,
    image: "https://images.unsplash.com/photo-1584308666744-24d5c474f2bc?w=400",
    category: "pharmacy",
    subcategory: "Antibiotics",
    type: "Prescription medicine",
    brand: "PharmaCare",
    stock: 0,
    regulationType: "prescription_required",
    visibility: "public_marketplace",
    marketplaceDisplayMode: "reference_only",
    createdAt: new Date("2024-01-01"),
  },
  {
    id: "rx-secured-morphine",
    name: "Morphine sulfate (secured reference)",
    description: "Secured prescription reference listing",
    price: 0,
    image: "https://images.unsplash.com/photo-1576602976047-174eefc2d1b?w=400",
    category: "pharmacy",
    subcategory: "Analgesics",
    type: "Secured prescription",
    brand: "PharmaCare",
    stock: 0,
    regulationType: "secured_prescription_required",
    visibility: "public_marketplace",
    marketplaceDisplayMode: "reference_only",
    createdAt: new Date("2024-01-02"),
  },
  {
    id: "internal-pharmacy-stock",
    name: "Internal pharmacy stock (hidden)",
    description: "Private inventory — must not appear on public marketplace",
    price: 12,
    image: "https://images.unsplash.com/photo-1587854692152-c75fce85135c?w=400",
    category: "pharmacy",
    subcategory: "Internal",
    type: "Inventory",
    brand: "Pharmacy",
    stock: 100,
    regulationType: "otc",
    visibility: "private_pharmacy_inventory",
    marketplaceDisplayMode: "purchasable",
    createdAt: new Date("2024-01-03"),
  },
  {
    id: "b2b-supplier-paracetamol",
    name: "Paracetamol bulk pack (B2B)",
    description: "Supplier catalogue — not on public patient marketplace",
    price: 89,
    image: "https://images.unsplash.com/photo-1584308666744-24d5c474f2bc?w=400",
    category: "pharmacy",
    subcategory: "Wholesale",
    type: "B2B",
    brand: "WholesaleCo",
    stock: 500,
    regulationType: "otc",
    visibility: "b2b_supplier_catalogue",
    marketplaceDisplayMode: "purchasable",
    createdAt: new Date("2024-01-04"),
  },
];

export function complianceNoticeIsSafeCopy(): boolean {
  const lower = PRESCRIPTION_REFERENCE_COPY.toLowerCase();
  return !FORBIDDEN_MARKETPLACE_UI_PHRASES.some((phrase) => lower.includes(phrase));
}
