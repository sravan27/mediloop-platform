# RFC: Luxembourg CNS / DSP Integration & Interoperability Architecture

| Field | Value |
|-------|--------|
| **Status** | Research / architecture (RFC) — **no implementation** |
| **Authors** | Mediloop platform team |
| **Created** | 2026-05-16 |
| **Jurisdiction focus** | Luxembourg (`LU`) |
| **Related RFCs** | [Payment & national reimbursement matrix](./payment-and-national-reimbursement-matrix.md), [Payment PR plan](./mediloop-payment-reimbursement-compliance-pr-plan.md), [Recurring Secured Refill](./recurring-secured-refill-architecture.md), Option C tenant/audit ([architecture-option-c-decisions.md](../architecture-option-c-decisions.md)) |

---

## 1. Purpose

This document plans how Mediloop could **later** interoperate with Luxembourg’s national health digital ecosystem—primarily **CNS** (Caisse Nationale de Santé) and **DSP** (Dossier de Soins Partagé / shared care record)—without committing to APIs, credentials, or “official integration” claims today.

It answers:

1. What Mediloop already has that maps cleanly to national interoperability.
2. Where **adapter boundaries** should sit so Luxembourg logic does not infect core product code.
3. How **FHIR / HAPI** projection relates to CNS/DSP (and what it does *not* replace).
4. What must be **researched externally** before any build phase.

### Explicit non-goals (this RFC)

- No CNS or DSP API implementation.
- No production credentials, LuxTrust production flows, or national prescription ID generation.
- No UI copy implying official CNS QR or “connected to CNS.”
- No tight coupling of pharmacy routing, payment, delivery, or recurring refill to Luxembourg-specific modules.

---

## 2. Executive summary

Mediloop’s prescription domain is already structured in **three security levels** (`internal` → `mediloop_secured` → `official_national`), with **jurisdiction** (`FR` | `LU` | `EU_OTHER`) and **official submission status** on the clinical `prescriptions` row. National submission is scaffolded via **disabled jurisdiction adapters** (`DisabledLuxembourgOfficialPrescriptionAdapter`) and must remain opt-in behind feature flags.

**Recommended direction:**

| Layer | Role relative to CNS/DSP |
|-------|---------------------------|
| **Clinical source of truth** | `prescriptions` + `prescription_items` (workflow statuses, prescriber tenant, patient) |
| **FHIR mirror (HAPI)** | Cross-border / vendor-neutral **projection** — `MedicationRequest` today; future `DocumentReference` for secured artifacts |
| **Mediloop secured (Level 2)** | Tamper-evident verification **independent** of CNS; not a substitute for national e-prescription |
| **Official national (Level 3)** | Future **port** implemented only in `LuxembourgOfficialPrescriptionAdapter` (+ DSP connectors), fed by outbox events |
| **Operational workflows** | Pharmacy inbox → preparation → order/payment → delivery remain **jurisdiction-agnostic**; they consume *references* (official Rx id, secured artifact id) via stable DTOs |

Luxembourg integration should be modeled as **pluggable national connectors** behind the existing adapter interface, with DSP treated as a **longitudinal record and consent** system and CNS as **reimbursement / insured-care workflow**—exact message formats and APIs are **TBD** pending stakeholder and eSanté documentation review.

---

## 3. Luxembourg ecosystem context (research baseline)

> **Disclaimer:** Public sources evolve quickly (CNS–DHN consolidation, DSP–MyGuichet, e-prescription rollout). Treat timelines and interfaces below as **research hypotheses**, not commitments. Validate with CNS, Agence eSanté, and legal/compliance before build.

### 3.1 Actors (simplified)

```mermaid
flowchart TB
  subgraph mediloop [Mediloop platform]
    RX[Prescription workflow]
    FHIR[HAPI FHIR mirror]
    SEC[Secured layer]
  end

  subgraph lu [Luxembourg ecosystem - external]
    CNS[CNS - insurance / insured care]
    DSP[DSP - shared health record]
    eSante[eSanté - citizen portal / identity]
    DHN[DHN-style doc exchange - evolving under CNS]
    PRO[Prescribers / pharmacies / labs]
  end

  RX --> FHIR
  RX --> SEC
  RX -.->|future official port| CNS
  RX -.->|future documents / consent| DSP
  eSante --> DSP
  PRO --> CNS
  PRO --> DSP
  CNS --- DHN
```

