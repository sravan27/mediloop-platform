import { assertEquals } from "https://deno.land/std@0.224.0/assert/mod.ts";
import { getPrescriptionOcrProvider } from "../../../backend/modules/prescriptions/ocr/prescriptionOcrProviderRegistry.ts";
import { mockPrescriptionOcrProvider } from "../../../backend/modules/prescriptions/ocr/providers/mockPrescriptionOcrProvider.ts";
import { googleVisionPrescriptionOcrProvider } from "../../../backend/modules/prescriptions/ocr/providers/googleVisionPrescriptionOcrProvider.ts";

const testOpts = { sanitizeResources: false, sanitizeOps: false } as const;

Deno.test("getPrescriptionOcrProvider resolves mock by default", testOpts, () => {
  const previous = Deno.env.get("PRESCRIPTION_OCR_PROVIDER");
  try {
    Deno.env.delete("PRESCRIPTION_OCR_PROVIDER");
    assertEquals(getPrescriptionOcrProvider().id, "mock");
    assertEquals(getPrescriptionOcrProvider("mock").id, "mock");
  } finally {
    if (previous === undefined) Deno.env.delete("PRESCRIPTION_OCR_PROVIDER");
    else Deno.env.set("PRESCRIPTION_OCR_PROVIDER", previous);
  }
});

Deno.test("getPrescriptionOcrProvider resolves google_vision", testOpts, () => {
  assertEquals(getPrescriptionOcrProvider("google_vision").id, "google_vision");
  assertEquals(
    getPrescriptionOcrProvider("google-vision").id,
    "google_vision",
  );
});

Deno.test("getPrescriptionOcrProvider resolves google_document_ai", testOpts, () => {
  assertEquals(getPrescriptionOcrProvider("google_document_ai").id, "google_document_ai");
  assertEquals(
    getPrescriptionOcrProvider("document_ai").id,
    "google_document_ai",
  );
});

Deno.test("mock provider implements PrescriptionOcrProvider.extract", testOpts, async () => {
  const previousEmail = Deno.env.get("PRESCRIPTION_OCR_MOCK_EMAIL");
  const previousDelay = Deno.env.get("PRESCRIPTION_OCR_MOCK_DELAY_MS");
  Deno.env.set("PRESCRIPTION_OCR_MOCK_EMAIL", "provider.mock@example.com");
  Deno.env.set("PRESCRIPTION_OCR_MOCK_DELAY_MS", "0");
  try {
    const result = await mockPrescriptionOcrProvider.extract({
      storageKey: "prescription-documents/patient/doc.pdf",
      mimeType: "application/pdf",
    });
    assertEquals(result.extractedDoctorEmail, "provider.mock@example.com");
  } finally {
    if (previousEmail === undefined) Deno.env.delete("PRESCRIPTION_OCR_MOCK_EMAIL");
    else Deno.env.set("PRESCRIPTION_OCR_MOCK_EMAIL", previousEmail);
    if (previousDelay === undefined) Deno.env.delete("PRESCRIPTION_OCR_MOCK_DELAY_MS");
    else Deno.env.set("PRESCRIPTION_OCR_MOCK_DELAY_MS", previousDelay);
  }
});

Deno.test("google_vision provider is registered", testOpts, () => {
  assertEquals(googleVisionPrescriptionOcrProvider.label.includes("Google"), true);
});
