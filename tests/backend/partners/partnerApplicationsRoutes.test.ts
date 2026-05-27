import { assertEquals } from "https://deno.land/std@0.224.0/assert/mod.ts";
import { createPartnerApplicationHandler } from "../../../backend/modules/partners/routes/partnerApplications.ts";
import { PartnerApplicationService } from "../../../backend/modules/partners/services/partnerApplicationService.ts";

const testOpts = { sanitizeResources: false, sanitizeOps: false } as const;
function fabricate(body: unknown) {
  const captured = { status: 0, body: null as unknown, type: "" };
  const ctx = {
    state: {},
    request: {
      ip: "127.0.0.1",
      headers: new Headers({ "content-length": "1" }),
      body() {
        return { value: Promise.resolve(body) };
      },
    },
    response: {
      headers: new Headers(),
      get status() {
        return captured.status;
      },
      set status(v: number) {
        captured.status = v;
      },
      get body() {
        return captured.body;
      },
      set body(v: unknown) {
        captured.body = v;
      },
      get type() {
        return captured.type;
      },
      set type(v: string) {
        captured.type = v;
      },
    },
  };
  return { ctx, captured };
}

Deno.test(
  "POST handler — returns 201 without authentication",
  testOpts,
  async () => {
    const service = new PartnerApplicationService({
      create: async () => ({
        id: "uuid",
        companyName: "X",
        businessType: "other",
        country: "LU",
        website: null,
        companySize: null,
        firstName: "A",
        lastName: "B",
        businessEmail: "a@b.co",
        phoneNumber: null,
        jobTitle: null,
        partnershipInterests: ["other"],
        productsServicesDescription: "Desc",
        suppliesPharmacies: null,
        countriesServed: null,
        expectedMonthlyOrderVolume: null,
        apiAccessRequired: null,
        complianceAccuracyConfirmed: true,
        contactConsentConfirmed: true,
        status: "pending",
        createdAt: "2026-01-01T00:00:00Z",
        updatedAt: "2026-01-01T00:00:00Z",
      }),
    } as never);

    const handler = createPartnerApplicationHandler(service);
    const { ctx, captured } = fabricate({
      companyName: "X",
      businessType: "other",
      country: "LU",
      firstName: "A",
      lastName: "B",
      businessEmail: "a@b.co",
      partnershipInterests: ["other"],
      productsServicesDescription: "Desc",
      complianceAccuracyConfirmed: true,
      contactConsentConfirmed: true,
    });
    await handler(ctx as never);
    assertEquals(captured.status, 201);
    assertEquals((captured.body as { status: string }).status, "pending");
  },
);