| Actor | Public role (research) | Likely Mediloop touchpoint |
|-------|------------------------|----------------------------|
| **CNS** | National health insurance; digital exchange of insured-care documents (prescriptions, certificates, etc.); DHN asset integration (~2024+) | Official e-prescription submission, validation at pharmacy, reimbursement eligibility signals |
| **DSP** | Patient-controlled electronic health record; professional access with consent | Persisting dispense summaries, imaging/lab references, patient-visible prescription status |
| **eSanté** | Citizen authentication / account; gateway to DSP | Identity assurance level for prescribers/patients—not Mediloop’s IdP |
| **DHN / centralized exchange** | High-volume signed document routing (prescriptions among types) | May be the **transport** CNS uses; Mediloop should not hard-code “DHN” until interface specs are confirmed |

### 3.2 e-Prescription status (Luxembourg)

Public eSanté materials have described **e-prescription** capabilities as rolling out in phases (“soon available” on citizen FAQ at time of research). Mediloop must assume:

- **Formats and endpoints are not fixed** in this codebase.
- **Paper and hybrid workflows** remain relevant during transition.
- **France (CPAM/CNAM) and Luxembourg (CNS)** are separate adapters—even when both use FHIR internally.

---

## 4. Mediloop current architecture (ground truth)

### 4.1 Prescription workflow (clinical)

- Tables: `prescriptions`, `prescription_items`, status machine (`draft` → `signed` → `sent_to_pharmacy` → `fulfilled`, etc.).
- **Recurring:** `recurring_prescription_plans`, `refill_requests` (migration 072–073); secured refill linkage (migration 096) — see [recurring-secured-refill-architecture.md](./recurring-secured-refill-architecture.md).
- **Pharmacy:** `pharmacy_prescription_inbox` → preparation → `pharmacy_orders` / payment / packaging / delivery (orthogonal to national Rx id).

### 4.2 Security levels (migration 094)

| `prescription_security_level` | Meaning | CNS/DSP relevance |
|------------------------------|---------|-------------------|
| `internal` | Standard Mediloop signed Rx | FHIR mirror only; no national claims |
| `mediloop_secured` | Level 2: canonical payload, signature manifest, verification token/QR (**Mediloop**, not national) | Optional **DocumentReference** mirror; DSP might store *reference* if patient consents |
| `official_national` | Reserved for Level 3 national e-prescription | **Only** level that may carry CNS-issued identifiers after adapter success |

Columns: `jurisdiction`, `official_submission_status` (`not_applicable` | `pending` | `submitted` | `accepted` | `rejected` | `unavailable`).

Adapter scaffolding (no live calls):

```text
backend/modules/prescriptions/adapters/officialPrescriptionAdapters.ts
  - DisabledLuxembourgOfficialPrescriptionAdapter (LUXEMBOURG_OFFICIAL_PRESCRIPTION_ENABLED)
  - resolveOfficialSubmissionStatusForJurisdiction() → "unavailable" when disabled
```

### 4.3 FHIR / HAPI alignment (today)

| Component | Location | Behaviour |
|-----------|----------|-----------|
| Config | `backend/modules/fhir/fhir.config.ts` | `FHIR_ENABLED`, `HAPI_FHIR_BASE_URL` |
| Resource links | `migration_053`, `fhir.resourceLinks.ts` | Maps Mediloop UUID → HAPI id |
| MedicationRequest | `medication-request.mapper.ts`, `fhirMirrorHandler.ts` | Outbox-driven POST/PUT on draft/validate/sign |
| MedicationDispense | `fhirMedicationDispenseHandler.ts` | Dispense projection (future national dispense reconciliation) |
| DocumentReference | `document-reference.mapper.ts` | **Planned** for secured PDF / manifest (not national QR) |
| Audit | `fhir.audit.ts`, `clinical_audit_logs` | Access logging; supports EHDS-style audit questions |

**Important:** HAPI FHIR is Mediloop’s **interoperability bus**, not Luxembourg’s national gateway. A national connector might *also* emit FHIR—or might use HL7 v2, REST, or signed XML. The adapter port must not assume FHIR on the wire to CNS.

