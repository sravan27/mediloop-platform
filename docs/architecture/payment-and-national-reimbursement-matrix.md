# Payment & National Reimbursement Architecture Matrix

| Field | Value |
|-------|--------|
| **Status** | Architecture / planning — **no national API implementation** |
| **First production jurisdiction** | **Luxembourg (`LU`)** |
| **Secondary jurisdiction (later)** | France (`FR`) — separate adapters |
| **Created** | 2026-06-01 |
| **Related docs** | [PR plan (implementation backlog)](./mediloop-payment-reimbursement-compliance-pr-plan.md), [Payment health-data checklist](../compliance/payment-health-data-checklist.md), [RFC: Luxembourg CNS / DSP](./rfc-luxembourg-cns-dsp-interoperability.md), [Medication data sources](./medication-data-sources.md), [Option C tenant/audit](../architecture-option-c-decisions.md) |

---

## 1. Purpose

This document captures how **private payments (Stripe)** and **national reimbursement (CNS / CPAM)** coexist on Mediloop, what the platform must do when professionals are **already enrolled** with national insurers, and a **phased rollout** with **Luxembourg first**.

Use it for:

- Product and engineering alignment before building Connect, reimbursement adapters, or marketplace splits.
- Handoff to legal/compliance review (e.g. external counsel or AI-assisted checklist) — **not legal advice**.

### Explicit non-goals

- No claim of live CNS, DSP, or CPAM integration until credentials and contracts exist.
- No UI copy implying “connected to CNS” without verified link status from APIs.
- No replacement of national enrollment portals (eSanté, Ameli Pro, etc.).
- No mixing insurer settlement with Stripe Connect for the **covered** portion of insured care.

---

## 2. Executive summary

Mediloop operates **two money rails** in parallel:

| Rail | What moves | Typical technology |
|------|------------|-------------------|
| **A — Private / platform** | Subscriptions, patient co-pay, delivery fees, marketplace, uncovered services | **Stripe** (+ **Stripe Connect** for payouts to professionals/suppliers) |
| **B — National / statutory** | Insured-care coverage, tiers payant, claims, insurer-to-provider settlement | **CNS (LU)** / **CPAM–CNAM (FR)** via **adapters** — not Stripe |

**Luxembourg production (Phase 0–2)** focuses on Rail A for pharmacy orders (already built) and scaffolding Rail B (eligibility → co-pay → claims) without blocking operational workflows.

**Registration:** do **not** collect bank details at signup. Collect **national provider identifiers** when linking CNS enrollment; collect **Stripe Connect onboarding** when a party must receive Rail A payouts.

---

## 3. Architecture overview

```mermaid
flowchart TB
  subgraph railA [Rail A - Stripe]
    P[Patient / pro payer]
    ML[Mediloop Stripe account]
    SC[Stripe Connect payouts]
    PH[Pharmacy]
    DR[Doctor]
    DEL[Delivery partner]
    SUP[Marketplace suppliers]
    P --> ML
    ML --> SC
    SC --> PH
    SC --> DR
    SC --> DEL
    SC --> SUP
  end

  subgraph railB [Rail B - National LU / FR]
    CNS[CNS / CPAM APIs]
    TP[Tiers payant / claims]
    PH2[Pharmacy settlement]
    DR2[Doctor settlement]
    CNS --> TP
    TP --> PH2
    TP --> DR2
  end

  subgraph mediloop [Mediloop orchestration]
    BASKET[Pharmacy basket / order]
    ADP[Reimbursement adapter LU]
    PAY[lock-for-payment / Checkout]
    AUD[Audit + consent]
  end

  BASKET --> ADP
  ADP --> CNS
  ADP --> PAY
  PAY --> ML
  BASKET --> AUD
  ADP --> AUD
```

**Principle:** Pharmacy inbox → preparation → order → payment → delivery stay **jurisdiction-agnostic**. They consume a stable DTO (e.g. `PrescriptionDispenseContext` in the CNS RFC) with optional `official` and reimbursement fields — no Luxembourg imports inside core services.

---

## 4. Payment & reimbursement matrix (by flow)

Legend: **A** = Stripe rail, **B** = national rail, **A+B** = both (split amounts).

