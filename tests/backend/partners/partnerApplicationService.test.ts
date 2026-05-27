/**
 * Partnership application intake — lead workflow only (no users / tenants).
 */

import { assertEquals, assertRejects } from "https://deno.land/std@0.224.0/assert/mod.ts";
import { PartnerApplicationService } from "../../../backend/modules/partners/services/partnerApplicationService.ts";
import type { PartnerApplication } from "../../../backend/modules/partners/types/partnerApplication.ts";
import type { PartnerApplicationRepository } from "../../../backend/modules/partners/repositories/partnerApplicationRepository.ts";

const testOpts = { sanitizeResources: false, sanitizeOps: false } as const;

const validPayload = {
  companyName: "Acme Pharma SA",
  businessType: "pharmaceutical_supplier",
  country: "Luxembourg",
  website: "https://acme.example",
  companySize: "51-200",
  firstName: "Jean",
  lastName: "Dupont",
  businessEmail: "jean.dupont@acme.example",
  phoneNumber: "+352 123 456",
  jobTitle: "Partnerships Director",
  partnershipInterests: [
    "b2b_pharmacy_distribution",
    "supplier_portal_access",
  ],
  productsServicesDescription:
    "Wholesale OTC and parapharmacy catalogue for pharmacy networks.",
  suppliesPharmacies: true,
  countriesServed: "LU, FR, BE",
  expectedMonthlyOrderVolume: "500-1000 orders",
  apiAccessRequired: false,
  complianceAccuracyConfirmed: true,
  contactConsentConfirmed: true,
};
function mockRepo(
  onCreate?: (input: unknown) => Promise<PartnerApplication>,
): PartnerApplicationRepository {
  return {
    create: onCreate ?? (async () => ({
      id: "app-11111111-1111-4111-8111-111111111111",
      companyName: validPayload.companyName,
      businessType: "pharmaceutical_supplier",
      country: validPayload.country,
      website: validPayload.website,
      companySize: validPayload.companySize,
      firstName: validPayload.firstName,
      lastName: validPayload.lastName,
      businessEmail: validPayload.businessEmail,
      phoneNumber: validPayload.phoneNumber,
      jobTitle: validPayload.jobTitle,
      partnershipInterests: validPayload.partnershipInterests as PartnerApplication["partnershipInterests"],
      productsServicesDescription: validPayload.productsServicesDescription,
      suppliesPharmacies: true,
      countriesServed: validPayload.countriesServed,
      expectedMonthlyOrderVolume: validPayload.expectedMonthlyOrderVolume,
      apiAccessRequired: false,
      complianceAccuracyConfirmed: true,
      contactConsentConfirmed: true,
      status: "pending",
      createdAt: "2026-05-16T12:00:00.000Z",
      updatedAt: "2026-05-16T12:00:00.000Z",
    })),
  } as PartnerApplicationRepository;
}

Deno.test(
  "PartnerApplicationService — successful submission returns pending application",
  testOpts,
  async () => {
    const service = new PartnerApplicationService(mockRepo());
    const result = await service.submit(validPayload);
    assertEquals(result.status, "pending");
    assertEquals(result.id, "app-11111111-1111-4111-8111-111111111111");
    assertEquals(typeof result.createdAt, "string");
  },
);

Deno.test(
  "PartnerApplicationService — rejects missing required company name",
  testOpts,
  async () => {
    const service = new PartnerApplicationService(mockRepo());
    await assertRejects(
      () => service.submit({ ...validPayload, companyName: "" }),
      Error,
      "companyName is required",
    );
  },
);

Deno.test(
  "PartnerApplicationService — rejects invalid business type",
  testOpts,
  async () => {
    const service = new PartnerApplicationService(mockRepo());
    await assertRejects(
      () => service.submit({ ...validPayload, businessType: "fake_type" }),
      Error,
      "businessType is not supported",
    );
  },
);

Deno.test(
  "PartnerApplicationService — rejects empty partnership interests",
  testOpts,
  async () => {
    const service = new PartnerApplicationService(mockRepo());
    await assertRejects(
      () => service.submit({ ...validPayload, partnershipInterests: [] }),
      Error,
      "Select at least one partnership interest",
    );
  },
);

Deno.test(
  "PartnerApplicationService — requires compliance checkboxes",
  testOpts,
  async () => {
    const service = new PartnerApplicationService(mockRepo());
    await assertRejects(
      () =>
        service.submit({
          ...validPayload,
          complianceAccuracyConfirmed: false,
        }),
      Error,
      "Compliance acknowledgement is required",
    );
    await assertRejects(
      () =>
        service.submit({
          ...validPayload,
          contactConsentConfirmed: false,
        }),
      Error,
      "Contact consent is required",
    );
  },
);

Deno.test(
  "PartnerApplicationService — persists interests and does not create auth or tenant",
  testOpts,
  async () => {
    let captured: unknown = null;
    const service = new PartnerApplicationService(
      mockRepo(async (input) => {
        captured = input;
        return await mockRepo().create(
          input as Parameters<PartnerApplicationRepository["create"]>[0],
        );
      }),
    );
    await service.submit(validPayload);
    const row = captured as Record<string, unknown>;
    assertEquals(row.businessEmail, "jean.dupont@acme.example");
    assertEquals(
      row.partnershipInterests,
      ["b2b_pharmacy_distribution", "supplier_portal_access"],
    );
    assertEquals("userId" in row, false);
    assertEquals("supplierTenantId" in row, false);
    assertEquals("password" in row, false);
  },
);