### 4.4 Secured & recurring (boundary with official)

- **Secured mint** supersedes artifacts; tokens are opaque; UI disclaims CPAM/CNS official QR.
- **Recurring secured refill** (`MEDILOOP_SECURED_REFILL_ON_APPROVE`) mints new artifacts per approved cycle—still **not** CNS.
- Revoke on parent Rx cancels **pending** refill authorizations (`prescription.secured_refill_authorizations_invalidated`).

Official Luxembourg refill rules (e.g. whether CNS expects a new national Rx per dispense) are **unknown**—research item R-12.

---

## 5. Target integration architecture (ports & adapters)

### 5.1 Hexagonal view

```mermaid
flowchart LR
  subgraph core [Mediloop core - jurisdiction agnostic]
    PS[PrescriptionService]
    RAS[RefillApprovalService]
    PPS[PharmacyPreparationService]
    OB[Outbox]
  end

  subgraph ports [Ports]
    OPA[OfficialPrescriptionAdapter]
    DSPP[DspRecordPort - TBD]
    IDP[IdentityAssurancePort - TBD]
  end

  subgraph adapters [Luxembourg adapters - future]
    LUCNS[LuxembourgCnsAdapter]
    LUDSP[LuxembourgDspAdapter]
  end

  PS --> OPA
  PS --> OB
  OB --> LUCNS
  OB --> LUDSP
  OPA -.-> LUCNS
  DSPP -.-> LUDSP
```

**Rules:**

1. **Core services** depend on interfaces, not Luxembourg SDKs.
2. **National IDs** are stored only in adapter-owned columns or `official_*` fields—never generated by core.
3. **Failures** map to `official_submission_status` + structured errors; workflow continues at `internal` or `mediloop_secured` when national path is `unavailable`.

### 5.2 Proposed port extensions (research)

Extend—not replace—`OfficialSubmissionAdapter`:

```typescript
// Illustrative — NOT implemented in this RFC
interface OfficialPrescriptionAdapter {
  readonly jurisdiction: "LU" | "FR" | ...;
  isEnabled(): boolean;
  submit(ctx: OfficialSubmissionContext): Promise<OfficialSubmissionAdapterResult>;
  // Research candidates:
  cancel?(ctx): Promise<OfficialSubmissionAdapterResult>;
  status?(externalReference: string): Promise<OfficialSubmissionAdapterResult>;
  validateAtPharmacy?(ctx): Promise<PharmacyValidationResult>; // may be pharmacy-facing API
}
```

**DSP port (new, research):**

```typescript
// Illustrative
interface SharedCareRecordPort {
  isEnabled(): boolean;
  publishDocument(ctx: {
    patientNationalId?: string; // TBD identifier scheme
    documentType: "prescription" | "dispense" | "clinical_note";
    mediloopReference: string;
    fhirDocumentReferenceId?: string;
    consentScope: "patient_granted" | "break_glass"; // TBD
  }): Promise<{ dspDocumentId: string | null; status: "accepted" | "rejected" | "unavailable" }>;
}
```

### 5.3 Event-driven national side effects

Align with existing outbox patterns (`prescription.signed`, `refill.sent_to_pharmacy`, `order.paid`):

| Event | Core behaviour (unchanged) | Future LU connector (research) |
|-------|---------------------------|------------------------------|
| `prescription.signed` | FHIR MedicationRequest `active` | CNS submit if `official_national` + LU + adapter enabled |
| `prescription.secured_created` | Mediloop artifacts only | Optional DSP DocumentReference *link* (not national QR) |
| `refill.secured_artifact_created` | Secured refill cycle | R-12: national refill policy |
| `refill.sent_to_pharmacy` | Inbox row | CNS dispense authorization? (TBD) |
| `order.paid` / dispense | Stock / fulfilment | MedicationDispense FHIR + DSP dispense record (TBD) |

Handlers should live in `backend/modules/prescriptions/eventHandlers/` or `backend/modules/integrations/luxembourg/`—**not** inside `RefillApprovalService` body.

---

## 6. FHIR strategy vs CNS/DSP

### 6.1 What FHIR is for in Mediloop

