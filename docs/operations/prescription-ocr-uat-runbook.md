# Prescription OCR UAT Runbook (OCR-D)

This runbook standardizes UAT verification for patient-uploaded prescription OCR outcomes.

## Scope

- Validate expected outcomes for `PENDING`, `PROCESSING`, `FAILED`, and `COMPLETED` states.
- Distinguish `COMPLETED` with extraction vs `COMPLETED` empty extraction.
- Verify diagnostics output and operational fallback paths.

## Prerequisites

- Backend running with access to the dev database.
- Patient upload flow available at `uploaded-prescriptions`.
- OCR provider env configured for the scenario under test.

Recommended env combinations:

```env
# Baseline
PRESCRIPTION_OCR_PROVIDER=google_vision

# Optional OCR-C fallback
PRESCRIPTION_OCR_ENABLE_HANDWRITING_FALLBACK=1
GOOGLE_CLOUD_PROJECT=<project>
DOCUMENT_AI_PROCESSOR_ID=<processor>
DOCUMENT_AI_LOCATION=eu
```

## UAT sample matrix

Use at least one sample per row:

1. **Printed, clean scan**  
   Expected: `COMPLETED_WITH_EXTRACTION` (doctor email/name likely present).
2. **Handwritten but legible scan**  
   Expected: `COMPLETED_WITH_EXTRACTION` or `COMPLETED_EMPTY` depending on quality.
3. **Water-damaged / blurred scan**  
   Expected: `COMPLETED_EMPTY` (not a technical failure).
4. **Induced technical failure** (misconfigured credentials / storage issue)  
   Expected: `FAILED`.
5. **Patient opt-out preference enabled** (`allow_third_party_ocr=false`)  
   Expected: `SKIPPED` with trust event `PRESCRIPTION_DOCUMENT_OCR_SKIPPED_BY_PREFERENCE`.

## Diagnostic script

Human-readable:

```bash
cd backend
deno run -A scripts/diagnose-prescription-document-ocr.ts <document-uuid>
```

JSON output (for bug reports and CI evidence):

```bash
cd backend
deno run -A scripts/diagnose-prescription-document-ocr.ts --json <document-uuid>
```

Latest upload for a patient:

```bash
cd backend
deno run -A scripts/diagnose-prescription-document-ocr.ts --latest-for-patient <patient-uuid>
```

## Acceptance checks

- The diagnosis code matches UI copy (`FAILED`, `IN_PROGRESS`, `COMPLETED_EMPTY`, `COMPLETED_WITH_EXTRACTION`, `SKIPPED`).
- For `SKIPPED`, confirm the reason is patient preference (not provider failure).
- `FAILED` always offers a manual doctor-email continuation path.
- `COMPLETED_EMPTY` is treated as normal for poor-quality scans (no false “system failure” messaging).
- Trust events include OCR event rows when processing has run.

## Preference and retention review (current policy)

- OCR text extraction is best-effort and should be minimized in downstream systems.
- Do not store full OCR free text in notifications or audit payloads.
- Keep provider metadata/confidence only where operationally required.
- Patient opt-out of third-party OCR remains a follow-up flag (future work).

## Rollout guidance

- Run this UAT matrix before enabling non-mock OCR on new environments.
- Include one `COMPLETED_EMPTY` and one `FAILED` evidence case in release notes.
