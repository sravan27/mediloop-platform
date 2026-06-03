import { assertEquals } from "https://deno.land/std@0.224.0/assert/mod.ts";
import {
  classifyOcrFailure,
  ocrErrorMessageForClient,
  sanitizeOcrTrustEventMetadata,
} from "../../../backend/modules/prescriptions/ocr/sanitizeOcrClientError.ts";

Deno.test("classifyOcrFailure maps billing errors to provider_billing_disabled", () => {
  const code = classifyOcrFailure(
    new Error(
      'Google Vision API failed (403): { "error": { "reason": "BILLING_DISABLED" } }',
    ),
  );
  assertEquals(code, "provider_billing_disabled");
});

Deno.test("ocrErrorMessageForClient hides provider diagnostic codes", () => {
  assertEquals(ocrErrorMessageForClient("provider_billing_disabled"), null);
  assertEquals(
    ocrErrorMessageForClient("patient_opted_out_third_party_ocr"),
    "Automatic reading was skipped based on your privacy settings.",
  );
});

Deno.test("sanitizeOcrTrustEventMetadata strips raw OCR failure payloads", () => {
  assertEquals(
    sanitizeOcrTrustEventMetadata("PRESCRIPTION_DOCUMENT_OCR_FAILED", {
      error: "Google Vision API failed (403): secret stuff",
      errorCode: "provider_billing_disabled",
    }),
    { errorCode: "provider_billing_disabled" },
  );
});