| Use | Resource | National system |
|-----|----------|-----------------|
| Clinical prescribing record | `MedicationRequest` | Conceptually aligned; national may require additional profiles |
| Proof / manifest | `DocumentReference` | Mediloop secured layer; DSP may index |
| Pharmacy fulfilment | `MedicationDispense` | May map to CNS dispense reporting |
| Patient / practitioner | `Patient`, `Practitioner` | Prerequisites; linking via `fhir_resource_links` |

### 6.2 What FHIR is not

- A replacement for **CNS reimbursement rules** or **DSP consent UX**.
- Proof of **official** e-prescription without CNS acceptance status on the row.
- Automatic interoperability: Luxembourg may mandate **IHE**, **CI-SIS**, or vendor profiles not yet in our mappers.

### 6.3 Research: profile alignment

| ID | Question | Owner |
|----|----------|-------|
| R-01 | Does Luxembourg publish a FHIR Implementation Guide for e-prescription? | Architecture |
| R-02 | Is `MedicationRequest` sufficient or is a national `Composition` / signed document required? | Architecture + compliance |
| R-03 | How does DSP expect documents—FHIR REST, XDS, or CNS-mediated upload? | Integration |

---

## 7. Identity, consent, and legal

| Topic | Mediloop today | Research for LU |
|-------|----------------|-----------------|
| Professional identity | Tenant membership, LuxTrust mentioned in backend README | eSanté professional identity? CNS provider registry? |
| Patient identity | `patient_id`, profile CNS fields in tests | Matricule / national id mapping; DSP patient linkage |
| Consent | FHIR consent module (`fhir.consent.ts`) — partial | DSP patient grant workflow; break-glass |
| Audit | `clinical_audit_logs`, FHIR audit | EHDS / national retention rules |

**Principle:** DSP access is **patient-mediated**; Mediloop stores *evidence of consent* (reference + timestamp), not bypass logic in core.

---

## 8. Pharmacy routing, payment, delivery (decoupling)

These workflows should consume a **PrescriptionDispenseContext** DTO:

```typescript
// Illustrative aggregate for pharmacy UI / services
type PrescriptionDispenseContext = {
  prescriptionId: string;
  jurisdiction: "FR" | "LU" | "EU_OTHER";
  securityLevel: "internal" | "mediloop_secured" | "official_national";
  official?: { status: OfficialSubmissionStatus; externalReference: string | null };
  secured?: { artifactId: string; lifecycleStatus: string }; // Mediloop only
  refill?: { refillRequestId: string; securedArtifactId: string | null };
};
```

Pharmacy preparation already returns `securedRefill` separately from clinical header—extend with `official` when Level 3 exists, without Luxembourg imports in `PharmacyPreparationService`.

**No change to:** Stripe/payment flows, delivery QR (operational), supplier orders.

---

## 9. Data model evolution (future — not migration now)

Research-only candidates (do **not** apply without follow-up RFC):

| Table / column | Purpose |
|----------------|---------|
| `official_prescription_submissions` | Audit trail per submit attempt (request hash, response, idempotency key) |
| `prescriptions.official_external_reference` | CNS/DSP id when accepted (nullable) |
| `dsp_document_links` | Mediloop entity → DSP document id |
| `national_connector_config` | Per-tenant enablement, sandbox endpoints |

Keep **single** `prescription_id` for recurring/refill; national systems may issue **dispense tokens** per cycle—model as references, not duplicate prescriptions.

---

## 10. Configuration & feature flags (pattern)

| Flag | Purpose |
|------|---------|
| `LUXEMBOURG_OFFICIAL_PRESCRIPTION_ENABLED` | Already scaffolded — gates adapter |
| `LUXEMBOURG_DSP_PUBLISH_ENABLED` | Future — gates DSP port |
| `FHIR_ENABLED` | Independent — internal mirror |
| `MEDILOOP_SECURED_REFILL_ON_APPROVE` | Independent — Level 2 only |

**Never** enable national flags by default in production until compliance sign-off.

---

## 11. Risk register

| Risk | Mitigation |
|------|------------|
| Assuming CNS API = FHIR | Adapter port + spike with real sandbox |
| Mediloop secured QR confused with national QR | Copy + UX audits (see `check-secured-prescription-pr2.ts` pattern) |
| Luxembourg logic in refill approval | Outbox handlers only |
| Duplicate prescription rows per refill | Recurring architecture + national reference table |
| Credential leakage | Vault-only secrets; no commits; separate LU sandbox tenant |
| Regulatory claims in marketing | “Unavailable” status until `accepted` with audit |

