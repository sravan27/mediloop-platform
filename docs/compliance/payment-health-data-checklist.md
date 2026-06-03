# Payment & Health Data Compliance Checklist — Luxembourg Production

| Field | Value |
|-------|--------|
| **Status** | **Mandatory review before** `LUXEMBOURG_REIMBURSEMENT_ENABLED=true` |
| **Jurisdiction** | Luxembourg (`LU`) first |
| **Related** | [Payment & reimbursement matrix](../architecture/payment-and-national-reimbursement-matrix.md), [PR plan](../architecture/mediloop-payment-reimbursement-compliance-pr-plan.md) |

> **Not legal advice.** Complete with DPO, counsel, and technical leads. Record evidence links in the Review log (§12).

---

## 1. Purpose

Payment and reimbursement flows process **personal data** and often **special category health data** (GDPR Art. 9). This checklist must be **reviewed and signed off** before:

- Enabling live CNS reimbursement adapters in production.
- Marketing tiers payant or CNS-linked features to LU users.

Rail A (Stripe) and Rail B (CNS) each need distinct lawful basis and documentation.

---

## 2. GDPR — lawful basis

| ID | Item | Owner | Status | Evidence / notes |
|----|------|-------|--------|------------------|
| L-01 | Lawful basis for **processing payment data** (contract / legitimate interest) | Legal | ☐ | |
| L-02 | Lawful basis for **health data** in eligibility/claims (often explicit consent or healthcare legal basis per LU law) | Legal | ☐ | |
| L-03 | Lawful basis for **storing** CNS matricule / card metadata | Legal | ☐ | |
| L-04 | Privacy notice updated: Stripe as processor, CNS as separate recipient when Rail B live | Legal / Product | ☐ | |
| L-05 | Records of processing activities (ROPA) updated for payment + reimbursement | DPO | ☐ | |
| L-06 | Data Processing Agreement with **Stripe** | Legal | ☐ | |
| L-07 | Agreement / terms with **CNS / eSanté** (when available) | Legal | ☐ | |

---

## 3. Consent & patient rights

| ID | Item | Owner | Status | Evidence / notes |
|----|------|-------|--------|------------------|
| C-01 | Explicit consent UX for sharing health/billing data with **CNS** for claims | Product / Legal | ☐ | |
| C-02 | Consent UX for **DSP** if documents published (separate from payment) | Product / Legal | ☐ | |
| C-03 | Withdrawal of consent path + effect on future claims (not retroactive fraud) | Product / Eng | ☐ | |
| C-04 | Access / export: patient can see claim status and amounts stored | Eng | ☐ | |
| C-05 | Erasure request procedure when retention allows deletion | DPO | ☐ | |
| C-06 | Professional **delegation** documented: pharmacy submits claim on behalf of patient | Legal | ☐ | |

---

## 4. Data minimization (adapters & APIs)

| ID | Item | Owner | Status | Evidence / notes |
|----|------|-------|--------|------------------|
| M-01 | CNS eligibility payload — field list approved; no full clinical notes unless required | Eng / DPO | ☐ | |
| M-02 | Claim payload — minimum identifiers (patient national id, provider id, line codes, amounts) | Eng | ☐ | |
| M-03 | Stripe metadata — no diagnosis text in `metadata` keys | Eng | ☐ | |
| M-04 | Patient payment method storage — **only** Stripe refs + last4 (see PR 1) | Eng | ☐ | |
| M-04a | DELETE `/api/me/payment-methods/:id` blocked when `pharmacy_orders.status = awaiting_payment` (409 `payment_in_progress`) | Eng | ☐ | `patientPaymentMethodRepository.hasAwaitingPaymentOrder` |
| M-04b | DELETE blocked when card is default on Stripe subscription in `active` / `trialing` / `past_due` / `unpaid` (409 `active_subscription`) | Eng | ☐ | `paymentMethodUsedByActiveSubscription` + unit tests |
| M-05 | Retention schedule for `payment_reimbursement_ledger` and claim audit rows | DPO | ☐ | |

---

## 5. Security & logging

| ID | Item | Owner | Status | Evidence / notes |
|----|------|-------|--------|------------------|
| S-01 | TLS for all payment and national API traffic | Eng | ☐ | |
| S-02 | Secrets in Vault / env — not in git | Eng | ☐ | |
| S-03 | **No** national IDs (CNS matricule) in application info logs | Eng | ☐ | |
| S-04 | **No** full prescription bodies in payment service logs | Eng | ☐ | |
| S-05 | Audit table for every reimbursement check + claim (who, when, correlation id) | Eng | ☐ | |
| S-06 | Encryption at rest for DB (Neon / provider policy documented) | Eng / Ops | ☐ | |
| S-07 | Access control: only authorized roles read claim ledger | Eng | ☐ | |
| S-08 | PCI: card data only via Stripe Hosted Checkout / Elements — SAQ scope documented | Legal / Eng | ☐ | |

---

## 6. Audit & retention

