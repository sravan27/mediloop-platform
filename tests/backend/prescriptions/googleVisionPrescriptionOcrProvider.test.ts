import { assertEquals, assertRejects } from "https://deno.land/std@0.224.0/assert/mod.ts";
import { createGoogleVisionOcrClient } from "../../../backend/modules/prescriptions/ocr/googleVision/googleVisionOcrClient.ts";
import { createGoogleDocumentAiClient } from "../../../backend/modules/prescriptions/ocr/googleDocumentAi/googleDocumentAiClient.ts";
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

Deno.test("extractGoogleVisionPrescriptionOcrFromBytes runs Document AI fallback when enabled", testOpts, async () => {
  const previousFallback = Deno.env.get("PRESCRIPTION_OCR_ENABLE_HANDWRITING_FALLBACK");
  const previousProject = Deno.env.get("GOOGLE_CLOUD_PROJECT");
  const previousProcessor = Deno.env.get("DOCUMENT_AI_PROCESSOR_ID");
  Deno.env.set("PRESCRIPTION_OCR_ENABLE_HANDWRITING_FALLBACK", "1");
  Deno.env.set("GOOGLE_CLOUD_PROJECT", "mediloop-dev");
  Deno.env.set("DOCUMENT_AI_PROCESSOR_ID", "handwriting-processor");

  try {
    let visionCalls = 0;
    let documentAiCalls = 0;
    const visionClient = createGoogleVisionOcrClient({
      getApiKey: () => "test-api-key",
      fetchFn: async () => {
        visionCalls += 1;
        return new Response(JSON.stringify({
          responses: [{
            fullTextAnnotation: {
              text: "Dr. Marie Vision\nContact: unreadable",
              pages: [{ confidence: 0.2 }],
            },
          }],
        }), { status: 200 });
      },
    });
    const documentAiClient = createGoogleDocumentAiClient({
      getProjectId: () => "mediloop-dev",
      getProcessorId: () => "handwriting-processor",
      getLocation: () => "eu",
      getAccessToken: async () => "test-token",
      fetchFn: async () => {
        documentAiCalls += 1;
        return new Response(JSON.stringify({
          document: {
            text: "Dr. Marie Vision\nContact: dr.vision@cabinet.lu",
            pages: [{ layout: { confidence: 0.68 } }],
          },
        }), { status: 200 });
      },
    });

    const result = await extractGoogleVisionPrescriptionOcrFromBytes(
      {
        storageKey: "prescription-documents/patient/scan.jpg",
        mimeType: "image/jpeg",
      },
      new Uint8Array([255, 216, 255]),
      visionClient,
      documentAiClient,
    );

    assertEquals(visionCalls, 1);
    assertEquals(documentAiCalls, 1);
    assertEquals(result.extractedDoctorEmail, "dr.vision@cabinet.lu");
    assertEquals(result.confidence?.handwritingFallback, 1);
  } finally {
    if (previousFallback === undefined) {
      Deno.env.delete("PRESCRIPTION_OCR_ENABLE_HANDWRITING_FALLBACK");
    } else {
      Deno.env.set("PRESCRIPTION_OCR_ENABLE_HANDWRITING_FALLBACK", previousFallback);
    }
    if (previousProject === undefined) Deno.env.delete("GOOGLE_CLOUD_PROJECT");
    else Deno.env.set("GOOGLE_CLOUD_PROJECT", previousProject);
    if (previousProcessor === undefined) Deno.env.delete("DOCUMENT_AI_PROCESSOR_ID");
    else Deno.env.set("DOCUMENT_AI_PROCESSOR_ID", previousProcessor);
  }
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