| # | Flow | Payer | Payee(s) | Rail | Stripe? | CNS/CPAM? | Connect account? | LU prod priority |
|---|------|-------|----------|------|---------|-----------|------------------|------------------|
| 1 | Mediloop subscription (patient / doctor / pharmacist) | Professional or patient | Mediloop | A | Yes | No | No (Mediloop receives) | P1 |
| 2 | Pharmacy medication order — **full patient pay** (today) | Patient | Mediloop → pharmacy share later | A | Yes | No (deferred) | Pharmacy when splitting | **P0 (UAT now)** |
| 3 | Pharmacy order — **co-pay only** (target) | Patient | Mediloop (co-pay + fees); CNS pays covered part to pharmacy | A+B | Yes (co-pay) | Yes | Pharmacy (A); CNS settlement (B) | P2 |
| 4 | Delivery fee | Patient | Mediloop → courier | A | Yes | Rarely B | Courier partner | P2 |
| 5 | Teleconsultation / consultation | Patient | Doctor + Mediloop fee | A (+B if covered) | Yes | Yes (LU later) | Doctor | P3 |
| 6 | Marketplace (cart, multi-supplier) | Buyer | Suppliers + Mediloop commission | A | Yes | Product-dependent | Per supplier | P4 (not ready) |
| 7 | Pharmacist → supplier B2B | Pharmacy | Wholesaler | Usually **neither** | Optional | B2B invoicing | N/A | P3–P4 |
| 8 | Patient reimbursement to **patient** bank (manual claim) | Insurer | Patient | B | No | Yes | No | P3 |

---

## 5. Luxembourg-first: what Mediloop does when professionals are CNS-enrolled

National **enrollment** is between the professional and **CNS / eSanté**. Mediloop **links and uses** that enrollment — it does not duplicate it.

### 5.1 Two layers

| Layer | Owner | Mediloop responsibility |
|-------|--------|-------------------------|
| **National enrollment** | Pharmacist, doctor, pharmacy legal entity + CNS | None (except deep links / education in UI) |
| **Mediloop integration** | Mediloop platform | Credentials, adapters, ID linking, claims, audit, checkout split |

### 5.2 Platform-level (once per environment / country)

- [ ] Vendor / software-provider agreement with **CNS** and relevant **Agence eSanté** channels (research in progress per [CNS/DSP RFC](./rfc-luxembourg-cns-dsp-interoperability.md)).
- [ ] Sandbox and production **API credentials** (keys, OAuth, mTLS — TBD) in Vault / env — **not** in git.
- [ ] Webhook or polling endpoints for **claim status** (separate from Stripe webhooks).
- [ ] Feature flags: `LUXEMBOURG_OFFICIAL_PRESCRIPTION_ENABLED`, future `LUXEMBOURG_REIMBURSEMENT_ENABLED`, `LUXEMBOURG_DSP_PUBLISH_ENABLED`.
- [ ] Incident runbook: national API down → degrade to cash/co-pay-only policy (product decision).

### 5.3 Per professional tenant (pharmacy / cabinet)

Store **references** (exact field names TBD with CNS specs):

| Entity | Luxembourg (priority) | Link status |
|--------|----------------------|-------------|
| Pharmacy tenant | CNS establishment / pharmacy provider id | `linked` \| `pending_verification` \| `not_linked` \| `suspended` |
| Pharmacist user | National prescriber/dispenser id if distinct from site | Same |
| Doctor / cabinet | LU prescriber id (when spec confirmed) | Same |

**Mediloop actions:**

1. **Link** — settings UI: “Connect your existing CNS provider profile” (IDs + verify).
2. **Verify** — before claim or official Rx submit: registry/API check (active, matches tenant).
3. **Use** — adapters send claims with Mediloop `prescription_id` / `order_id` + national ids.
4. **Re-check** — periodic job; suspend Rail B if national status revoked.

**Do not:** store national portal passwords; re-run full CNS KYC inside Mediloop; pay CNS-covered amounts via Stripe Connect.

### 5.4 Per patient (Luxembourg)

