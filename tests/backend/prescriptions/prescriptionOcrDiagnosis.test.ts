import { assertEquals } from "https://deno.land/std@0.224.0/assert/mod.ts";
import { diagnoseOcrOutcome } from "../../../backend/modules/prescriptions/ocr/prescriptionOcrDiagnosis.ts";

const testOpts = { sanitizeResources: false, sanitizeOps: false } as const;

Deno.test("diagnoseOcrOutcome - failed", testOpts, () => {
  const d = diagnoseOcrOutcome({ ocrStatus: "FAILED" });
  assertEquals(d.code, "FAILED");
});

Deno.test("diagnoseOcrOutcome - in progress", testOpts, () => {
  const d = diagnoseOcrOutcome({ ocrStatus: "PROCESSING" });
  assertEquals(d.code, "IN_PROGRESS");
});

Deno.test("diagnoseOcrOutcome - completed empty", testOpts, () => {
  const d = diagnoseOcrOutcome({ ocrStatus: "COMPLETED" });
  assertEquals(d.code, "COMPLETED_EMPTY");
});

Deno.test("diagnoseOcrOutcome - completed with hints", testOpts, () => {
  const d = diagnoseOcrOutcome({
    ocrStatus: "COMPLETED",
    extractedDoctorEmail: "dr@example.com",
  });
  assertEquals(d.code, "COMPLETED_WITH_EXTRACTION");
});

Deno.test("diagnoseOcrOutcome - skipped", testOpts, () => {
  const d = diagnoseOcrOutcome({ ocrStatus: "SKIPPED" });
  assertEquals(d.code, "SKIPPED");
});
