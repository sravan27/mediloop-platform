import { assertEquals } from "https://deno.land/std@0.224.0/assert/mod.ts";
import {
  decodeBdpmFileBytes,
  detectBdpmTextEncoding,
  isValidUtf8,
} from "../../../backend/modules/medication/parsers/bdpmTextEncoding.ts";
import { parseBdpmFlatFileDirectory } from "../../../backend/modules/medication/parsers/bdpmFlatFileParser.ts";
import { BDPM_FLAT_FIXTURE_DIR } from "../../../backend/modules/medication/adapters/bdpmMedicationAdapter.ts";
import { join } from "jsr:@std/path";
import { copy } from "jsr:@std/fs";

const testOpts = { sanitizeResources: false, sanitizeOps: false } as const;

/** Build a Latin-1 COMPO line: "comprimé" as bytes 0xE9 (invalid lone UTF-8). */function latin1CompoLine(): Uint8Array {
  const chunks: number[] = [];
  const pushUtf8 = (s: string) => {
    chunks.push(...new TextEncoder().encode(s));
  };
  pushUtf8("60001234\tcomprim");
  chunks.push(0xe9);
  pushUtf8("\t12345\tPARACETAMOL\t500 mg\tun comprim");
  chunks.push(0xe9);
  pushUtf8("\tSA\t1\n");
  return new Uint8Array(chunks);
}

Deno.test({
  name: "bdpmTextEncoding detects invalid UTF-8 as windows-1252",
  ...testOpts,
}, () => {
  const bytes = latin1CompoLine();
  assertEquals(isValidUtf8(bytes), false);
  assertEquals(detectBdpmTextEncoding(bytes), "windows-1252");
  const decoded = decodeBdpmFileBytes(bytes, "CIS_COMPO_bdpm.txt", "auto");
  assertEquals(decoded.encoding, "windows-1252");
  assertEquals(decoded.text.includes("comprimé"), true);
  assertEquals(decoded.text.includes("PARACETAMOL"), true);
  assertEquals(decoded.warnings.length, 1);
});

Deno.test({
  name: "bdpmTextEncoding keeps valid UTF-8 fixtures",
  ...testOpts,
}, async () => {
  const bytes = await Deno.readFile(
    join(BDPM_FLAT_FIXTURE_DIR, "CIS_COMPO_bdpm.txt"),
  );
  assertEquals(isValidUtf8(bytes), true);
  assertEquals(detectBdpmTextEncoding(bytes), "utf-8");
  const decoded = decodeBdpmFileBytes(bytes, "CIS_COMPO_bdpm.txt", "auto");
  assertEquals(decoded.encoding, "utf-8");
  assertEquals(decoded.text.includes("comprimé"), true);
  assertEquals(decoded.warnings.length, 0);
});

Deno.test({
  name: "BdpmFlatFileParser reads Latin-1 COMPO with preserved accents",
  ...testOpts,
}, async () => {
  const tmp = await Deno.makeTempDir();
  try {
    await copy(BDPM_FLAT_FIXTURE_DIR, tmp, { overwrite: true });
    await Deno.writeFile(
      join(tmp, "CIS_COMPO_bdpm.txt"),
      latin1CompoLine(),
    );
    const result = await parseBdpmFlatFileDirectory({
      fileDir: tmp,
      sourceVersion: "bdpm-encoding-test",
    });
    const row = result.records.find((r) => r.code === "3400930000000");
    assertEquals(row?.activeSubstance, "PARACETAMOL");
    assertEquals(
      result.fileEncodings?.["CIS_COMPO_bdpm.txt"],
      "windows-1252",
    );
    assertEquals(
      result.warnings.some((w) => w.includes("Windows-1252")),
      true,
    );
  } finally {
    await Deno.remove(tmp, { recursive: true });
  }
});
