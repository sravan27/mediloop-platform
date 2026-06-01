# Prescription upload OCR — integration outline (follow-up PR)

**Current state (PR #170):** `mockPrescriptionOcrProvider` — UTF-8 scan of file bytes + regex for email/RPPS/`Dr.` lines. Works for dev mock env vars and text-based PDFs only. **Does not read scanned images or handwriting.**

**Diagnostic script:** `backend/scripts/diagnose-prescription-document-ocr.ts` (`--json` supported)  
**UAT runbook:** `docs/operations/prescription-ocr-uat-runbook.md`

---

## Outcomes today

| `ocr_status` | Patient UI message | Meaning |
|--------------|-------------------|---------|
| `PENDING` / `PROCESSING` | Reading scan… | Background job running (Vision + optional Document AI fallback) |
| `FAILED` | Analysis could not finish | Exception, missing migration 124, or storage fetch failure |
| `COMPLETED` + no email | Analysis finished, no email found | OCR ran; no prescriber patterns (common for JPEG/PNG scans) |
| `COMPLETED` + email | Suggested prescriber from scan | Extraction + optional directory lookup |
| `SKIPPED` | Automatic reading not run | Patient opted out of third-party OCR (`auth.users.allow_third_party_ocr = false`) |

---

## Target architecture (production OCR)

```text
upload complete
  → prescriptionDocumentOcrService.scheduleProcessing()
  → PrescriptionOcrProvider (interface)
       ├── mock (dev / tests)
       ├── googleVision (primary printed text)
       └── googleDocumentAi (handwriting fallback when printed-text confidence low)
  → prescriptionOcrRepository.insertOcrResult()
  → doctor directory lookup (existing)
  → trust events (existing)
```

### Provider interface

```typescript
interface PrescriptionOcrProvider {
  readonly id: "mock" | "google_vision" | "google_document_ai";
  extract(input: {
    storageKey: string;
    mimeType: string;
    locale?: string; // default "fr"
  }): Promise<PrescriptionOcrExtraction>;
}
```

Selection via env: `PRESCRIPTION_OCR_PROVIDER=mock|google_vision` (default `mock` in dev).

### Google Cloud Vision pipeline (recommended PR scope)

1. **Fetch bytes** from R2 (reuse `fetchDocumentBytes` from mock provider).
2. **Primary pass — `DOCUMENT_TEXT_DETECTION`**
   - Good for printed prescriptions, stamps with typed clinic details.
   - Returns `fullTextAnnotation.text` + per-block confidence.
3. **Fallback — `TEXT_DETECTION` with image preprocessing**
   - When primary confidence &lt; threshold or no email/RPPS found:
   - Optional local preprocessing (contrast stretch, deskew) before second API call.
4. **Handwriting fallback (optional phase 2)**
   - Google Document AI **Form Parser** or **Enterprise Document OCR** with handwriting model.
   - Higher cost; use only when printed pass fails and patient has not entered email manually.
5. **Post-process** — reuse `extractPrescriptionOcrFromText()` on combined text; never store raw clinical free text in push notifications.

### Env / secrets

```env
PRESCRIPTION_OCR_PROVIDER=google_vision
GOOGLE_VISION_API_KEY=...                    # dev / simple setups
GOOGLE_APPLICATION_CREDENTIALS=/path/to/sa.json # or GOOGLE_SERVICE_ACCOUNT_JSON inline
GOOGLE_CLOUD_PROJECT=...
DOCUMENT_AI_PROCESSOR_ID=...              # Enterprise Document OCR or Form Parser processor
DOCUMENT_AI_LOCATION=eu                   # default eu
PRESCRIPTION_OCR_LOCALE=fr
PRESCRIPTION_OCR_MIN_CONFIDENCE=0.55
PRESCRIPTION_OCR_ENABLE_HANDWRITING_FALLBACK=1
PRESCRIPTION_OCR_STORE_RAW_TEXT=1             # set 0 to avoid storing OCR raw_text
```

When `PRESCRIPTION_OCR_ENABLE_HANDWRITING_FALLBACK=1` and Document AI is configured, the `google_vision` provider automatically retries with Document AI when printed-text OCR returns no email/RPPS or confidence is below `PRESCRIPTION_OCR_MIN_CONFIDENCE`. Set `PRESCRIPTION_OCR_PROVIDER=google_document_ai` to use Document AI only.

### Failure & privacy

- API errors → `ocr_status=FAILED`, trust event `PRESCRIPTION_DOCUMENT_OCR_FAILED`.
- Low confidence with partial email → store in `confidence` JSON; UI shows “verify this email” badge (`PatientUploadedPrescriptionsView`).
- Do not send image to third party when patient has opted out (`auth.users.allow_third_party_ocr`, migration 128, PR #187).
- Audit log: provider id, processing duration, confidence scores — not full OCR text in audit (future PR).

### Tests

- Unit: provider adapter with recorded Vision API fixtures (redacted JPEG samples).
- Integration: mock Vision HTTP server; assert email extraction from synthetic prescription PNG.
- Regression: water-damaged sample images marked `@slow` with expected “empty extraction” baseline.

### UI (minimal changes)

- Replace “OCR n'a pas abouti” vs “Aucun email extrait” with clearer copy:
  - Failed: “Automatic reading failed — enter doctor email manually.” — **done** (#183)
  - Empty: “We couldn't read prescriber details from this photo — enter email manually.” — **done** (#183)
- Optional: show confidence badge when partial extraction — **done** (OCR-G)
- Re-upload guidance on empty extraction — **done** (OCR-G)

### Estimated PR split

| PR | Scope |
|----|--------|
| OCR-A | `PrescriptionOcrProvider` interface + factory; wire into `prescriptionDocumentOcrService` — **done** (`backend/modules/prescriptions/ocr/`) |
| OCR-B | Google Vision printed-text adapter + env config — **done** (`googleVisionPrescriptionOcrProvider`) |
| OCR-C | Handwriting / Document AI fallback + confidence thresholds — **done** (`googleDocumentAiPrescriptionOcrProvider`, fallback in `googleVisionPrescriptionOcrProvider`) |
| OCR-D | UAT samples, diagnostic script docs, preference / retention review — **done** (`prescription-ocr-uat-runbook.md`, upgraded diagnose script) |
| OCR-E | Patient opt-out (`allow_third_party_ocr`), raw-text retention guard — **done** (#186–#187) |
| OCR-F | Skip-path service tests + runbook opt-out checks — **done** (#188) |
| OCR-G | Patient UI polish (confidence badge, re-upload guidance, doc sync) — **this PR** |

---

## Next (post-OCR track)

- **Attested digital artifact:** after doctor attests uploaded paper, generate a structured readable prescription artifact with QR/barcode and professional ID from LuxTrust/Docaposte flow (design PR first).
- **OCR observability:** enrich trust events with processing duration + confidence metadata.
- **Regression fixtures:** water-damaged sample images marked `@slow`.

---

## Water-damaged prescriptions

Even production OCR is **best-effort** on faded ink, smudges, and handwriting. Recommend:

- Patient manual email entry (already supported).
- Pharmacy professional verification (by design).
- Re-upload guidance in UI (“retake photo in good light, flat surface”) — **done** (OCR-G).
