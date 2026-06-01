import { assertEquals } from "https://deno.land/std@0.224.0/assert/mod.ts";
import {
  rawOcrTextForStorage,
  shouldStorePrescriptionOcrRawText,
} from "../../../backend/modules/prescriptions/ocr/prescriptionOcrPrivacy.ts";

const testOpts = { sanitizeResources: false, sanitizeOps: false } as const;

function withEnv(name: string, value: string | undefined, fn: () => void): void {
  const previous = Deno.env.get(name);
  try {
    if (value === undefined) Deno.env.delete(name);
    else Deno.env.set(name, value);
    fn();
  } finally {
    if (previous === undefined) Deno.env.delete(name);
    else Deno.env.set(name, previous);
  }
}

Deno.test("shouldStorePrescriptionOcrRawText defaults to true", testOpts, () => {
  withEnv("PRESCRIPTION_OCR_STORE_RAW_TEXT", undefined, () => {
    assertEquals(shouldStorePrescriptionOcrRawText(), true);
  });
});

Deno.test("shouldStorePrescriptionOcrRawText false values disable storage", testOpts, () => {
  withEnv("PRESCRIPTION_OCR_STORE_RAW_TEXT", "0", () => {
    assertEquals(shouldStorePrescriptionOcrRawText(), false);
    assertEquals(rawOcrTextForStorage("hello"), null);
  });
});

Deno.test("rawOcrTextForStorage sanitizes when enabled", testOpts, () => {
  withEnv("PRESCRIPTION_OCR_STORE_RAW_TEXT", "1", () => {
    assertEquals(rawOcrTextForStorage("a\0b"), "ab");
  });
});
