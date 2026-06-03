import { assertEquals, assertRejects } from "https://deno.land/std@0.224.0/assert/mod.ts";
import {
  DisabledLuxembourgNationalVerifier,
} from "../../../backend/modules/integrations/national-billing/services/nationalProviderVerifier.ts";
import {
  NationalBillingService,
  NationalBillingServiceError,
} from "../../../backend/modules/integrations/national-billing/services/nationalBillingService.ts";
import type { NationalProviderLinkRow } from "../../../backend/modules/integrations/national-billing/types/nationalProviderLink.ts";

const testOpts = { sanitizeResources: false, sanitizeOps: false } as const;

class StubNationalRepo {
  row: NationalProviderLinkRow | null = null;

  findByTenantId(tenantId: string): Promise<NationalProviderLinkRow | null> {
    if (this.row?.tenant_id === tenantId) return Promise.resolve(this.row);
    return Promise.resolve(null);
  }

  upsertLinkRequest(
    input: Parameters<
      import("../../../backend/modules/integrations/national-billing/repositories/nationalProviderLinkRepository.ts").NationalProviderLinkRepository["upsertLinkRequest"]
    >[0],
  ): Promise<NationalProviderLinkRow> {
    this.row = {
      id: "11111111-1111-4111-8111-111111111111",
      tenant_id: input.tenantId,
      jurisdiction: input.jurisdiction,
      national_provider_id: input.nationalProviderId,
      national_establishment_id: input.nationalEstablishmentId,
      national_link_status: input.status,
      verified_at: input.verifiedAt,
      last_checked_at: new Date().toISOString(),
      verification_source: input.verificationSource,
      verification_notes: input.verificationNotes,
      created_at: new Date().toISOString(),
      updated_at: new Date().toISOString(),
    };
    return Promise.resolve(this.row);
  }

  updateStatus(
    input: Parameters<
      import("../../../backend/modules/integrations/national-billing/repositories/nationalProviderLinkRepository.ts").NationalProviderLinkRepository["updateStatus"]
    >[0],
  ): Promise<NationalProviderLinkRow | null> {
    if (!this.row || this.row.tenant_id !== input.tenantId) return Promise.resolve(null);
    this.row = {
      ...this.row,
      national_link_status: input.status,
      verified_at: input.verifiedAt,
      verification_source: input.verificationSource,
      verification_notes: input.verificationNotes ?? this.row.verification_notes,
      updated_at: new Date().toISOString(),
    };
    return Promise.resolve(this.row);
  }
}

Deno.test(
  "DisabledLuxembourgNationalVerifier returns pending",
  testOpts,
  async () => {
    const v = new DisabledLuxembourgNationalVerifier();
    const out = await v.verify({
      jurisdiction: "LU",
      nationalProviderId: "PH-123",
      nationalEstablishmentId: "EST-1",
    });
    assertEquals(out.result, "pending");
  },
);

Deno.test(
  "requestLink sets pending_verification when verifier disabled",
  testOpts,
  async () => {
    const repo = new StubNationalRepo();
    const service = new NationalBillingService(repo as never);
    const link = await service.requestLink({
      tenantId: "22222222-2222-4222-8222-222222222222",
      actorUserId: "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa",
      jurisdiction: "LU",
      nationalProviderId: "LU-PHARM-001",
      nationalEstablishmentId: "EST-99",
    });
    assertEquals(link.nationalLinkStatus, "pending_verification");
    assertEquals(link.nationalProviderId, "LU-PHARM-001");
  },
);

Deno.test(
  "requestLink rejects FR jurisdiction",
  testOpts,
  async () => {
    const repo = new StubNationalRepo();
    const service = new NationalBillingService(repo as never);
    await assertRejects(
      () =>
        service.requestLink({
          tenantId: "22222222-2222-4222-8222-222222222222",
          actorUserId: "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa",
          jurisdiction: "FR",
          nationalProviderId: "FR-1",
          nationalEstablishmentId: null,
        }),
      NationalBillingServiceError,
    );
  },
);
