import { assertEquals, assertRejects } from "https://deno.land/std@0.224.0/assert/mod.ts";
import { createGoogleVisionOcrClient } from "../../../backend/modules/prescriptions/ocr/googleVision/googleVisionOcrClient.ts";
import { extractGoogleVisionPrescriptionOcrFromBytes } from "../../../backend/modules/prescriptions/ocr/providers/googleVisionPrescriptionOcrProvider.ts";

const testOpts = { sanitizeResources: false, sanitizeOps: false } as const;

const visionFixture = {
  responses: [{
    fullTextAnnotation: {
      text: "Dr. Marie Vision\nContact: dr.vision@cabinet.lu\nRPPS: 12345678901",
      pages: [{ confidence: 0.91 }],
    },
  }],
};

Deno.test("createGoogleVisionOcrClient parses DOCUMENT_TEXT_DETECTION response", testOpts, async () => {
  const client = createGoogleVisionOcrClient({
    getApiKey: () => "test-api-key",
    fetchFn: async () =>
      new Response(JSON.stringify(visionFixture), { status: 200 }),
  });

  const result = await client.detectText(new Uint8Array([1, 2, 3]));
  assertEquals(result.text.includes("dr.vision@cabinet.lu"), true);
  assertEquals(result.confidence, 0.91);
  assertEquals(result.featureType, "DOCUMENT_TEXT_DETECTION");
});

Deno.test("extractGoogleVisionPrescriptionOcrFromBytes extracts doctor email from image bytes", testOpts, async () => {
  const client = createGoogleVisionOcrClient({
    getApiKey: () => "test-api-key",
    fetchFn: async () =>
      new Response(JSON.stringify(visionFixture), { status: 200 }),
  });

  const result = await extractGoogleVisionPrescriptionOcrFromBytes(
    {
      storageKey: "prescription-documents/patient/scan.jpg",
      mimeType: "image/jpeg",
    },
    new Uint8Array([255, 216, 255]),
    client,
  );

  assertEquals(result.extractedDoctorEmail, "dr.vision@cabinet.lu");
  assertEquals(result.extractedDoctorName, "Dr. Marie Vision");
  assertEquals(result.confidence?.documentText, 0.91);
});

Deno.test("createGoogleVisionOcrClient surfaces Vision API errors", testOpts, async () => {
  const client = createGoogleVisionOcrClient({
    getApiKey: () => "test-api-key",
    fetchFn: async () => new Response("quota exceeded", { status: 429 }),
  });

  await assertRejects(
    () => client.detectText(new Uint8Array([1])),
    Error,
    "Google Vision API failed (429)",
  );
});
