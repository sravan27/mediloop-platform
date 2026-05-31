/**
 * Re-run OCR for an uploaded prescription document (e.g. after fixing mock provider).
 *
 * Uses the same dev DB as `deno task start-app` (not TEST_DATABASE_URL).
 *
 *   cd backend
 *   deno run -A scripts/retry-prescription-document-ocr.ts 9e3578e3-0edb-4504-a6d4-520174ed0476
 */

Deno.env.set("MEDILOOP_IGNORE_TEST_DATABASE_URL", "1");

const documentId = Deno.args[0];
if (!documentId) {
  console.error(
    "Usage: deno run -A scripts/retry-prescription-document-ocr.ts <document-uuid>",
  );
  Deno.exit(1);
}

const { prescriptionDocumentOcrService } = await import(
  "../modules/prescriptions/services/prescriptionDocumentOcrService.ts"
);
const { prescriptionDocumentRepository } = await import(
  "../modules/prescriptions/repositories/prescriptionDocumentRepository.ts"
);

const doc = await prescriptionDocumentRepository.getById(documentId);
if (!doc) {
  console.error(`Document not found: ${documentId}`);
  console.error(
    "Tip: scripts use the dev database (DATABASE_URL / Vault dev), not TEST_DATABASE_URL.",
  );
  Deno.exit(1);
}

console.log(`Re-running OCR for ${documentId} (was: ${doc.ocrStatus})…`);
await prescriptionDocumentOcrService.processDocument(documentId);
const updated = await prescriptionDocumentRepository.getById(documentId);
console.log(`Done. ocr_status=${updated?.ocrStatus}`);
