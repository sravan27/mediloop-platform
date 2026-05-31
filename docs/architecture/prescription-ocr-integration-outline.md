# Prescription upload OCR — integration outline (follow-up PR)

**Current state (PR #170):** `mockPrescriptionOcrProvider` — UTF-8 scan of file bytes + regex for email/RPPS/`Dr.` lines. Works for dev mock env vars and text-based PDFs only. **Does not read scanned images or handwriting.**

**Diagnostic script:** `backend/scripts/diagnose-prescription-document-ocr.ts`

---

## Outcomes today

| `ocr_status` | UI message | Meaning |
|--------------|------------|---------|
| `PENDING` / `PROCESSING` | OCR en cours… | Background job running |
| `FAILED` | L'analyse OCR n'a pas abouti | Exception, missing migration 124, or storage fetch failure |
| `COMPLETED` + no email | Aucun email extrait… | Mock ran; no text patterns found (normal for JPEG/PNG scans) |
| `COMPLETED` + email | Médecin suggéré après OCR | Extraction + optional directory lookup |

---

## Target architecture (production OCR)

```text
upload complete
  → prescriptionDocumentOcrService.scheduleProcessing()
  → PrescriptionOcrProvider (interface)
       ├── mock (dev / tests)
       ├── googleVision (primary)
       └── googleVisionHandwriting (fallback when printed-text confidence low)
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
PRESCRIPTION_OCR_LOCALE=fr
PRESCRIPTION_OCR_MIN_CONFIDENCE=0.55
PRESCRIPTION_OCR_ENABLE_HANDWRITING_FALLBACK=1
```

### Failure & privacy

- API errors → `ocr_status=FAILED`, trust event `PRESCRIPTION_DOCUMENT_OCR_FAILED`.
- Low confidence with partial email → store in `confidence` JSON; UI shows “verify this email”.
- Do not send image to third party when patient has opted out (future preference flag).
- Audit log: provider id, processing duration, confidence scores — not full OCR text in audit.

### Tests

- Unit: provider adapter with recorded Vision API fixtures (redacted JPEG samples).
- Integration: mock Vision HTTP server; assert email extraction from synthetic prescription PNG.
- Regression: water-damaged sample images marked `@slow` with expected “empty extraction” baseline.

### UI (minimal changes)

- Replace “OCR n'a pas abouti” vs “Aucun email extrait” with clearer copy:
  - Failed: “Automatic reading failed — enter doctor email manually.”
  - Empty: “We couldn't read prescriber details from this photo — enter email manually.”
- Optional: show confidence badge when partial extraction.

### Estimated PR split

| PR | Scope |
|----|--------|
| OCR-A | `PrescriptionOcrProvider` interface + factory; wire into `prescriptionDocumentOcrService` — **done** (`backend/modules/prescriptions/ocr/`) |
| OCR-B | Google Vision printed-text adapter + env config — **done** (`googleVisionPrescriptionOcrProvider`) |
| OCR-C | Handwriting / Document AI fallback + confidence thresholds |
| OCR-D | UAT samples, diagnostic script docs, preference / retention review |

---

## Water-damaged prescriptions

Even production OCR is **best-effort** on faded ink, smudges, and handwriting. Recommend:

- Patient manual email entry (already supported).
- Pharmacy professional verification (by design).
- Optional re-upload guidance in UI (“retake photo in good light, flat surface”).
