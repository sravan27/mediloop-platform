/**
 * For Providers gateway navigation — P-UX-1.
 * Separate from Solutions (patient/clinical marketing pages).
 */

export const LEGACY_PARTNER_HASHES = ["#/partner", "#partner"] as const;

/** Dashboard supplier workspace entry for onboarded suppliers only. */
export const SUPPLIER_PORTAL_RETURN_PATH = "/supplier/orders";

export const PROVIDER_GATEWAY_ROUTES = {
  becomePartner: "#/become-partner",
  applyPartnership: "#/become-partner/apply",
  supplierPortal: "#/providers/supplier-portal",
  pharmacySolutions: "#/providers/pharmacy-solutions",
  clinicsHospitals: "#/providers/clinics-hospitals",
  partnerProgram: "#/providers/partner-program",
} as const;

export type ProviderNavItemId =
  | "become-partner"
  | "supplier-portal"
  | "pharmacy-solutions"
  | "clinics-hospitals"
  | "partner-program";

export interface ProviderNavItem {
  id: ProviderNavItemId;
  /** i18n key suffix under nav.* */
  labelKey: string;
  href: string;
}

export function buildSupplierPortalLoginUrl(
  dashboardBaseUrl: string,
  returnPath: string = SUPPLIER_PORTAL_RETURN_PATH,
): string {
  const base = dashboardBaseUrl.replace(/\/$/, "");
  const params = new URLSearchParams({
    intent: "supplier",
    returnTo: returnPath,
  });
  return `${base}/login?${params.toString()}`;
}

/** Top-level “For Providers” menu — all website routes (no dashboard embed). */
export function buildProviderNavItems(): ProviderNavItem[] {
  return [
    {
      id: "become-partner",
      labelKey: "partner",
      href: PROVIDER_GATEWAY_ROUTES.becomePartner,
    },
    {
      id: "supplier-portal",
      labelKey: "supplierPortal",
      href: PROVIDER_GATEWAY_ROUTES.supplierPortal,
    },
    {
      id: "pharmacy-solutions",
      labelKey: "pharmacySolutions",
      href: PROVIDER_GATEWAY_ROUTES.pharmacySolutions,
    },
    {
      id: "clinics-hospitals",
      labelKey: "clinicsHospitals",
      href: PROVIDER_GATEWAY_ROUTES.clinicsHospitals,
    },
    {
      id: "partner-program",
      labelKey: "partnerProgram",
      href: PROVIDER_GATEWAY_ROUTES.partnerProgram,
    },
  ];
}

/** Public ecommerce product mega-menu category ids (no B2B wholesaler). */
export const PUBLIC_PRODUCT_CATEGORY_IDS = [
  "all",
  "parapharmacy",
  "wearables",
] as const;

export function assertNoLegacyPartnerHashes(links: string[]): void {
  for (const href of links) {
    if (LEGACY_PARTNER_HASHES.some((legacy) => href === legacy)) {
      throw new Error(`Legacy partner hash still in use: ${href}`);
    }
  }
}