---

## 12. Phased research roadmap

### Phase 0 — Document & align (this RFC)

- [x] Map Mediloop layers to CNS/DSP roles
- [ ] Stakeholder list (product, legal, LU medical advisor)
- [ ] Confirm eSanté / CNS contact channel for technical specs

### Phase 1 — External discovery (4–8 weeks research)

| Deliverable | Description |
|-------------|-------------|
| **D-01** | CNS e-prescription process map (prescriber → patient → pharmacy → CNS) |
| **D-02** | DSP document types & consent matrix for prescriptions/dispenses |
| **D-03** | Identity matrix (LuxTrust, eSanté, CNS provider id) |
| **D-04** | Sandbox access request & security requirements |
| **D-05** | Gap analysis: `MedicationRequest` mapper vs national IG |

### Phase 2 — Architecture decision record (ADR)

- Choose wire protocol(s) per port (FHIR vs legacy).
- Decide whether `official_national` is LU-only initially.
- Define pharmacy **validation** UX (who calls CNS—pharmacy client vs server).

### Phase 3 — Spike (only after Phase 2 ADR)

- Sandbox adapter implementing `submit()` only.
- No dashboard UI beyond admin “submission log.”
- No recurring/refill national behaviour until D-12 resolved.

### Phase 4 — Production integration (out of scope for this RFC)

Separate implementation RFC required.

---

## 13. Open research questions

| ID | Question |
|----|----------|
| R-04 | What identifier does CNS return for an accepted e-prescription, and is it stable across refills? |
| R-05 | Must the patient present something at pharmacy (card, app, QR)—and is that **CNS-owned** or vendor-owned? |
| R-06 | Does DSP require prescribers to publish to DSP, or only receive from others? |
| R-07 | What is the liability model if Mediloop shows `submitted` but CNS rejects asynchronously? |
| R-08 | Cross-border: LU prescriber, FR pharmacy (or reverse)—out of scope or EU directive? |
| R-09 | Veterinary prescriptions in LU—same CNS rails or excluded? |
| R-10 | Retention: how long must `official_prescription_submissions` be kept? |
| R-11 | Relationship between DHN document exchange and Mediloop outbox volume (15M+/yr context). |
| R-12 | Recurring / chronic therapy: one national Rx with repeats vs new submission per `refill_request`. |

---

## 14. Decision log (template)

| Date | Decision | Rationale | Status |
|------|----------|-----------|--------|
| 2026-05-16 | National integration only via `OfficialPrescriptionAdapter` / future DSP port | Avoid LU coupling in core | **Proposed** |
| 2026-05-16 | HAPI FHIR remains internal projection bus | Already implemented | **Accepted** |
| 2026-05-16 | `mediloop_secured` ≠ CNS | Product + legal clarity | **Accepted** |
| TBD | Wire format for CNS submit | Pending D-01 / sandbox | **Pending** |

---

## 15. References (public — verify before build)

- Agence eSanté Luxembourg — [esante.lu](https://www.esante.lu) (DSP, eSanté account FAQ)
- CNS — professional portals and digital health announcements — [cns.public.lu](https://cns.public.lu)
- Government — DSP / MyGuichet integration news (Dec 2025) — [gouvernement.lu](https://gouvernement.lu)
- Mediloop internal: `backend/modules/prescriptions/adapters/officialPrescriptionAdapters.ts`
- Mediloop internal: `docs/architecture/recurring-secured-refill-architecture.md`
- Mediloop internal: `backend/modules/prescriptions/eventHandlers/fhirMirrorHandler.ts`

---

## 16. Next actions

1. **Product / legal:** Review §3 disclaimers and risk register; approve research Phase 1 budget.
2. **Engineering:** No code beyond this RFC; optional **spike folder** `docs/research/luxembourg/` for interview notes (not created automatically).
3. **External:** Request CNS / eSanté technical documentation and sandbox policies (D-04).
4. **Architecture:** After D-01/D-02, publish ADR “Luxembourg Level 3 official_national wire format.”

---

*End of RFC — research phase only.*