| Data | Purpose | Exists today (approx.) |
|------|---------|-------------------------|
| CNS matricule / card | Eligibility, tiers payant | `auth.users.cns_number`, card URLs (migration 051) |
| Mutuelle / complementary | Secondary coverage | TBD profile fields |
| Consent | DSP / CNS data sharing | Partial — extend before Rail B live |
| Payment method | Rail A co-pay | Stripe Customer on first pay |
| IBAN | Insurer pays **patient** (manual claims) | Optional later — not at signup |

---

## 6. Adapter boundaries (code alignment)

Keep national logic in **adapters**; core workflows consume results.

| Adapter | Jurisdiction | Responsibility | Code scaffold (today) |
|---------|--------------|----------------|------------------------|
| Official e-prescription submit | LU, FR | National Rx id, `official_submission_status` | `backend/modules/prescriptions/adapters/officialPrescriptionAdapters.ts` — **disabled** |
| Reimbursement eligibility | LU first, FR later | Coverage %, co-pay, tiers payant flags per line | **Not built** — `orderPaymentService` sets `reimbursedAmount = 0` |
| Claim / settlement status | LU, FR | Claim id, accepted/rejected, amounts | **Not built** |
| Medication reimbursement reference | LU | CNS categories / rates on catalog | `LuxembourgMedicationReferenceAdapter` — stub (`CNS_LU`) |
| DSP document publish | LU | Longitudinal record, consent | RFC only |

**Stripe (Rail A) today:**

| Endpoint / env | Purpose |
|----------------|---------|
| `POST .../lock-for-payment` | Checkout session for pharmacy order |
| `STRIPE_SECRET_KEY` | API access |
| `STRIPE_WEBHOOK_SECRET_ORDERS` | `POST /api/webhooks/stripe/orders` |
| `STRIPE_WEBHOOK_SECRET` | `POST /api/webhooks/stripe` — subscriptions |

See `backend/modules/prescriptions/routes/stripeOrderWebhook.ts` for the deliberate **split** between subscription and order webhooks.

---

## 7. Phased rollout (Luxembourg production)

### Phase P0 — Now (UAT / first LU go-live without CNS API)

| Item | Action |
|------|--------|
| Pharmacy basket payment | `STRIPE_SECRET_KEY` + `STRIPE_WEBHOOK_SECRET_ORDERS` (CLI locally) |
| Patient pays | Full basket (reimbursement deferred) |
| CNS | Informational `reimbursement_rate` on catalog/lines only |
| Professional onboarding | No bank details; no Connect required |
| UI | No “connected to CNS” claims |

### Phase P1 — Subscriptions + pharmacy payout prep

| Item | Action |
|------|--------|
| Mediloop plans | Stripe subscriptions + `STRIPE_WEBHOOK_SECRET` |
| Pharmacy Rail A | Stripe Connect onboarding when paying pharmacy share of orders |
| Settings | Collect **CNS provider id** fields (storage migration) — verification manual/offline OK |

### Phase P2 — CNS reimbursement adapter (LU)

| Item | Action |
|------|--------|
| Eligibility API | Adapter returns `covered_amount`, `patient_copay`, `claim_reference` |
| Checkout | `patient_due_amount` = co-pay + delivery + non-covered (replace `reimbursedAmount = 0`) |
| Pharmacy | Must be `linked` + `verified` for Rail B |
| Audit | `national_claim_attempts` or equivalent ledger table |
| Flags | `LUXEMBOURG_REIMBURSEMENT_ENABLED` |

### Phase P3 — Official Rx + tiers payant maturity

| Item | Action |
|------|--------|
| Official prescription | Enable `LUXEMBOURG_OFFICIAL_PRESCRIPTION_ENABLED` when spec stable |
| DSP | Consent + publish port per CNS RFC |
| Consultations | Doctor Connect + CNS coverage for insured acts |

### Phase P4 — France + marketplace

| Item | Action |
|------|--------|
| France | Parallel **FR** adapters (CPAM) — never branch LU logic in core |
| Marketplace | Multi-supplier Connect + commission rules |

---

## 8. Registration & onboarding checklist (product)

