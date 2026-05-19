# Recurring Secured Refill Architecture

**Status:** design for implementation after Secured Prescription PR 2 (operational hardening).  
**Scope:** Mediloop Level 2 (`mediloop_secured`) + existing recurring plans / refill requests (migrations 072–074, PR 9 approval flow).  
**Out of scope:** official CPAM/CNAM/CNS/DSP APIs, fake national QR, production KMS signer.

---

## Problem

Recurring refills today (PR 9) route an **approved** `refill_request` into `pharmacy_prescription_inbox` using the **same** `prescription_id` as the original signed script. That is correct for internal prescriptions but insufficient when the prescriber has enabled **Mediloop secured** verification: each dispense cycle should present a **current** secured artifact (token + optional QR) without implying a national e-prescription QR.

Goals:

1. Tie **refill approval** to **secured artifact lifecycle** (create, supersede, expire, revoke) without breaking non-secured recurring scripts.
2. Preserve **one clinical source** (`prescriptions` + `prescription_items`); secured data stays in `secured_prescription_artifacts` + tokens.
3. Keep **doctor approval** when `requires_doctor_approval_each_time` is true (default today).
4. Never surface official national QR copy or APIs.

---

## Current building blocks

| Layer | Artifact |
|-------|----------|
| Recurring | `recurring_prescription_plans`, `refill_requests`, `medication_consumption_estimates` |
| Refill routing | `RefillApprovalService` → inbox row with `refill_request_id` |
| Secured | `prescription_security_level`, `secured_prescription_artifacts`, verification tokens, PR2 revoke/supersede/expiry + `prescription_verification_attempts` |
| Events | `refill.approved`, `refill.sent_to_pharmacy`, `prescription.secured_superseded`, etc. |

---

## Design principles

1. **Prescription id is stable; secured artifact is versioned.** Each approved refill that needs pharmacy verification gets a **new** artifact (supersedes prior for that prescription), not a new unsigned prescription row.
2. **Refill links to artifact, not the reverse.** Add optional FK from refill → artifact created at approval time so pharmacy UI can load the right token without scanning the parent Rx history.
3. **Security level is explicit.** Only run secured-refill hooks when `prescription_security_level = 'mediloop_secured'` (or when prescriber opts in at plan creation — see migration below).
4. **Fail closed on signer.** If secured artifact creation fails at approval, the refill stays `approved` but does not transition to `sent_to_pharmacy` until secured step succeeds (or prescriber downgrades to internal).

---

## Proposed data model (migration_096 — name TBD)

```sql
-- On recurring plan: did the prescriber require Mediloop secured verification per refill?
ALTER TABLE recurring_prescription_plans
  ADD COLUMN IF NOT EXISTS secured_refill_mode TEXT NOT NULL DEFAULT 'inherit'
    CHECK (secured_refill_mode IN ('inherit', 'required', 'off'));

-- On refill request: artifact minted when doctor approved (nullable for non-secured)
ALTER TABLE refill_requests
  ADD COLUMN IF NOT EXISTS secured_artifact_id UUID NULL
    REFERENCES secured_prescription_artifacts(id) ON DELETE SET NULL;

CREATE INDEX IF NOT EXISTS idx_refill_requests_secured_artifact
  ON refill_requests (secured_artifact_id)
  WHERE secured_artifact_id IS NOT NULL;
```

**`secured_refill_mode` semantics**

| Value | Behavior |
|-------|----------|
| `inherit` | Use parent `prescriptions.prescription_security_level` at approval time |
| `required` | Approval must call secured mint; failure blocks `sent_to_pharmacy` |
| `off` | Never mint on refill even if parent is `mediloop_secured` |

---

## Approval flow (secured path)

```mermaid
sequenceDiagram
  participant P as Patient
  participant API as RefillApprovalService
  participant SEC as SecuredPrescriptionService
  participant INB as pharmacy_prescription_inbox

  P->>API: approve refill (doctor)
  API->>API: resolve pharmacy_tenant_id
  alt mediloop_secured + mode != off
    API->>SEC: secure(prescriptionId) — supersedes prior artifacts
    SEC-->>API: artifactId, verificationToken (internal)
    API->>API: UPDATE refill_requests.secured_artifact_id
  end
  API->>INB: INSERT inbox (refill_request_id set)
  API->>API: approved → sent_to_pharmacy
  API-->>P: outbox refill.sent_to_pharmacy
```

