/** Mirrors backend/modules/partners/types/partnerApplication.ts */

export const PARTNER_BUSINESS_TYPES = [
  { value: "pharmaceutical_supplier", labelKey: "partnerApplication.businessType.pharmaceuticalSupplier" },
  { value: "medical_device_company", labelKey: "partnerApplication.businessType.medicalDevice" },
  { value: "parapharmacy_brand", labelKey: "partnerApplication.businessType.parapharmacyBrand" },
  { value: "wellness_supplements_brand", labelKey: "partnerApplication.businessType.wellnessSupplements" },
  { value: "pharmacy_group", labelKey: "partnerApplication.businessType.pharmacyGroup" },
  { value: "healthcare_technology_provider", labelKey: "partnerApplication.businessType.healthcareTechnology" },
  { value: "logistics_delivery_partner", labelKey: "partnerApplication.businessType.logisticsDelivery" },
  { value: "clinic_healthcare_organization", labelKey: "partnerApplication.businessType.clinicHealthcare" },
  { value: "insurance_healthcare_partner", labelKey: "partnerApplication.businessType.insuranceHealthcare" },
  { value: "other", labelKey: "partnerApplication.businessType.other" },
] as const;

export const PARTNERSHIP_INTERESTS = [
  { value: "marketplace_seller", labelKey: "partnerApplication.interest.marketplaceSeller" },
  { value: "b2b_pharmacy_distribution", labelKey: "partnerApplication.interest.b2bPharmacy" },
  { value: "supplier_portal_access", labelKey: "partnerApplication.interest.supplierPortal" },
  { value: "api_integration", labelKey: "partnerApplication.interest.apiIntegration" },
  { value: "prescription_fulfilment", labelKey: "partnerApplication.interest.prescriptionFulfilment" },
  { value: "logistics_delivery_integration", labelKey: "partnerApplication.interest.logisticsDelivery" },
  { value: "white_label_enterprise", labelKey: "partnerApplication.interest.whiteLabel" },
  { value: "healthcare_interoperability_apis", labelKey: "partnerApplication.interest.interoperability" },
  { value: "advertising_promotions", labelKey: "partnerApplication.interest.advertising" },
  { value: "other", labelKey: "partnerApplication.interest.other" },
] as const;

export const COMPANY_SIZE_OPTIONS = [
  "1-10",
  "11-50",
  "51-200",
  "201-1000",
  "1000+",
] as const;

export type PartnerApplicationFormState = {
  companyName: string;
  businessType: string;
  country: string;
  website: string;
  companySize: string;
  firstName: string;
  lastName: string;
  businessEmail: string;
  phoneNumber: string;
  jobTitle: string;
  partnershipInterests: string[];
  productsServicesDescription: string;
  suppliesPharmacies: "" | "yes" | "no";
  countriesServed: string;
  expectedMonthlyOrderVolume: string;
  apiAccessRequired: "" | "yes" | "no";
  complianceAccuracyConfirmed: boolean;
  contactConsentConfirmed: boolean;
};

export const EMPTY_PARTNER_APPLICATION_FORM: PartnerApplicationFormState = {
  companyName: "",
  businessType: "",
  country: "",
  website: "",
  companySize: "",
  firstName: "",
  lastName: "",
  businessEmail: "",
  phoneNumber: "",
  jobTitle: "",
  partnershipInterests: [],
  productsServicesDescription: "",
  suppliesPharmacies: "",
  countriesServed: "",
  expectedMonthlyOrderVolume: "",
  apiAccessRequired: "",
  complianceAccuracyConfirmed: false,
  contactConsentConfirmed: false,
};

export function validatePartnerApplicationForm(
  form: PartnerApplicationFormState,
): string[] {
  const errors: string[] = [];
  if (!form.companyName.trim()) errors.push("companyName");
  if (!form.businessType) errors.push("businessType");
  if (!form.country.trim()) errors.push("country");
  if (!form.firstName.trim()) errors.push("firstName");
  if (!form.lastName.trim()) errors.push("lastName");
  if (!form.businessEmail.trim()) errors.push("businessEmail");
  if (!form.productsServicesDescription.trim()) {
    errors.push("productsServicesDescription");
  }
  if (form.partnershipInterests.length === 0) {
    errors.push("partnershipInterests");
  }
  if (!form.complianceAccuracyConfirmed) {
    errors.push("complianceAccuracyConfirmed");
  }
  if (!form.contactConsentConfirmed) errors.push("contactConsentConfirmed");
  return errors;
}

export function formStateToApiPayload(form: PartnerApplicationFormState) {
  return {
    companyName: form.companyName.trim(),
    businessType: form.businessType,
    country: form.country.trim(),
    website: form.website.trim() || null,
    companySize: form.companySize || null,
    firstName: form.firstName.trim(),
    lastName: form.lastName.trim(),
    businessEmail: form.businessEmail.trim(),
    phoneNumber: form.phoneNumber.trim() || null,
    jobTitle: form.jobTitle.trim() || null,
    partnershipInterests: form.partnershipInterests,
    productsServicesDescription: form.productsServicesDescription.trim(),
    suppliesPharmacies: form.suppliesPharmacies === ""
      ? null
      : form.suppliesPharmacies === "yes",
    countriesServed: form.countriesServed.trim() || null,
    expectedMonthlyOrderVolume: form.expectedMonthlyOrderVolume.trim() || null,
    apiAccessRequired: form.apiAccessRequired === ""
      ? null
      : form.apiAccessRequired === "yes",
    complianceAccuracyConfirmed: form.complianceAccuracyConfirmed,
    contactConsentConfirmed: form.contactConsentConfirmed,
  };
}
