# Pharmacy shortage → transfer — smoke UAT

**One-pass smoke test** for PR1 (shortage communication) → PR2 (nearby stock finder) → PR3 (patient-confirmed transfer).

**Time:** ~30–45 minutes with two pharmacy tenants pre-provisioned.

**Pair with:**

- Checklist rows A3.6–A3.10: [pharmacy-fulfilment-uat-checklist.md](./pharmacy-fulfilment-uat-checklist.md)
- Architecture: [pharmacy-shortage-communication.md](../architecture/pharmacy-shortage-communication.md)
- Future gaps (payment, reservation, delivery): [pharmacy-shortage-future-phases.md](../architecture/pharmacy-shortage-future-phases.md)
- Readiness: `deno run -A backend/scripts/check-uat-order-lifecycle-readiness.ts`

---

## Purpose

Validate the **real Mediloop split-fulfilment intent path**:

```text
Pharmacy A shortage → patient choice → nearby lookup (Mediloop only)
  → select Pharmacy B → explicit transfer confirm
  → Pharmacy B transfer queue → accept/reject
```

This smoke test does **not** cover multi-pharmacy payment split, stock reservation, or delivery orchestration (expected future work).

---

## Roles & URLs

| Role | Surface | Key paths |
|------|---------|-----------|
| Doctor | Dashboard | Create/sign prescription |
| Patient | **Website** | `/my-prescription-orders` → order detail |
| Pharmacy A (source) | Dashboard | `/pharmacy/prescriptions` → `…/:inboxId/preparation` |
| Pharmacy B (target) | Dashboard | `/pharmacy/transfer-requests` (sidebar) |

---

## Prerequisites

Complete before starting. Mark each when ready.

| # | Check | Pass | Notes |
|---|--------|:----:|-------|
| P1 | Migrations **120, 121, 122** applied | [ ] | Shortage notifications, candidates, transfer requests |
| P2 | Readiness script — no blocking `FAIL` | [ ] | `deno run -A backend/scripts/check-uat-order-lifecycle-readiness.ts` |
| P3 | Doctor, patient, pharmacist users exist | [ ] | Separate logins or incognito per role |
| P4 | **Two active Mediloop pharmacy tenants** (A = source, B = target) | [ ] | `tenant_type = pharmacy`, `is_active = true` |
| P5 | **Pharmacy A** — stock missing or partial for test medication | [ ] | Triggers shortage / partial line |
| P6 | **Pharmacy B** — stock row for **same medication** | [ ] | Required for nearby results |
| P7 | Pharmacy addresses / geo sensible for nearby search | [ ] | Patient browser geo or pharmacy coordinates |
| P8 | Backend + website + dashboard running | [ ] | e.g. `deno task start-app` |

**Tip:** Use a prescription with **two lines** if possible — Pharmacy A can fulfil one line and transfer only the remaining unavailable line.

---

## Smoke script (10 steps)

| # | PR | Actor | Step | Where | Pass if | ✓ |
|---|-----|-------|------|-------|---------|:-:|
| 1 | — | Doctor | Create **signed** prescription (≥1 line) | Dashboard prescriber flow | Rx status signed | [ ] |
| 2 | — | Patient | **Route to Pharmacy A**; A **accepts** inbox | Website → A dashboard inbox | A inbox `accepted` | [ ] |
| 3 | PR1 | Pharmacy A | **Start preparation**; mark one line **unavailable** or **partial**; assemble basket if required | `/pharmacy/prescriptions/:inboxId/preparation` | Line shows OOS/partial; draft order exists | [ ] |
| 4 | PR1 | Pharmacy A | **Notify patient** on shortage line (`out_of_stock`, `partial_stock`, etc.) | Prep page — **Notify patient** | Notification `sent`; patient in-app/order panel shows update | [ ] |
| 5 | PR1 | Patient | Select **“I want another pharmacy option”** | Website order detail — shortage panel | Notification `acknowledged`; **Find nearby pharmacies** visible | [ ] |
| 6 | PR2 | Patient | **Find nearby pharmacies** | Same panel | Results grouped (all / partial); disclaimer; **Pharmacy B listed** | [ ] |
| 7 | PR2 | Patient | **Select Pharmacy B** | Same panel | “Preferred pharmacy saved”; **confirmation card** appears | [ ] |
| 8 | PR3 | Patient | **Confirm transfer request** | Confirmation card | Status “waiting for pharmacy”; transfer request created | [ ] |
| 9 | PR3 | Pharmacy B | Open **Transfer requests** (sidebar) → **Review** | `/pharmacy/transfer-requests` | Request visible; detail shows **only transferred line(s)** | [ ] |
| 10 | PR3 | Pharmacy B | **Accept** (repeat run: **Reject**) | Transfer detail | Accept → preparation link / inbox; patient notified of outcome | [ ] |

