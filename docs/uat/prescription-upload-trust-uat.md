# Patient upload trust & pharmacy link — UAT runbook

**One-pass smoke test** for patient paper upload → progressive trust → explicit link to e-prescription → pharmacy preparation trust panel.

**Time:** ~30–45 minutes with patient + pharmacist test users.

**Shipped in:**

| PR | Scope |
|----|--------|
| [#170](https://github.com/sbenou/mediloop-platform/pull/170) | Migrations 123–126, patient upload API, OCR (mock), doctor attestation, trust timeline |
| [#171](https://github.com/sbenou/mediloop-platform/pull/171) | Pharmacy preparation trust panel (informational; pharmacist acknowledge) |
| [#172](https://github.com/sbenou/mediloop-platform/pull/172) | Link upload to e-prescription (`prescription_id` FK), auto-link on route, fulfilment bridge UI |
| [#183–#188](https://github.com/sbenou/mediloop-platform/pulls?q=is%3Apr+OCR) | Production OCR providers (Vision / Document AI), UAT diagnostics, opt-out, skip hardening |
| OCR-G | Patient UI polish: confidence badge, re-upload guidance, trust timeline copy |
| [#191–#194](https://github.com/sbenou/mediloop-platform/pulls?q=is%3Apr+attested) | **H-track:** attested digital artifact — schema, builder, verify API, dashboard panel |
| H5 (optional) | Server-rendered PDF in R2 + **Download PDF** in dashboard |

**Pair with:**

- Pharmacy fulfilment checklist: [pharmacy-fulfilment-uat-checklist.md](./pharmacy-fulfilment-uat-checklist.md)
- Full order lifecycle: [mediloop-order-lifecycle-uat.md](./mediloop-order-lifecycle-uat.md)
- Compliance matrix: [prescription-lifecycle-compliance-matrix.md](./prescription-lifecycle-compliance-matrix.md)
- Attested digital artifact (post-attestation): [prescription-attested-digital-artifact-design.md](../architecture/prescription-attested-digital-artifact-design.md)
- Readiness: `deno run -A backend/scripts/check-uat-order-lifecycle-readiness.ts`

---

## Purpose

Validate the **patient paper upload trust path** end to end:

```text
Patient uploads PDF/image → integrity + OCR + optional doctor attestation
  → (optional) link to signed e-prescription
  → route to pharmacy
  → pharmacist sees trust panel on preparation page
  → pharmacist records review (not auto-trust)
```

**Compliance boundary:** Trust signals are **informational**. Pharmacist dispensing verification remains professional responsibility. No automatic authentication or dispensing approval from upload trust alone.

---

## Roles & URLs

| Role | Surface | Key paths |
|------|---------|-----------|
| Patient | Dashboard | Sidebar → **Prescriptions → Uploaded prescriptions** (`?view=uploaded-prescriptions`) |
| Patient | Dashboard | Sidebar → **Prescriptions → E-prescriptions** (`?view=prescriptions`) — route to pharmacy |
| Pharmacist | Dashboard | `/pharmacy/prescriptions` → `/pharmacy/prescriptions/:inboxId/preparation` |

**Local defaults:**

| Service | URL |
|---------|-----|
| Dashboard | `http://localhost:5173` (Vite; port may vary) |
| Backend API | `http://localhost:8000` |

---

## Prerequisites

Complete before starting. Mark each when ready.

| # | Check | Pass | Notes |
|---|--------|:----:|-------|
| P1 | Migrations **123–129** applied | [ ] | Through `prescription_document_attested_artifacts` (migration 129) |
| P2 | Readiness script — no blocking `FAIL` | [ ] | `deno run -A backend/scripts/check-uat-order-lifecycle-readiness.ts` |
| P3 | **Patient** test user exists | [ ] | Separate login or incognito |
| P4 | **Pharmacist** test user at target pharmacy | [ ] | Same tenant patient will route to |
| P5 | Patient has at least one **signed** e-prescription | [ ] | Required for link + route scenarios |
| P6 | **R2 / file storage** configured | [ ] | Upload fails without storage |
| P7 | Backend + dashboard running | [ ] | e.g. `deno task start-app` + dashboard `npm run dev` |
| P8 | Mock OCR env (recommended for dev) | [ ] | See [Mock OCR](#mock-ocr-dev) below |
| P9 | Attested artifact flags (H-track) | [ ] | See [Attested digital artifact](#attested-digital-artifact-h-track) below |

### Mock OCR (dev)

In `.env.development` (or `.env.test`):

```env
PRESCRIPTION_OCR_MOCK_EMAIL=ocr.mock@example.com
PRESCRIPTION_OCR_MOCK_NAME=Dr OCR Mock
PRESCRIPTION_OCR_MOCK_DELAY_MS=800
```

Without mock env, OCR may still run but prescriber hints depend on provider configuration.

### Attested digital artifact (H-track)

In `.env.development` (backend must restart; outbox publisher running):

```env
PRESCRIPTION_ATTESTED_ARTIFACT_ENABLED=1
# Optional server PDF (H5) — requires R2 configured (P6)
PRESCRIPTION_ATTESTED_ARTIFACT_PDF_ENABLED=1
MEDILOOP_PUBLIC_API_BASE=http://localhost:8000
```

Apply migration 129 if not already:

```bash
cd backend && MEDILOOP_IGNORE_TEST_DATABASE_URL=1 deno run -A scripts/apply-prescription-document-attested-artifact-migration.ts
```

---

## Scenario A — Explicit link (happy path)

**Goal:** Patient links upload to signed e-Rx; pharmacist sees trust panel **without** amber warning.

| # | Actor | Step | Where | Pass if | ✓ |
|---|-------|------|-------|---------|:-:|
| A1 | Patient | Upload PDF or image | **Uploaded prescriptions** → upload panel | Upload completes; detail view opens | [ ] |
| A2 | Patient | Wait for OCR | Upload detail — trust timeline | OCR status moves to `COMPLETED` (polls every ~2s while pending) | [ ] |
| A3 | Patient | Confirm doctor email (if prompted) | Same detail view | Doctor lookup / attestation flow completes or is skipped | [ ] |
| A4 | Patient | Open **Pharmacy fulfilment** card | Upload detail (`upload-link-prescription-panel`) | Dropdown lists signed e-prescriptions | [ ] |
| A5 | Patient | Select signed e-Rx → **Link upload** | Same card (`confirm-link-prescription`) | Toast “Upload linked”; panel shows linked Rx id + status | [ ] |
| A6 | Patient | Click **Send to pharmacy** | Same card (`route-linked-prescription`) | Route modal; toast “Sent to pharmacy” | [ ] |
| A7 | Pharmacist | Accept inbox (if not already) | `/pharmacy/prescriptions` | Inbox `accepted` | [ ] |
| A8 | Pharmacist | Open preparation | `/pharmacy/prescriptions/:inboxId/preparation` | **Patient-uploaded prescription** card visible (`pharmacy-upload-trust-panel`) | [ ] |
| A9 | Pharmacist | Inspect trust panel | Preparation page | Trust timeline + SHA-256 shown; **no amber warning** | [ ] |
| A10 | Pharmacist | **Mark as reviewed** | Trust panel acknowledge button | Toast “Review recorded”; trust status includes pharmacy review | [ ] |

### Pass criteria (Scenario A)

- [ ] `linkSource` is `"prescription"` (not `"patient_latest"`) — see [API verification](#optional-api-verification)
- [ ] Amber box `upload-trust-link-warning` is **absent**
- [ ] Document SHA-256 on pharmacy panel matches patient upload detail

---

## Scenario B — Auto-link on route

**Goal:** When patient routes e-Rx without manual link, system auto-links if exactly **one** unlinked upload exists in the **last 14 days**.

| # | Actor | Step | Where | Pass if | ✓ |
|---|-------|------|-------|---------|:-:|
| B1 | Patient | Ensure **one** recent unlinked upload | Uploaded prescriptions list | Single upload, not linked to any Rx | [ ] |
| B2 | Patient | Route **signed** e-Rx to pharmacy (do **not** link first) | **E-prescriptions** → route modal | Route succeeds | [ ] |
| B3 | Pharmacist | Open preparation for that inbox | Preparation page | Trust panel visible | [ ] |
| B4 | — | Verify link resolution | Trust panel / API | `linkSource: "prescription"` (auto-linked) | [ ] |

### Auto-link will **not** fire when

| Condition | Expected behaviour |
|-----------|-------------------|
| Zero unlinked uploads | No trust panel, or panel from prior linked upload only |
| **Two or more** unlinked uploads in 14 days | Ambiguous — no auto-link; amber warning if latest upload shown |
| E-Rx already has a linked upload | No second link |
| Upload older than 14 days | Not in auto-link candidate set |

---

## Scenario C — Amber warning (control test)

**Goal:** Confirm PR #171 warning still appears when upload is **not** explicitly linked.

**Setup:** Patient has upload(s) **and** a signed e-Rx. Route e-Rx **without** linking (and without satisfying auto-link rules in Scenario B).

| # | Actor | Step | Where | Pass if | ✓ |
|---|-------|------|-------|---------|:-:|
| C1 | Patient | Route signed e-Rx directly | E-prescriptions | Inbox created at pharmacy | [ ] |
| C2 | Pharmacist | Open preparation | Preparation page | Trust panel shows latest patient upload | [ ] |
| C3 | Pharmacist | Read warning | Trust panel (`upload-trust-link-warning`) | Amber box: “Showing the patient's most recent upload — not explicitly linked…” | [ ] |

This is the **before/after** comparison PR #172 is meant to improve (Scenario A vs C).

---

## Scenario H — Attested digital artifact (H-track)

**Goal:** After doctor attestation, patient and pharmacist see a structured digital copy with verification QR; optional server PDF download.

**Setup:** P9 enabled; complete doctor attestation on an upload (Scenario A steps A1–A3 or attestation-only path).

| # | Actor | Step | Where | Pass if | ✓ |
|---|-------|------|-------|---------|:-:|
| H1 | Patient | Open attested upload detail | Upload detail — **Digital attested copy** card | Panel visible (`attested-upload-artifact-panel`); pending → preview or failed message | [ ] |
| H2 | Patient | Doctor attests **with linked signed e-Rx** | Same panel after link + attest | Preview shows medication lines; content badge “Linked signed e-prescription” | [ ] |
| H3 | Patient | Doctor attests **without** linked e-Rx | New upload, attest only | Summary shows prescriber; **no** fabricated medication lines; disclaimer visible | [ ] |
| H4 | — | Public verify | Open verify URL from panel (incognito) | `GET /api/prescriptions/upload-document-verify/{ref}` → `valid: true`, no clinical payload | [ ] |
| H5 | Pharmacist | Preparation trust panel | `/pharmacy/prescriptions/:inboxId/preparation` | Digital attested copy section when doctor-attested | [ ] |
| H6 | Patient | Print / client PDF | **Print / save as PDF** on panel | Browser print shows summary + QR | [ ] |
| H7 | Patient | Server PDF (if P9 PDF flag) | **Download PDF** button | PDF opens; matches summary; DB `rendered_pdf_r2_key` non-null | [ ] |

### Pass criteria (Scenario H)

- [ ] Trust event `ATTESTED_DIGITAL_ARTIFACT_CREATED` on document (optional DB check)
- [ ] H4 verify returns `valid: true` for active artifact
- [ ] H2 vs H3 content source behaviour matches design (linked lines vs disclaimer-only)
- [ ] H7 N/A if `PRESCRIPTION_ATTESTED_ARTIFACT_PDF_ENABLED` is off

---

## Edge cases

| Case | Action | Expected | ✓ |
|------|--------|----------|:-:|
| E1 | Link same upload to same Rx again | Success (idempotent); no duplicate trust events breaking UI | [ ] |
| E2 | Link second upload to Rx that already has one | Error: “This prescription already has a linked upload” | [ ] |
| E3 | Link upload to draft (non-signed) e-Rx | Not in dropdown; API returns `prescription_not_linkable` if forced | [ ] |
| E4 | Link after doctor attestation complete | Link persists; trust timeline unchanged except link event | [ ] |
| E5 | Patient with no signed e-Rx | Link panel shows “No signed e-prescriptions available to link” | [ ] |
| E6 | OCR completes with no email | Upload detail shows re-upload tips (`ocr-reupload-guidance`) | [ ] |
| E7 | OCR low confidence + email | Amber confidence badge (`ocr-confidence-badge`) on upload detail | [ ] |
| E8 | Patient disables third-party OCR in profile | New upload shows `SKIPPED` OCR; manual email still works | [ ] |
| E9 | Artifact still building | Panel shows pending (`attested-artifact-pending`); polls until ready | [ ] |
| E10 | Artifact build failed | Trust event `ATTESTED_DIGITAL_ARTIFACT_FAILED`; amber failed copy; attestation still valid | [ ] |

---

## Optional API verification

Use browser DevTools → Network, or curl with patient session cookie / bearer token.

### Link upload

```http
POST /api/prescriptions/documents/{documentId}/link-prescription
Content-Type: application/json

{ "prescriptionId": "<signed-rx-uuid>" }
```

**200 response** should include:

```json
{
  "document": { "prescriptionId": "<signed-rx-uuid>", "...": "..." },
  "linkedPrescription": {
    "id": "<signed-rx-uuid>",
    "status": "signed",
    "signedAt": "..."
  }
}
```

### Upload detail

```http
GET /api/prescriptions/documents/{documentId}
```

Response includes `linkedPrescription` when linked.

### Pharmacy trust read

```http
GET /api/pharmacy/prescriptions/{inboxId}/uploaded-document-trust
```

| Field | After explicit link or auto-link | Unlinked (Scenario C) |
|-------|----------------------------------|------------------------|
| `linkSource` | `"prescription"` | `"patient_latest"` |
| `trustStatus` | Progressive status from upload pipeline | Same |
| `originalFileHash` | Matches patient upload | Matches latest upload |

### Pharmacist acknowledge

```http
POST /api/pharmacy/prescriptions/{inboxId}/uploaded-document-trust/acknowledge
```

Records `PHARMACY_VERIFIED` trust event; does **not** auto-approve dispensing.

### Attested artifact (authenticated)

```http
GET /api/prescriptions/documents/{documentId}/attested-artifact
```

**200** includes `verificationUrl`, `qrPayload`, full `artifact.snapshot`, and `pdfDownloadUrl` (presigned, ~1h) when server PDF (H5) exists.

### Public verify (no auth)

```http
GET /api/prescriptions/upload-document-verify/{verificationReference}
```

**200** when valid — minimal fields only (`valid`, `attestedAt`, `uploadReference`, `contentSource`, …). No medication lines.

---

## Database checks (optional)

For debugging only — not required for sign-off.

```sql
-- Upload linked to e-Rx
SELECT id, patient_id, prescription_id, trust_status, ocr_status, created_at
FROM public.prescription_documents
WHERE patient_id = '<patient-uuid>'
ORDER BY created_at DESC;

-- Trust events for a document
SELECT event_type, actor_type, metadata, created_at
FROM public.prescription_trust_events
WHERE prescription_document_id = '<document-uuid>'
ORDER BY created_at;
```

Expect `PRESCRIPTION_DOCUMENT_LINKED` after manual or auto link, and `PHARMACY_VERIFIED` after pharmacist acknowledge.

```sql
-- Active attested artifact for a document
SELECT id, content_source, verification_reference, rendered_pdf_r2_key, created_at
FROM public.prescription_document_attested_artifacts
WHERE prescription_document_id = '<document-uuid>'
  AND status = 'active';
```

---

## Troubleshooting

| Symptom | Likely cause | What to check |
|---------|--------------|---------------|
| No **Pharmacy fulfilment** card on upload detail | PR #172 not deployed | Branch / build; hard refresh dashboard |
| Empty e-Rx dropdown | No signed prescriptions for patient | Doctor flow — create and sign Rx |
| Upload fails immediately | R2 not configured | Backend logs; `r2IsConfigured()` |
| OCR stuck on `PROCESSING` | OCR worker / mock delay | Env vars; wait or restart backend |
| No trust panel for pharmacist | No patient uploads | Upload at least one document |
| Amber warning after explicit link | Link did not persist | `prescription_documents.prescription_id`; re-link via UI |
| Auto-link did not fire | Multiple recent uploads or upload > 14 days old | Scenario B preconditions |
| Trust panel empty on prep | Inbox not for same patient / wrong pharmacy | Inbox `patient_id` and pharmacy tenant |
| No **Digital attested copy** card | `PRESCRIPTION_ATTESTED_ARTIFACT_ENABLED` off or not doctor-attested | Env + `trust_status`; outbox worker running |
| Artifact stuck on “being prepared” | Outbox not processing / builder failed | `prescription_trust_events` for `ATTESTED_DIGITAL_ARTIFACT_FAILED`; backend logs |
| No **Download PDF** button | `PRESCRIPTION_ATTESTED_ARTIFACT_PDF_ENABLED` off or R2 error | Env P9; `rendered_pdf_r2_key` in DB |

---

## UI test IDs (automation / DevTools)

| Element | `data-testid` |
|---------|---------------|
| Uploaded prescriptions list | `patient-uploaded-prescriptions-view` |
| Upload detail | `uploaded-prescription-detail` |
| Link / fulfilment panel | `upload-link-prescription-panel` |
| Confirm link button | `confirm-link-prescription` |
| Send to pharmacy (linked) | `route-linked-prescription` |
| Pharmacy trust panel | `pharmacy-upload-trust-panel` |
| Amber unlinked warning | `upload-trust-link-warning` |
| Digital attested copy panel | `attested-upload-artifact-panel` |
| Artifact loading / pending | `attested-artifact-loading` / `attested-artifact-pending` |
| Preview toggle | `attested-artifact-toggle-preview` |
| Print | `attested-artifact-print` |
| Server PDF download (H5) | `attested-artifact-download-pdf` |

---

## Sign-off checklist

Mark when all scenarios pass in your UAT environment.

| # | Criterion | Pass |
|---|-----------|:----:|
| S1 | Scenario A — explicit link + send to pharmacy | [ ] |
| S2 | Scenario A — pharmacist trust panel without amber warning | [ ] |
| S3 | Scenario B — auto-link with single recent upload (or documented N/A) | [ ] |
| S4 | Scenario C — amber warning when not linked (control) | [ ] |
| S5 | Pharmacist acknowledge records review | [ ] |
| S6 | Edge case E2 — one upload per Rx enforced | [ ] |
| S7 | Scenario H — attested digital artifact (H1–H6 minimum) | [ ] |
| S8 | Scenario H7 — server PDF (or documented N/A) | [ ] |

**Signed off by:** _______________ **Date:** _______________ **Environment:** _______________

---

## Out of scope (expected gaps)

Do **not** file as regressions unless product scope changed:

| Gap | Notes |
|-----|--------|
| Production OCR provider | Mock provider in dev; real OCR integration is a future track |
| Production LuxTrust / Docaposte OAuth & Signaturit API | Dev sandbox wired — see `docs/architecture/prescription-trust-providers-dev.md`; production credentials TBD |
| Paper-only fulfilment without e-Rx | Patient can upload; pharmacy may see latest upload with amber warning |
| Automatic dispensing approval from trust | By design — pharmacist must verify |

---

## Related migrations

| Migration | Purpose |
|-----------|---------|
| 123 | `prescription_documents` table |
| 124 | OCR results + doctor email lookup |
| 125 | Doctor attestation tokens |
| 126 | Trust provider registry |
| 129 | `prescription_document_attested_artifacts` (H-track) |

No additional migration for PR #171 or PR #172 — they use existing `prescription_documents.prescription_id`.
