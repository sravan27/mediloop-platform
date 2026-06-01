# Attested digital artifact — design (patient paper upload)

| **Status** | Design accepted for implementation (PR H-track) |
| **Depends on** | Patient upload trust (#170–172), trust providers (#126+), OCR track (#183–189) |
| **Out of scope** | Production OCR rollout, CPAM ordonnance numérique, replacing e-prescription paper PDF |

---

## 1. Goal

After a doctor **attests** a patient-uploaded paper prescription (`trust_status = DOCTOR_ATTESTED`), Mediloop should produce a **structured, human-readable digital artifact** that:

1. Presents prescriber and prescription content in a consistent layout (not only the raw scan).
2. Embeds **verification codes** — Mediloop QR + optional CODE128 barcodes — aligned with [prescription-national-verification-codes.md](./prescription-national-verification-codes.md).
3. Surfaces the **professional identifier** and qualified-signature context from the attestation flow (LuxTrust / Docaposte / email-link).
4. Remains **informational for pharmacy** — pharmacist professional verification is unchanged; the artifact supports review, not auto-dispensing.

This closes the gap between “doctor confirmed they issued this scan” and “pharmacy/patient can use a normalized, verifiable document” without waiting for national e-prescription APIs.

---

## 2. Non-goals (this track)

| Item | Reason |
|------|--------|
| Full OCR → structured medication extraction in production | OCR remains best-effort for prescriber email; clinical lines come from linked e-Rx when available |
| CPAM / ordonnance sécurisée submission | Separate national track ([prescription-trust-providers-dev.md](./prescription-trust-providers-dev.md)) |
| Replacing **Professional signature & stamp** for e-prescription paper PDF | `SignatureStampWebPanel` + `PrescriptionPaperDocument` stay the e-Rx path |
| Replacing the **secured prescription layer** (`POST …/secure`) | Upload artifact is a sibling verify surface, not a merge with `prescription_secured_artifacts` in v1 |
| Auto-trust or auto-dispense from artifact presence | Compliance boundary unchanged |

---

## 3. Current state (what exists)

```text
Patient upload (prescription_documents)
  → integrity proof (SHA-256)
  → OCR (optional; prescriber hints)
  → doctor email lookup + attestation (prescription_doctor_attestations)
  → trust events + outbox prescription.doctor_attested
  → pharmacy trust panel (informational)
```

**Already available at attestation time:**

| Source | Data |
|--------|------|
| `prescription_documents` | Original file (R2), hash, mime, optional `prescription_id` FK |
| `prescription_ocr_results` | `extractedDoctorName`, `extractedDoctorEmail`, `extractedRpps`, `confidence` |
| `prescription_doctor_attestations` | `doctor_email`, `matched_doctor_id`, `attestation_metadata.providerSignature` (LuxTrust/Docaposte/mock) |
| Linked `prescriptions` + `prescription_signed_snapshots` | Full structured e-Rx when upload is linked to a **signed** prescription |
| Trust providers | Qualified signature session id, verification id, signedAt, sandbox flag |

**Not produced today:** a rendered PDF/HTML artifact, dedicated verify URL, or pharmacy “readable prescription” panel beyond the original scan + trust timeline.

**Reference implementations to reuse (not duplicate):**

- E-Rx paper layout: `apps/dashboard/src/components/prescriptions/PrescriptionPaperDocument.tsx`
- Verification metadata builders: `backend/modules/prescriptions/document/prescriptionDocumentVerification.ts`
- Attestation finalization: `backend/modules/prescriptions/trust/prescriptionTrustAttestationOrchestrator.ts` (`finalizeDoctorAttestation`)
- Qualified signature shape: `backend/modules/prescriptions/trust/qualifiedPrescriptionTrustSignature.ts`

---

## 4. Proposed artifact

### 4.1 New aggregate

Introduce **`prescription_document_attested_artifacts`** (name TBD in migration) — one **active** artifact per upload document, superseded on re-attestation (edge case: decline → re-request).

| Column | Purpose |
|--------|---------|
| `id` | UUID |
| `prescription_document_id` | FK → `prescription_documents` |
| `attestation_id` | FK → `prescription_doctor_attestations` (provenance) |
| `content_source` | `linked_e_prescription` \| `ocr_hints_only` \| `attestation_metadata_only` |
| `snapshot_json` | Immutable structured payload used for render + hash (schema v1) |
| `snapshot_hash` | SHA-256 of canonical JSON |
| `verification_reference` | Opaque public ref (prefix of hash, same pattern as e-Rx) |
| `verification_path` | `/api/prescriptions/upload-document-verify/{ref}` |
| `rendered_pdf_r2_key` | Optional stored PDF for download/print |
| `status` | `active` \| `superseded` \| `revoked` |
| `created_at` | |

Trust event: `ATTESTED_DIGITAL_ARTIFACT_CREATED` with `{ artifactId, contentSource, verificationReference }` (no clinical payload in event metadata).

### 4.2 Snapshot schema (v1)

Minimal JSON — enough to render and verify, aligned with signed snapshot fields where a linked e-Rx exists:

```typescript
type AttestedUploadSnapshotV1 = {
  schemaVersion: 1;
  documentId: string;
  attestationId: string;
  attestedAt: string;
  patient: { displayName: string | null };
  prescriber: {
    displayName: string | null;
    email: string;
    professionalId: string | null;
    professionalIdType: "RPPS" | "LU_PROFESSIONAL_ID" | "OTHER" | null;
  };
  trust: {
    provider: PrescriptionTrustProviderId;
    signingLevel: "email_confirmation" | "qualified_sandbox" | "qualified_production";
    providerVerificationId: string | null;
    providerSignedAt: string | null;
  };
  originalDocument: {
    sha256: string;
    mimeType: string;
  };
  /** Present when content_source = linked_e_prescription */
  clinical?: {
    prescriptionId: string;
    signedSnapshotId: string;
    items: Array<{
      medicationDisplay: string;
      dosageSummary: string | null;
      quantity: string | null;
    }>;
    jurisdiction: string;
    signedAt: string;
  };
  documentVerification: {
    uploadReference: string; // e.g. UP-{documentId-prefix}
    verificationReference: string;
    verificationPath: string;
    qrPayloadVersion: number;
    barcodePayloadVersion: number;
    prescriptionBarcodePayload: string | null;
    professionalIdBarcodePayload: string | null;
  };
};
```

**QR rule (unchanged philosophy):** QR encodes **HTTPS verify URL only** — no medication names, diagnosis, or patient identifiers in the QR string.

---

## 5. Content resolution strategy

Priority when building the snapshot **at attestation finalize**:

```text
1. Linked signed e-prescription (prescription_documents.prescription_id → status signed)
   → content_source = linked_e_prescription
   → clinical block from prescription_signed_snapshots (latest)
   → prescriber professional id from snapshot documentVerification + attestation

2. Else OCR + matched doctor profile
   → content_source = ocr_hints_only
   → prescriber from OCR + auth.users / lookup match
   → clinical block omitted; UI shows “See original scan” + prescriber block only
   → explicit disclaimer on render

3. Else attestation metadata only (email-link, no OCR hints)
   → content_source = attestation_metadata_only
   → prescriber email + attestedAt only
```

| Scenario | Readable lines | QR verifies |
|----------|----------------|-------------|
| Linked signed e-Rx | Full medication table | Attestation + link to e-Rx snapshot hash |
| OCR hints, no link | Prescriber + “original scan attached” | Attestation + document SHA-256 |
| Email-link only | Prescriber email + attestation stamp | Same |

**Important:** Artifact does **not** claim OCR extracted medications. Structured lines appear only when backed by a **signed e-Rx snapshot**.

---

## 6. Verification API

New public-minimal endpoint (parallel to e-Rx verify):

```http
GET /api/prescriptions/upload-document-verify/:verificationReference
```

**200 (minimal):**

```json
{
  "valid": true,
  "attestedAt": "2026-06-01T12:00:00.000Z",
  "uploadReference": "UP-A1B2C3D4",
  "snapshotHashPrefix": "abc123…",
  "trustProvider": "luxtrust",
  "signingLevel": "qualified_production",
  "contentSource": "linked_e_prescription",
  "linkedPrescriptionId": "uuid-or-null"
}
```

**AuthZ for clinical detail:** `GET /api/prescriptions/documents/:id/attested-artifact` — patient owner, attesting doctor (by email/session), pharmacist with inbox access. Never expose full snapshot on the public verify route.

Audit: log verify attempts (`upload_document_verify.checked`) without PHI.

---

## 7. Trust provider integration

Map `attestation_metadata.providerSignature` → snapshot `trust` block:

| Provider | `signingLevel` | `providerVerificationId` |
|----------|----------------|--------------------------|
| `email_link` | `email_confirmation` | null |
| `mock` | `qualified_sandbox` | `verificationId` from mock signature |
| `luxtrust` | sandbox ? `qualified_sandbox` : `qualified_production` | LuxTrust session / verification id |
| `docaposte` | sandbox ? `qualified_sandbox` : `qualified_production` | Signaturit signature id |

Professional ID precedence:

1. Linked e-Rx snapshot `doctorProfessionalId`
2. `matched_doctor_id` → `auth.users` license / RPPS fields
3. OCR `extractedRpps`
4. Provider OAuth profile (LuxTrust/Signaturit) when present in `providerSignature.profile`

Barcodes (when `MEDILOOP_PRESCRIPTION_BARCODES_ENABLED`):

- Barcode 1: `uploadReference` (`UP-…`)
- Barcode 2: professional id when present

---

## 8. Trigger and lifecycle

```text
finalizeDoctorAttestation()
  → existing trust status + DOCTOR_ATTESTED event + outbox prescription.doctor_attested
  → NEW: enqueue prescription.document_attested_artifact_requested (same tx or follow-up outbox)
  → artifact builder worker (sync in v1 if PDF gen is fast; async if not)
  → insert artifact row + store PDF + ATTESTED_DIGITAL_ARTIFACT_CREATED
  → optional: prescription.document_attested_artifact_ready notification
```

**Idempotency:** one active artifact per `(prescription_document_id)`; rebuild only if attestation superseded (future: manual regen admin).

**Failure:** builder error → trust status stays `DOCTOR_ATTESTED`; event `ATTESTED_DIGITAL_ARTIFACT_FAILED`; patient sees attestation success + “digital copy pending” (no silent failure).

---

## 9. UI surfaces (implementation PRs)

| Actor | Surface | Behaviour |
|-------|---------|-----------|
| Patient | Upload detail (`PatientUploadedPrescriptionsView`) | After attestation: card “Digital attested copy” — preview, download PDF, show QR |
| Patient | Post-attestation alert (existing) | Extend copy: link to digital copy, not only “link to e-Rx” |
| Pharmacist | Preparation trust panel | Tab or section: readable artifact + verify ref; original scan remains |
| Doctor | Attest success page | Optional “View attested digital record” (read-only) |

Reuse **`PrescriptionPaperDocument`** layout where `clinical` block exists; fallback component **`AttestedUploadSummaryDocument`** for hint-only sources (header, prescriber, QR, link to original scan).

---

## 10. Relationship to other flows

```text
┌─────────────────────────┐     ┌──────────────────────────────┐
│ E-prescription sign     │     │ Patient paper upload         │
│ PrescriptionPaperPanel  │     │ Original scan + trust path   │
│ SignatureStampWebPanel  │     │ LuxTrust/Docaposte attest    │
└───────────┬─────────────┘     └──────────────┬───────────────┘
            │                                    │
            │         linked FK optional         │
            └────────────────┬───────────────────┘
                             ▼
              Attested digital artifact (this design)
              - Merges e-Rx lines when linked
              - Always includes attestation + verify QR
              - Does not replace prescriber stamp config for e-Rx PDF
```

---

## 11. Implementation PR split (H-track)

| PR | Scope | Risk |
|----|--------|------|
| **H1** | Migration `129` artifact table + types + repository; outbox event type; no UI | Low |
| **H2** | `AttestedUploadArtifactBuilder` service; hook in `finalizeDoctorAttestation`; linked e-Rx path first | Medium |
| **H2b** | OCR-hints-only + attestation-metadata-only builders + unit tests | Medium |
| **H3** | Public verify route + authZ read route + audit logging | Medium |
| **H4** | Dashboard: `AttestedUploadSummaryDocument` + patient download; extend pharmacy trust panel | Medium |
| **H5** | PDF generation (server or client print-to-PDF); R2 `rendered_pdf_r2_key` | Optional follow-up |

**Recommended merge order:** H1 → H2 → H3 → H4 → H5.

Dev/UAT: use `mock` or `email_link` provider before LuxTrust/Signaturit production keys.

---

## 12. Environment flags

```env
# Master switch (default off until H2 merged)
PRESCRIPTION_ATTESTED_ARTIFACT_ENABLED=0

# Server PDF → R2 (H5; requires artifact enabled + R2 configured)
PRESCRIPTION_ATTESTED_ARTIFACT_PDF_ENABLED=0

# Reuse existing barcode flag
MEDILOOP_PRESCRIPTION_BARCODES_ENABLED=true

# API base for QR URLs (existing pattern)
MEDILOOP_PUBLIC_API_BASE=https://api.mediloop.example
```

---

## 13. Open questions (resolve in H1 PR review)

1. **PDF generation:** server-side (Deno + headless) vs client print from React — recommend **client print v1**, server PDF in H5.
2. **Supersede policy:** if patient uploads a second file for same e-Rx, keep one active artifact per document (not per prescription).
3. **Locale:** FR copy for Luxembourg/French jurisdictions — reuse paper document i18n patterns.
4. **FHIR:** defer `DocumentReference` mirror until artifact stable.

---

## 14. Test plan (UAT additions)

Add to [prescription-upload-trust-uat.md](../uat/prescription-upload-trust-uat.md) after H4:

| # | Scenario | Pass if |
|---|----------|---------|
| H1 | Doctor attests + linked signed e-Rx | Patient sees readable lines + QR; verify URL returns `valid` |
| H2 | Doctor attests, no linked e-Rx | Summary shows prescriber + original scan link; no fabricated medication lines |
| H3 | LuxTrust/mock qualified sign then attest | Snapshot `trust.signingLevel` reflects qualified path |
| H4 | Pharmacist preparation | Trust panel shows artifact section + verify ref |
| H5 | Patient / pharmacy after PDF job | **Download PDF** link works; `rendered_pdf_r2_key` set in DB |

---

## 15. Related docs

- [prescription-trust-providers-dev.md](./prescription-trust-providers-dev.md) — attestation signing
- [prescription-national-verification-codes.md](./prescription-national-verification-codes.md) — QR/barcode rules
- [prescription-ocr-integration-outline.md](./prescription-ocr-integration-outline.md) — OCR scope boundaries