**Ordering (transaction):**

1. Guarded `pending_doctor_approval` → `approved`.
2. If secured path: call `SecuredPrescriptionService.secure()` inside the same transaction (reuse PR2 supersede + expiry).
3. Stamp `refill_requests.secured_artifact_id`.
4. Insert inbox row (existing partial unique on `refill_request_id`).
5. `approved` → `sent_to_pharmacy`, increment `refills_used`, emit events.

**Idempotency:** If `secure()` is retried after partial failure, supersession rules from PR2 apply; inbox insert remains protected by unique index.

---

## Pharmacy & prescriber UX

| Surface | Change |
|---------|--------|
| `PharmacyPreparationPage` | When inbox row has `refill_request_id` + `secured_artifact_id`, show `SecuredPrescriptionPharmacyPanel` bound to that artifact’s token (authenticated verify). Copy unchanged: not official CPAM/CNS, no delivery QR. |
| `SecuredPrescriptionSection` | On recurring plans with `secured_refill_mode != off`, show “Each approved refill issues a new verification link; prior links are superseded.” |
| Refill approval toast | “Refill sent to pharmacy” + optional “New Mediloop verification link created” when artifact minted. |

---

## Expiry & revocation interaction

- **Expiry:** Each new artifact gets TTL from `securedPrescriptionExpiry.ts` (env defaults documented in module header). Refill cadence must be &lt; effective TTL or pharmacy verify will show `expired` before next cycle — product rule: warn prescriber when `cycle_days` ≥ 80% of jurisdiction TTL.
- **Revoke:** Prescriber revoke on parent Rx invalidates **all** artifacts (PR2). Pending refills should not mint new tokens; optional follow-up: cancel pending refill requests on full Rx revoke.
- **Re-secure outside refill:** Existing manual re-secure supersedes; refill-linked artifact id on old requests remains historical (verify returns `superseded`).

---

## API / service changes (implementation checklist)

### Backend

- [x] Migration `096` columns above.
- [x] `RefillApprovalService`: branch after approval for secured mint; persist `secured_artifact_id`.
- [x] Preparation aggregate includes `securedRefill` when inbox has `refill_request_id`.
- [x] Tests: policy + approval integration; existing refill approval suite unchanged with flag off.
- [x] FHIR audit: `prescription.secured_refill_artifact_created` + outbox `refill.secured_artifact_created` (no token in audit).

### Frontend

- [x] Recurring plan list: `securedRefillMode` column (inherit / required / off).
- [x] Pharmacy preparation: secured refill cycle status on `SecuredPrescriptionPharmacyPanel`.
- [x] Approve toast when `securedRefillMinted`.

### Not in v1

- Auto-mint without doctor approval (`requires_doctor_approval_each_time = false` reserved).
- Patient-facing refill QR (patient app) — design only after pharmacy path stable.
- `official_national` security level integration.

---

## Event catalog (additions)

| Event | When |
|-------|------|
| `refill.secured_artifact_created` | After mint on approval (payload: `refillRequestId`, `artifactId`, `prescriptionId`) |
| Existing `prescription.secured_superseded` | Still emitted by `secure()` when replacing prior artifact |

---

## PR 2 gate (run before starting 096)

```bash
deno run --allow-env --allow-read --allow-net backend/scripts/apply-secured-prescription-migrations.ts
deno run --allow-env --allow-read --allow-net backend/scripts/check-secured-prescription-pr2.ts
```

Then complete the printed **manual** revoke / re-secure steps on one signed prescription in your dev environment.

---

## Rollout

1. Ship migration 096 + backend approval hook behind env `MEDILOOP_SECURED_REFILL_ON_APPROVE=1` (default off in prod until smoke).
2. Enable in staging; run one full cycle: plan → patient refill request → doctor approve → pharmacy verify.
3. Enable in prod per tenant or globally after checklist green.
