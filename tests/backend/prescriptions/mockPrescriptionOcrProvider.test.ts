import { assertEquals } from "https://deno.land/std@0.224.0/assert/mod.ts";
import {
  extractPrescriptionOcrFromText,
  runMockPrescriptionOcr,
} from "../../../backend/modules/prescriptions/services/mockPrescriptionOcrProvider.ts";

const testOpts = { sanitizeResources: false, sanitizeOps: false } as const;

Deno.test("runMockPrescriptionOcr uses env overrides", testOpts, async () => {
  const prevEmail = Deno.env.get("PRESCRIPTION_OCR_MOCK_EMAIL");
  const prevName = Deno.env.get("PRESCRIPTION_OCR_MOCK_NAME");
  Deno.env.set("PRESCRIPTION_OCR_MOCK_EMAIL", "ocr.mock@example.com");
  Deno.env.set("PRESCRIPTION_OCR_MOCK_NAME", "Dr OCR Mock");
  try {
    const result = await runMockPrescriptionOcr({
      storageKey: "prescription-documents/patient/doc.pdf",
      mimeType: "application/pdf",
    });
    assertEquals(result.extractedDoctorEmail, "ocr.mock@example.com");
    assertEquals(result.extractedDoctorName, "Dr OCR Mock");
  } finally {
    if (prevEmail === undefined) Deno.env.delete("PRESCRIPTION_OCR_MOCK_EMAIL");
    else Deno.env.set("PRESCRIPTION_OCR_MOCK_EMAIL", prevEmail);
    if (prevName === undefined) Deno.env.delete("PRESCRIPTION_OCR_MOCK_NAME");
    else Deno.env.set("PRESCRIPTION_OCR_MOCK_NAME", prevName);
  }
});

Deno.test("extractPrescriptionOcrFromText finds email and doctor line", testOpts, () => {
  const result = extractPrescriptionOcrFromText(
    "Contact: dr.bytes@cabinet.fr\nDr. Jean Dupont",
  );
  assertEquals(result.extractedDoctorEmail, "dr.bytes@cabinet.fr");
  assertEquals(result.extractedDoctorName, "Dr. Jean Dupont");
});