| ID | Item | Owner | Status | Evidence / notes |
|----|------|-------|--------|------------------|
| A-01 | Audit events: `payment_method.*`, `national_provider.*`, `payment.double_billing_blocked` | Eng | ☐ | |
| A-02 | Claim request/response hash stored (not necessarily full body in prod logs) | Eng | ☐ | |
| A-03 | Retention: payment ledger aligned with tax / healthcare law (years defined) | Legal | ☐ | |
| A-04 | Immutable or append-only audit for financial disputes | Eng | ☐ | |

---

## 7. Breach & incident

| ID | Item | Owner | Status | Evidence / notes |
|----|------|-------|--------|------------------|
| I-01 | Breach notification workflow (72h GDPR) documented | DPO | ☐ | |
| I-02 | Stripe security contact + webhook failure alerting | Ops | ☐ | |
| I-03 | CNS API outage runbook (co-pay-only vs block dispense) | Product / Ops | ☐ | |
| I-04 | Incident: wrongful double billing — customer comms template | Legal / Support | ☐ | |

---

## 8. DPIA & regulatory (Luxembourg)

| ID | Item | Owner | Status | Evidence / notes |
|----|------|-------|--------|------------------|
| R-01 | **DPIA** completed for CNS reimbursement + payment combined flow | DPO | ☐ | |
| R-02 | CNPD consultation if DPIA indicates high risk | DPO | ☐ | |
| R-03 | CSSF / payment services: confirm Mediloop role (agent vs no license needed) for Stripe | Legal | ☐ | |
| R-04 | CNS / eSanté **software vendor** accreditation path identified | Legal / Biz | ☐ | |
| R-05 | EHDS / cross-border transfer assessment if FR patients in LU | Legal | ☐ | |

---

## 9. Product truthfulness (tie to PR 9)

| ID | Item | Owner | Status | Evidence / notes |
|----|------|-------|--------|------------------|
| U-01 | No “Connected to CNS” without `national_link_status=linked` | Product | ☐ | |
| U-02 | Help center articles match feature flags | Product | ☐ | |
| U-03 | Mediloop secured Rx ≠ national e-prescription disclaimer visible | Product | ☐ | |
| U-04 | `getNationalBillingLabel()` used in dashboard (no ad-hoc marketing strings) | Eng | ☐ | |

---

## 10. Technical gates (engineering)

| Gate | Condition |
|------|-----------|
| `LUXEMBOURG_REIMBURSEMENT_ENABLED` | `false` in prod until rows L-01–L-07 and R-01 reviewed |
| `PAYMENT_HEALTH_COMPLIANCE_REVIEWED` | Ops env `1` only after DPO + Legal sign-off date recorded below |
| Production CNS credentials | Separate from sandbox; access restricted |

**Implemented (PR 8):** `backend/modules/payments/services/reimbursementComplianceGate.ts`

- `isLuxembourgReimbursementEnabled()` — call instead of reading `LUXEMBOURG_REIMBURSEMENT_ENABLED` directly when CNS adapters ship.
- Production requires `PAYMENT_HEALTH_COMPLIANCE_REVIEWED=1` when reimbursement flag is on.

**Implemented (PR 5):** `backend/modules/payments/services/doubleBillingGuard.ts`

- `assertNoDoubleBilling()` — blocks checkout when Stripe + CNS split exceeds order total; audit `payment.double_billing_blocked`.
- Ledger table `payment_reimbursement_ledger` (migration 131); wired in `orderPaymentService.lockForPayment`.

**Implemented (PR 3 hardening):** `backend/modules/integrations/national-billing/services/nationalBillingVerificationGuard.ts`

- Production `national_link_status=linked` only when `verification_source` is `cns_registry_api`, `esante_registry_api`, or `approved_official_channel`.
- `POST /api/national-billing/admin/verify` (`manual_admin`) never allowed in production; non-production requires `NATIONAL_BILLING_MANUAL_VERIFY_ALLOWED=1`.
- See [PR 3 verification doc](../architecture/pr-3-national-billing-verification.md).

---

## 11. Stripe-specific (Rail A)

| ID | Item | Owner | Status | Evidence / notes |
|----|------|-------|--------|------------------|
| ST-01 | Stripe Customer per patient; PMs attached at Stripe | Eng | ☐ | |
| ST-02 | Connect onboarding for professionals — no Mediloop IBAN collection | Eng | ☐ | |
| ST-03 | Webhook secrets separate: orders vs subscriptions | Eng | ☐ | |
| ST-04 | Refund/chargeback policy documented per flow (matrix §13) | Legal | ☐ | |

---

## 12. Review log

| Role | Name | Date | Signature / ticket |
|------|------|------|-------------------|
| DPO | | | |
| Legal counsel | | | |
| Engineering lead | | | |
| Product owner | | | |

**Compliance review complete:** ☐ Yes — date: ___________

---

## 13. Document history

| Date | Change |
|------|--------|
| 2026-06-01 | Initial checklist (PR 8) |
