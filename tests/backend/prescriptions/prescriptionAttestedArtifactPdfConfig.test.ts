import { assertEquals } from "https://deno.land/std@0.224.0/assert/mod.ts";
import {
  isPrescriptionAttestedArtifactEnabled,
  isPrescriptionAttestedArtifactPdfEnabled,
} from "../../../backend/modules/prescriptions/attestedArtifact/prescriptionAttestedArtifactConfig.ts";

const testOpts = { sanitizeResources: false, sanitizeOps: false } as const;

Deno.test({
  name: "PDF enabled only when artifact and PDF flags are on",
  ...testOpts,
  fn: () => {
    const env = new Map<string, string>([
      ["PRESCRIPTION_ATTESTED_ARTIFACT_ENABLED", "1"],
      ["PRESCRIPTION_ATTESTED_ARTIFACT_PDF_ENABLED", "1"],
    ]);
    const get = (key: string) => env.get(key);
    assertEquals(isPrescriptionAttestedArtifactEnabled({ get }), true);
    assertEquals(isPrescriptionAttestedArtifactPdfEnabled({ get }), true);

    env.set("PRESCRIPTION_ATTESTED_ARTIFACT_PDF_ENABLED", "0");
    assertEquals(isPrescriptionAttestedArtifactPdfEnabled({ get }), false);

    env.delete("PRESCRIPTION_ATTESTED_ARTIFACT_ENABLED");
    assertEquals(isPrescriptionAttestedArtifactPdfEnabled({ get }), false);
  },
});
