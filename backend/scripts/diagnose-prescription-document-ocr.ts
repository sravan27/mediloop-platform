/**
 * Diagnose OCR outcome for a patient-uploaded prescription document.
 *
 * Uses the same dev DB as `deno task start-app` (not TEST_DATABASE_URL).
 *
 * Usage:
 *   cd backend && deno run -A scripts/diagnose-prescription-document-ocr.ts <document-uuid>
 *   cd backend && deno run -A scripts/diagnose-prescription-document-ocr.ts --latest-for-patient <patient-uuid>
 *
 * Prints whether OCR failed, completed with no extraction, or completed with hints.
 */

Deno.env.set("MEDILOOP_IGNORE_TEST_DATABASE_URL", "1");

const { postgresService } = await import("../shared/services/postgresService.ts");

function maskHost(url: string): string {
  try {
    const u = new URL(url);
    return `${u.protocol}//${u.hostname}${u.pathname ? "…" : ""}`;
  } catch {
    return "(invalid url)";
  }
}

async function diagnoseDocument(documentId: string): Promise<void> {
  const docResult = await postgresService.query(
    `SELECT id, patient_id, ocr_status, trust_status, mime_type, original_file_key,
            original_file_url, created_at, updated_at
     FROM public.prescription_documents
     WHERE id = $1::uuid`,
    [documentId],
  );
  const doc = docResult.rows[0] as Record<string, unknown> | undefined;
  if (!doc) {
    console.error(`Document not found: ${documentId}`);
    Deno.exit(1);
  }

  const ocrResult = await postgresService.query(
    `SELECT provider, status, extracted_doctor_email, extracted_doctor_name,
            extracted_rpps, error_message, processed_at, confidence
     FROM public.prescription_ocr_results
     WHERE prescription_document_id = $1::uuid`,
    [documentId],
  );
  const ocr = ocrResult.rows[0] as Record<string, unknown> | undefined;

  const events = await postgresService.query(
    `SELECT event_type, created_at, metadata
     FROM public.prescription_trust_events
     WHERE prescription_document_id = $1::uuid
       AND event_type LIKE '%OCR%'
     ORDER BY created_at ASC`,
    [documentId],
  );

  const ocrStatus = String(doc.ocr_status ?? "");
  const hasEmail = Boolean(ocr?.extracted_doctor_email);
  const hasName = Boolean(ocr?.extracted_doctor_name);

  let outcome: string;
  if (ocrStatus === "FAILED") {
    outcome = "FAILED — OCR job errored (see error_message / trust events)";
  } else if (ocrStatus === "PENDING" || ocrStatus === "PROCESSING") {
    outcome = "IN PROGRESS — wait or restart backend if stuck";
  } else if (ocrStatus === "COMPLETED" && !hasEmail && !hasName) {
    outcome =
      "COMPLETED BUT EMPTY — mock OCR ran but found no email/RPPS (expected for photo scans)";
  } else if (ocrStatus === "COMPLETED") {
    outcome = "COMPLETED WITH EXTRACTION — prescriber hints available";
  } else {
    outcome = `UNKNOWN STATUS (${ocrStatus})`;
  }

  console.log("\n=== Prescription upload OCR diagnosis ===\n");
  console.log(`Document id:     ${doc.id}`);
  console.log(`Patient id:      ${doc.patient_id}`);
  console.log(`OCR status:      ${ocrStatus}`);
  console.log(`Trust status:    ${doc.trust_status}`);
  console.log(`MIME type:       ${doc.mime_type}`);
  console.log(`Storage key:     ${doc.original_file_key ?? "(none)"}`);
  console.log(
    `Storage URL:     ${doc.original_file_url ? maskHost(String(doc.original_file_url)) : "(none)"}`,
  );
  console.log(`\nOutcome:         ${outcome}`);

  if (ocr) {
    console.log("\n--- OCR result row ---");
    console.log(`Provider:        ${ocr.provider}`);
    console.log(`Result status:   ${ocr.status}`);
    console.log(`Doctor email:    ${ocr.extracted_doctor_email ?? "(none)"}`);
    console.log(`Doctor name:     ${ocr.extracted_doctor_name ?? "(none)"}`);
    console.log(`RPPS:            ${ocr.extracted_rpps ?? "(none)"}`);
    console.log(`Error:           ${ocr.error_message ?? "(none)"}`);
    console.log(`Processed at:    ${ocr.processed_at ?? "(none)"}`);
  } else {
    console.log("\n(No prescription_ocr_results row — migration 124 missing or OCR never ran)");
  }

  if (events.rows.length > 0) {
    console.log("\n--- OCR trust events ---");
    for (const row of events.rows) {
      console.log(
        `  ${row.created_at}  ${row.event_type}  ${JSON.stringify(row.metadata ?? {})}`,
      );
    }
  }

  console.log("\n--- OCR providers ---");
  console.log(
    "Default: PRESCRIPTION_OCR_PROVIDER=mock (dev). Production image OCR: google_vision.",
  );
  console.log(
    "Set GOOGLE_VISION_API_KEY or GOOGLE_APPLICATION_CREDENTIALS for Google Vision.",
  );
  console.log(
    "Dev mock overrides: PRESCRIPTION_OCR_MOCK_EMAIL / PRESCRIPTION_OCR_MOCK_NAME.\n",
  );
}

const arg = Deno.args[0];
const arg2 = Deno.args[1];

if (!arg) {
  console.error(
    "Usage: deno run -A scripts/diagnose-prescription-document-ocr.ts <document-uuid>",
  );
  console.error(
    "   or: deno run -A scripts/diagnose-prescription-document-ocr.ts --latest-for-patient <patient-uuid>",
  );
  Deno.exit(1);
}

if (arg === "--latest-for-patient" && arg2) {
  const latest = await postgresService.query(
    `SELECT id FROM public.prescription_documents
     WHERE patient_id = $1::uuid
     ORDER BY created_at DESC
     LIMIT 1`,
    [arg2],
  );
  const id = latest.rows[0]?.id;
  if (!id) {
    console.error(`No uploads found for patient ${arg2}`);
    Deno.exit(1);
  }
  await diagnoseDocument(String(id));
} else {
  await diagnoseDocument(arg);
}
