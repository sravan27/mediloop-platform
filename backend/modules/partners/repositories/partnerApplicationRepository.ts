import { postgresService } from "../../../shared/services/postgresService.ts";
import type {
  CreatePartnerApplicationInput,
  PartnerApplication,
  PartnerApplicationStatus,
  PartnershipInterest,
  PartnerBusinessType,
} from "../types/partnerApplication.ts";

function rowToApplication(row: Record<string, unknown>): PartnerApplication {
  const interests = row.partnership_interests;
  return {
    id: String(row.id),
    companyName: String(row.company_name),
    businessType: String(row.business_type) as PartnerBusinessType,
    country: String(row.country),
    website: row.website != null ? String(row.website) : null,
    companySize: row.company_size != null ? String(row.company_size) : null,
    firstName: String(row.first_name),
    lastName: String(row.last_name),
    businessEmail: String(row.business_email),
    phoneNumber: row.phone_number != null ? String(row.phone_number) : null,
    jobTitle: row.job_title != null ? String(row.job_title) : null,
    partnershipInterests: Array.isArray(interests)
      ? interests.map(String) as PartnershipInterest[]
      : [],
    productsServicesDescription: String(row.products_services_description),
    suppliesPharmacies: row.supplies_pharmacies === null
      ? null
      : Boolean(row.supplies_pharmacies),
    countriesServed: row.countries_served != null
      ? String(row.countries_served)
      : null,
    expectedMonthlyOrderVolume: row.expected_monthly_order_volume != null
      ? String(row.expected_monthly_order_volume)
      : null,
    apiAccessRequired: row.api_access_required === null
      ? null
      : Boolean(row.api_access_required),
    complianceAccuracyConfirmed: Boolean(row.compliance_accuracy_confirmed),
    contactConsentConfirmed: Boolean(row.contact_consent_confirmed),
    status: String(row.status) as PartnerApplicationStatus,
    createdAt: String(row.created_at),
    updatedAt: String(row.updated_at),
  };
}

export class PartnerApplicationRepository {
  async create(
    input: CreatePartnerApplicationInput & {
      businessType: PartnerBusinessType;
      partnershipInterests: PartnershipInterest[];
    },
  ): Promise<PartnerApplication> {
    const { rows } = await postgresService.query(
      `
      INSERT INTO partner_applications (
        company_name,
        business_type,
        country,
        website,
        company_size,
        first_name,
        last_name,
        business_email,
        phone_number,
        job_title,
        partnership_interests,
        products_services_description,
        supplies_pharmacies,
        countries_served,
        expected_monthly_order_volume,
        api_access_required,
        compliance_accuracy_confirmed,
        contact_consent_confirmed,
        status
      ) VALUES (
        $1, $2, $3, $4, $5, $6, $7, $8, $9, $10,
        $11::text[], $12, $13, $14, $15, $16, $17, $18, 'pending'
      )
      RETURNING
        id::text,
        company_name,
        business_type,
        country,
        website,
        company_size,
        first_name,
        last_name,
        business_email,
        phone_number,
        job_title,
        partnership_interests,
        products_services_description,
        supplies_pharmacies,
        countries_served,
        expected_monthly_order_volume,
        api_access_required,
        compliance_accuracy_confirmed,
        contact_consent_confirmed,
        status,
        created_at,
        updated_at
      `,
      [
        input.companyName,
        input.businessType,
        input.country,
        input.website ?? null,
        input.companySize ?? null,
        input.firstName,
        input.lastName,
        input.businessEmail,
        input.phoneNumber ?? null,
        input.jobTitle ?? null,
        input.partnershipInterests,
        input.productsServicesDescription,
        input.suppliesPharmacies ?? null,
        input.countriesServed ?? null,
        input.expectedMonthlyOrderVolume ?? null,
        input.apiAccessRequired ?? null,
        input.complianceAccuracyConfirmed,
        input.contactConsentConfirmed,
      ],
    );

    const row = rows[0];
    if (!row) {
      throw new Error("Failed to insert partner application");
    }
    return rowToApplication(row);
  }
}

export const partnerApplicationRepository = new PartnerApplicationRepository();
