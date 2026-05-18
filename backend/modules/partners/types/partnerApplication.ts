export const PARTNER_APPLICATION_STATUSES = [
  "pending",
  "reviewing",
  "approved",
  "rejected",
] as const;

export type PartnerApplicationStatus =
  (typeof PARTNER_APPLICATION_STATUSES)[number];

export const PARTNER_BUSINESS_TYPES = [
  "pharmaceutical_supplier",
  "medical_device_company",
  "parapharmacy_brand",
  "wellness_supplements_brand",
  "pharmacy_group",
  "healthcare_technology_provider",
  "logistics_delivery_partner",
  "clinic_healthcare_organization",
  "insurance_healthcare_partner",
  "other",
] as const;

export type PartnerBusinessType = (typeof PARTNER_BUSINESS_TYPES)[number];

export const PARTNERSHIP_INTERESTS = [
  "marketplace_seller",
  "b2b_pharmacy_distribution",
  "supplier_portal_access",
  "api_integration",
  "prescription_fulfilment",
  "logistics_delivery_integration",
  "white_label_enterprise",
  "healthcare_interoperability_apis",
  "advertising_promotions",
  "other",
] as const;

export type PartnershipInterest = (typeof PARTNERSHIP_INTERESTS)[number];

export interface PartnerApplication {
  id: string;
  companyName: string;
  businessType: PartnerBusinessType;
  country: string;
  website: string | null;
  companySize: string | null;
  firstName: string;
  lastName: string;
  businessEmail: string;
  phoneNumber: string | null;
  jobTitle: string | null;
  partnershipInterests: PartnershipInterest[];
  productsServicesDescription: string;
  suppliesPharmacies: boolean | null;
  countriesServed: string | null;
  expectedMonthlyOrderVolume: string | null;
  apiAccessRequired: boolean | null;
  complianceAccuracyConfirmed: boolean;
  contactConsentConfirmed: boolean;
  status: PartnerApplicationStatus;
  createdAt: string;
  updatedAt: string;
}

export interface CreatePartnerApplicationInput {
  companyName: string;
  businessType: string;
  country: string;
  website?: string | null;
  companySize?: string | null;
  firstName: string;
  lastName: string;
  businessEmail: string;
  phoneNumber?: string | null;
  jobTitle?: string | null;
  partnershipInterests: string[];
  productsServicesDescription: string;
  suppliesPharmacies?: boolean | null;
  countriesServed?: string | null;
  expectedMonthlyOrderVolume?: string | null;
  apiAccessRequired?: boolean | null;
  complianceAccuracyConfirmed: boolean;
  contactConsentConfirmed: boolean;
}

export interface PartnerApplicationCreated {
  id: string;
  status: PartnerApplicationStatus;
  createdAt: string;
}