| Role | At account signup | Before first Rail A payout | Before first Rail B claim (LU) |
|------|-------------------|----------------------------|--------------------------------|
| Patient | Identity, email, consent | Stripe payment method when paying | CNS number; insurer consent |
| Pharmacist | Tenant membership, licence (internal) | Stripe Connect (pharmacy entity) | **Link CNS provider id** + verify |
| Doctor | Cabinet / tenant, RPPS-like ids (FR prep) | Stripe Connect when billing consults | **Link CNS prescriber id** + verify |
| Supplier | Company profile | Connect at marketplace launch | N/A unless national device regs apply |

---

## 9. Compliance & legal review handoff (checklist)

> **For external review** (counsel, DPO, ChatGPT-assisted gap analysis). Mark each item validated (Y/N/NA) with owner and date.

### 9.1 Regulatory & contractual (Luxembourg)

| ID | Topic | Question for reviewers |
|----|--------|----------------------|
| C-LU-01 | Platform role | Is Mediloop a data processor, payment intermediary, or licensed entity for e-health / payment services in LU? |
| C-LU-02 | CNS / eSanté | What accreditation is required for software submitting prescriptions or claims? |
| C-LU-03 | DSP / EHDS | Patient consent model for sharing to DSP; retention and right of access. |
| C-LU-04 | Tiers payant | Legal obligations when displaying coverage; liability if eligibility wrong. |
| C-LU-05 | Cross-border | Patients with FR mutuelle / EHIC using LU pharmacy — jurisdiction rules. |

### 9.2 Payments (Stripe + Connect)

| ID | Topic | Question for reviewers |
|----|--------|----------------------|
| C-PAY-01 | PCI | Confirm card data never touches Mediloop servers (Checkout / Elements only). |
| C-PAY-02 | Connect KYC | Who is merchant of record per flow (Mediloop vs connected account)? |
| C-PAY-03 | AML / payouts | Payout timing, refunds, chargebacks on pharmacy orders. |
| C-PAY-04 | Double recovery | Prevent patient Stripe charge + full CNS claim for same line. |

### 9.3 Health data & security

| ID | Topic | Question for reviewers |
|----|--------|----------------------|
| C-SEC-01 | GDPR | Lawful basis for sending prescription/billing data to CNS APIs. |
| C-SEC-02 | Minimization | Payload fields in eligibility/claim adapters — necessary only. |
| C-SEC-03 | Audit | Retention of claim request/response hashes; breach notification. |
| C-SEC-04 | Logging | No national ids or clinical payloads in plain-text app logs. |

### 9.4 Product truthfulness & UX

| ID | Topic | Question for reviewers |
|----|--------|----------------------|
| C-UX-01 | Marketing | No “official CNS QR” or “DSP connected” without adapter success. |
| C-UX-02 | Secured layer | Mediloop secured prescription ≠ national e-prescription (disclaimers). |
| C-UX-03 | Reimbursement copy | Help articles vs live feature flags aligned. |

### 9.5 Operational

| ID | Topic | Question for reviewers |
|----|--------|----------------------|
| C-OPS-01 | API failure | Policy when CNS down (block dispense vs co-pay-only). |
| C-OPS-02 | Reconciliation | Finance process: Stripe settlements vs CNS remittance reports. |
| C-OPS-03 | Sandbox | No production CNS ids in test; no test PII in prod. |

---

## 10. Environment variables (reference)

| Variable | Rail | When required |
|----------|------|----------------|
| `STRIPE_SECRET_KEY` | A | Checkout / Connect |
| `STRIPE_PUBLISHABLE_KEY` | A | Frontend if using Elements |
| `STRIPE_WEBHOOK_SECRET_ORDERS` | A | Pharmacy order lifecycle |
| `STRIPE_WEBHOOK_SECRET` | A | Subscriptions |
| `LUXEMBOURG_OFFICIAL_PRESCRIPTION_ENABLED` | B | National Rx submit |
| `LUXEMBOURG_REIMBURSEMENT_ENABLED` | B | **Future** — eligibility on basket |
| `MEDICATION_IMPORT_CNS_LU_ENABLED` | B | CNS catalog import (stub) |
| CNS API credentials (TBD) | B | Vault — names per contract |

Local dev: prefer `stripe listen --forward-to localhost:8000/api/webhooks/stripe/orders` for order webhooks; dashboard webhook URL optional until staging HTTPS exists.

---