---

## Compliance boundary checks

Verify during the run — failures here are **bugs**, not expected gaps.

| # | Check | When | Pass if | ✓ |
|---|--------|------|---------|:-:|
| C1 | **No target access before confirm** | After step 7, before step 8 | Pharmacy B sees **no** Rx/inbox for this prescription | [ ] |
| C2 | **Remaining items only** | Step 9 detail | Only unavailable/remaining lines shown — not full Rx if A still fulfils other lines | [ ] |
| C3 | **Source order untouched** | After step 8 | Pharmacy A draft order / basket **not cancelled**; A can still prepare fulfilled lines | [ ] |
| C4 | **Mediloop pharmacies only** | Step 6 | Only active Mediloop tenants in results (no external API pharmacies) | [ ] |
| C5 | **Explicit patient confirm** | Step 8 | Transfer request exists only after patient clicks confirm — not on candidate selection alone | [ ] |

---

## Expected gaps (do not file as bugs)

| Gap | Smoke note |
|-----|------------|
| No stock reservation | Availability at lookup is **estimated** — stock may change before B accepts |
| No payment split / refund | Pharmacy A payment flow unchanged; B needs **separate** order + payment when prepared |
| No multi-pharmacy delivery | Delivery UAT is per-pharmacy order, not coordinated split shipment |
| Basket `transfer_remaining_to_other_pharmacy` | Does **not** auto-open patient UI — use **shortage notification** path (this script) |
| No external pharmacy APIs | Non-Mediloop pharmacies not in automated matching |

See [pharmacy-shortage-future-phases.md](../architecture/pharmacy-shortage-future-phases.md).

---

## Troubleshooting

| Symptom | Likely cause | Fix |
|---------|--------------|-----|
| **Find nearby** button missing | Patient choice not `request_other_pharmacy` or notification not `acknowledged` | Re-do step 5 |
| Empty nearby results | B has no stock for medication; radius too small; B inactive | Add B stock; check tenant active; widen search |
| **Confirm transfer** fails | No candidate selected | Re-do step 7 |
| Pharmacy B sees nothing | Patient has not confirmed (step 8) | By design — complete step 8 |
| Empty transferred items in detail | No remaining items eligible for transfer | Ensure line marked unavailable/deferred in A basket |
| B not in results | A and B same tenant; B is source pharmacy | Use two distinct pharmacy tenants |
| Geolocation blocked | Browser denied location | Allow geo or ensure pharmacy anchor coordinates exist |

---

## Optional follow-on (out of smoke scope)

After step 10 **Accept**, if time permits:

1. Pharmacy B — open preparation from transfer detail → prepare **transferred lines only**
2. Pharmacy B — request payment → patient pays on **website** (separate from A’s order)
3. Pharmacy A — continue fulfilment + payment for **its** fulfilled lines independently

---

## Sign-off

| Field | Value |
|-------|-------|
| Environment | |
| Tester | |
| Date | |
| Pharmacy A (source) tenant | |
| Pharmacy B (target) tenant | |
| Prescription / order IDs | |
| Result | Pass / Fail / Partial |
| Notes | |

**Steps failed (if any):** _______________

**Expected gap observed (not a bug):** _______________
