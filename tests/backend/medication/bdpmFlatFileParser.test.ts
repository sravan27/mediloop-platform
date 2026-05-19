import { assertEquals, assertRejects } from "https://deno.land/std@0.224.0/assert/mod.ts";
import {
  BdpmMissingRequiredFileError,
  parseBdpmFlatFileDirectory,
  resolveBdpmSourceVersion,
} from "../../../backend/modules/medication/parsers/bdpmFlatFileParser.ts";
import {
  BDPM_FLAT_CIP_ONLY_DIR,
  BDPM_FLAT_FIXTURE_DIR,
  BDPM_FLAT_MISSING_CIP_DIR,
} from "../../../backend/modules/medication/adapters/bdpmMedicationAdapter.ts";
import { evaluatePublicMarketplaceSale } from "../../../backend/modules/medication/services/medicationComplianceGuards.ts";

const testOpts = { sanitizeResources: false, sanitizeOps: false } as const;

Deno.test({
  name: "BdpmFlatFileParser golden minimal directory",
  ...testOpts,
}, async () => {
  const result = await parseBdpmFlatFileDirectory({
    fileDir: BDPM_FLAT_FIXTURE_DIR,
    sourceVersion: "bdpm-2026-05-19",
  });

  assertEquals(result.sourceVersion, "bdpm-2026-05-19");
  assertEquals(result.records.length, 2);
  assertEquals(result.filesProcessed.includes("CIS_CIP_bdpm.txt"), true);
  assertEquals(result.filesProcessed.includes("CIS_COMPO_bdpm.txt"), true);
  assertEquals(result.filesProcessed.includes("CIS_ATC_bdpm.txt"), true);

  const paracetamol = result.records.find((r) => r.code === "3400930000000");
  assertEquals(paracetamol?.activeSubstance, "PARACETAMOL");
  assertEquals(paracetamol?.atcCode, "N02BE01");
  assertEquals(paracetamol?.packageUnitCount, 16);
  assertEquals(paracetamol?.prescriptionRequired, true);

  const morphine = result.records.find((r) => r.code === "3400970000006");
  assertEquals(morphine?.isControlled, true);
  assertEquals(morphine?.requiresSecureFlow, true);
  assertEquals(morphine?.atcCode, "N02AA01");
});

Deno.test({
  name: "BdpmFlatFileParser missing required file fails clearly",
  ...testOpts,
}, async () => {
  await assertRejects(
    () => parseBdpmFlatFileDirectory({ fileDir: BDPM_FLAT_MISSING_CIP_DIR }),
    BdpmMissingRequiredFileError,
    "CIS_CIP_bdpm.txt",
  );
});

Deno.test({
  name: "BdpmFlatFileParser missing optional files warns",
  ...testOpts,
}, async () => {
  const result = await parseBdpmFlatFileDirectory({
    fileDir: BDPM_FLAT_CIP_ONLY_DIR,
  });
  assertEquals(result.records.length, 1);
  assertEquals(result.warnings.length >= 2, true);
  assertEquals(
    result.warnings.some((w) => w.includes("CIS_COMPO_bdpm.txt")),
    true,
  );
});

Deno.test({
  name: "BdpmFlatFileParser derive source version from directory name",
  ...testOpts,
}, () => {
  assertEquals(
    resolveBdpmSourceVersion("/data/bdpm/2026-05-15"),
    "bdpm-2026-05-15",
  );
});

Deno.test({
  name: "Bdpm flat-file import blocks public marketplace sale for all rows",
  ...testOpts,
}, async () => {
  const result = await parseBdpmFlatFileDirectory({
    fileDir: BDPM_FLAT_FIXTURE_DIR,
  });
  for (const record of result.records) {
    const decision = evaluatePublicMarketplaceSale(
      {
        prescriptionRequired: record.prescriptionRequired,
        requiresSecureFlow: record.requiresSecureFlow,
      },
      { visibility: "public_marketplace", marketplaceDisplayMode: "standard" },
    );
    assertEquals(decision.allowed, false);
  }
});