## 11. Open research items (Luxembourg)

| ID | Item | Blocks |
|----|------|--------|
| R-LU-01 | Exact CNS provider / pharmacy identifier schema | Tenant linking UI |
| R-LU-02 | Eligibility API vs batch tariff tables | Phase P2 adapter |
| R-LU-03 | Tiers payant real-time vs claim-after-dispense | Checkout amount |
| R-LU-04 | e-prescription message format (FHIR vs other) | Official adapter |
| R-LU-05 | Mediloop vendor onboarding contact at CNS / eSanté | Production credentials |

Track detailed interoperability questions in [rfc-luxembourg-cns-dsp-interoperability.md](./rfc-luxembourg-cns-dsp-interoperability.md) §5–6.

---

## 12. Implementation backlog

Create GitHub PRs from **[mediloop-payment-reimbursement-compliance-pr-plan.md](./mediloop-payment-reimbursement-compliance-pr-plan.md)** (PRs 1–10, ordered implementation list).

Mandatory gate before live CNS reimbursement: **[payment-health-data-checklist.md](../compliance/payment-health-data-checklist.md)** signed off.

---

## 13. Legal & operational review matrix (PR 10)

Mark each row: **Owner** | **Status** (not started / in review / approved) | **Blocks LU prod?** (Y/N) | **Review date** | **Evidence** (link to contract, DPIA, ticket).

### 13.1 Commercial & payments

| ID | Topic | Owner | Status | Blocks? | Date | Evidence |
|----|--------|-------|--------|---------|------|----------|
| LRM-01 | **Merchant of record** per flow (subscription, pharmacy order, delivery, marketplace, consultation) | Legal | | | | |
| LRM-02 | **Stripe Connect account owner** per flow (pharmacy, doctor, supplier, courier) | Legal | | | | |
| LRM-03 | **Refund responsibility** (who initiates, caps, partial basket) | Legal / Product | | | | |
| LRM-04 | **Chargeback responsibility** and evidence pack | Legal / Finance | | | | |
| LRM-05 | **VAT / invoice issuer** per flow (Mediloop vs connected account) | Finance / Legal | | | | |

### 13.2 Double billing & CNS

| ID | Topic | Owner | Status | Blocks? | Date | Evidence |
|----|--------|-------|--------|---------|------|----------|
| LRM-06 | **Double-billing controls** (`payment_reimbursement_ledger`, PR 5) | Eng / Legal | | Y | | |
| LRM-07 | **CNS claim correction / cancellation** after dispense | Legal / Product | | Y | | |
| LRM-08 | **Incident mode** if CNS unavailable (block vs co-pay-only) | Product / Ops | | Y | | |
| LRM-09 | **Manual review queue** ownership (SLA, staffing) | Ops / Support | | | | |

### 13.3 Regulatory onboarding

| ID | Topic | Owner | Status | Blocks? | Date | Evidence |
|----|--------|-------|--------|---------|------|----------|
| LRM-10 | **CSSF / payment intermediary** role with Stripe (agent vs institution) | Legal | | Y | | |
| LRM-11 | **CNS / eSanté vendor** onboarding & production credentials | Legal / Biz | | Y | | |
| LRM-12 | **GDPR / DPIA** for payment + reimbursement | DPO | | Y | | [checklist](../compliance/payment-health-data-checklist.md) |

### 13.4 Merchant of record quick reference (draft — confirm with counsel)

| Flow | Draft MoR | Stripe Connect? | Notes |
|------|-----------|-----------------|-------|
| Mediloop subscription | Mediloop | No | SaaS |
| Pharmacy order co-pay + fees | Mediloop (today) | Pharmacy later for med share | Full basket today until PR 4 |
| Delivery fee | Mediloop | Courier partner | Split via Connect |
| Consultation (private) | TBD | Doctor | |
| Marketplace | Mediloop platform | Per supplier | Commission model |
| CNS-covered portion | **Not Stripe** | N/A | Insurer → provider settlement |

---

## 14. Document history

| Date | Change |
|------|--------|
| 2026-06-01 | Initial matrix — LU-first production, dual-rail model, compliance handoff |
| 2026-06-01 | §12–13: PR plan link, legal review matrix (PR 10) |
