import { assertEquals } from "https://deno.land/std@0.224.0/assert/mod.ts";
import { PrescriberMedicationCatalogService } from "../../../backend/modules/medication/services/prescriberMedicationCatalogService.ts";
import type { MedicationCatalogSearchFilters } from "../../../backend/modules/medication/repositories/medicationCatalogSearchRepository.ts";
import type { PharmacyMedicationCatalogSearchResult } from "../../../backend/modules/medication/types/pharmacyMedicationCatalog.ts";

const testOpts = { sanitizeResources: false, sanitizeOps: false } as const;

const actor = {
  userId: "doc-1",
  role: "doctor",
  tenantId: "11111111-1111-4111-8111-111111111111",
  membershipId: "mem-1",
};

Deno.test({
  name: "prescriber catalog search — LU prescription includes FR country filter",
  ...testOpts,
}, async () => {
  let captured: MedicationCatalogSearchFilters | undefined;
  const repo = {
    search: async (filters: MedicationCatalogSearchFilters) => {
      captured = filters;
      return { items: [], total: 0 } satisfies PharmacyMedicationCatalogSearchResult;
    },
    getById: async () => null,
  };

  const service = new PrescriberMedicationCatalogService(repo as never);
  await service.search(actor, { search: "Doliprane", country: "LU" });

  if (!captured) throw new Error("expected repo.search to be called");
  assertEquals(captured.countryCodes, ["LU", "FR"]);
});
