import { assertEquals, assertRejects } from "https://deno.land/std@0.224.0/assert/mod.ts";
import { createGoogleDocumentAiClient } from "../../../backend/modules/prescriptions/ocr/googleDocumentAi/googleDocumentAiClient.ts";
import { extractGoogleDocumentAiPrescriptionOcrFromBytes } from "../../../backend/modules/prescriptions/ocr/providers/googleDocumentAiPrescriptionOcrProvider.ts";

const testOpts = { sanitizeResources: false, sanitizeOps: false } as const;

const documentAiFixture = {
  document: {
    text: "Dr. Jean Script\nEmail: dr.script@handwriting.lu\nRPPS: 98765432109",
    pages: [{ layout: { confidence: 0.72 } }],
  },
};

Deno.test("createGoogleDocumentAiClient parses processDocument response", testOpts, async () => {
  const client = createGoogleDocumentAiClient({
    getProjectId: () => "mediloop-dev",
    getProcessorId: () => "abc123processor",
    getLocation: () => "eu",
    getAccessToken: async () => "test-token",
    fetchFn: async () =>
      new Response(JSON.stringify(documentAiFixture), { status: 200 }),
  });

  const result = await client.processDocument(new Uint8Array([1, 2, 3]), "image/jpeg");
  assertEquals(result.text.includes("dr.script@handwriting.lu"), true);
  assertEquals(result.confidence, 0.72);
});

Deno.test("extractGoogleDocumentAiPrescriptionOcrFromBytes extracts doctor email", testOpts, async () => {
  const client = createGoogleDocumentAiClient({
    getProjectId: () => "mediloop-dev",
    getProcessorId: () => "abc123processor",
    getLocation: () => "eu",
    getAccessToken: async () => "test-token",
    fetchFn: async () =>
      new Response(JSON.stringify(documentAiFixture), { status: 200 }),
  });

  const result = await extractGoogleDocumentAiPrescriptionOcrFromBytes(
    {
      storageKey: "prescription-documents/patient/handwriting.jpg",
      mimeType: "image/jpeg",
    },
    new Uint8Array([255, 216, 255]),
    client,
  );

  assertEquals(result.extractedDoctorEmail, "dr.script@handwriting.lu");
  assertEquals(result.extractedDoctorName, "Dr. Jean Script");
  assertEquals(result.confidence?.handwritingFallback, 1);
});

Deno.test("createGoogleDocumentAiClient surfaces API errors", testOpts, async () => {
  const client = createGoogleDocumentAiClient({
    getProjectId: () => "mediloop-dev",
    getProcessorId: () => "abc123processor",
    getLocation: () => "eu",
    getAccessToken: async () => "test-token",
    fetchFn: async () => new Response("quota exceeded", { status: 429 }),
  });

  await assertRejects(
    () => client.processDocument(new Uint8Array([1]), "image/jpeg"),
    Error,
    "Google Document AI failed (429)",
  );
});
