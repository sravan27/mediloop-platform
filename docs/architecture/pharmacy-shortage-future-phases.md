# Pharmacy shortage & split fulfilment — future phases

**Status:** living roadmap (PR1–PR3 shipped; items below are **intentionally deferred**).

**Related docs:**

- [pharmacy-shortage-communication.md](./pharmacy-shortage-communication.md) — PR1–PR3 architecture (shipped)
- [pharmacy-fulfilment-uat-checklist.md](../uat/pharmacy-fulfilment-uat-checklist.md) — UAT gaps vs built features

---

## Current architecture (PR1–PR3) — deliberate constraints

Mediloop-only pharmacies, internal tenant-to-tenant workflows, same security / audit / compliance model:

```text
Source pharmacy shortage → patient choice → nearby lookup (Mediloop only)
  → patient selects candidate (intent only)
  → patient explicitly confirms transfer (remaining items only)
  → target pharmacy inbox (shortage_transfer) + accept/reject
  → target prepares transferred lines separately
```

**Why this is safer for now:** no cross-boundary data sharing without explicit patient confirmation; no external trust boundaries; no prescription alteration; auditable tenant isolation.

---

## Shipped vs deferred (PR1–PR3)

| PR | Shipped | Still deferred (see sections below) |
|----|---------|-------------------------------------|
| **PR1** | Shortage notifications, patient choices, in-app notify, audit | Nearby finder, transfer, cross-pharmacy notify, SMS/email provider |
| **PR2** | Consent-gated nearby stock finder, candidate intent, Mediloop-only search | Transfer, candidate pharmacy notify, external pharmacies, stock reservation |
| **PR3** | Patient-confirmed transfer, target queue, accept/reject, filtered inbox items | Payment split/refund, auto reservation, delivery orchestration, external pharmacies |

---

## PR1 — deferred items

| Item | Notes |
|------|--------|
| Nearby pharmacy stock finder | **Shipped in PR2** |
| Automatic second-pharmacy routing / split fulfilment | Partial intent in basket; full routing in PR3+ |
| Notifying other pharmacies | **Shipped in PR3** (after patient confirm only) |
| SMS/email provider for shortage | Uses existing in-app/push queue only |
| Prescription or doctor content modification | Fulfilment communication only — never alter Rx |
| Pharmacist cancel notification (`status=cancelled`) | Schema reserved; UI/API not built |
| Draft shortage notifications (`status=draft`) | Schema reserved; PR1 creates `sent` directly |

---

## PR2 — deferred items

| Item | Notes |
|------|--------|
| Transfer of prescription / remaining items | **Shipped in PR3** |
| Notify candidate pharmacy on selection | Intent only until patient confirms (PR3) |
| Non-Mediloop pharmacies in automated matching | External suggestions only (e.g. “Call to check”) — see **External pharmacy APIs** |
| Real-time stock reservation at lookup/selection | **High priority future** — see **Stock reservation** |
| Cross-pharmacy prescription/order data sharing before patient confirm | Blocked by design |
| Wholesaler / national network stock aggregation | External integration phase |

---

## PR3 — deferred items

| Item | Priority | Notes |
|------|----------|--------|
| **Automatic stock reservation at target pharmacy** | **High** | Without reservation, stock can disappear between lookup → selection → transfer acceptance. Critical for real-world reliability. |
| Multi-pharmacy **payment split / refund** | High | Original pharmacy payment unchanged; target order is separate. No automatic refund of unavailable lines at source. |
| **Delivery orchestration across multiple pharmacies** | Medium | Single-pharmacy delivery model today; split fulfilment may need multi-package / multi-courier coordination. |
| **Doctor re-approval** | Policy-dependent | Not required now; may be required if regulation/policy mandates re-authorization for split fulfilment or external pharmacy. |
| Non-Mediloop pharmacy transfer | Medium | See **External pharmacy APIs** |
| Automatic transfer without patient confirmation | — | **Never** — explicit confirm is a compliance requirement |
| Automatic nearby pharmacy notification before confirmation | — | **Never** — minimum necessary sharing |
| Source pharmacy UI for transfer status on preparation page | Low | API exists (`GET …/transfer-requests`); dashboard badge optional |
| Complex payment exclusion of transferred lines at source | Medium | Ideal if unavailable transferred lines excluded from final charge; safe only if existing payment logic supports it |

### Outbox / notifications not in PR3

- Source pharmacy push on every transfer state change (informational topic on confirm only)
- SMS/email to patient on accept/reject (in-app via existing handler)

---

## External pharmacy APIs (future integrations)

**Definition:** integrations with pharmacies **not operationally inside Mediloop** — different security boundary, no shared tenant model, partner-specific contracts.

**Not in scope for PR1–PR3.** Current flow is Mediloop pharmacy tenants only.

### Example integration targets

| Category | Examples |
|----------|----------|
| Pharmacy software vendors | Partner PMS / dispensing systems exposing stock or reservation APIs |
| National pharmacy networks | Chain or regional networks with inventory feeds |
| Stock aggregation providers | Third-party availability indexes |
| Wholesaler APIs | Real-time wholesaler availability (may overlap procurement) |
| Marketplace partners | Partner catalogues with fulfilment handoff |
| Pharmacy chains | Central inventory for branch networks |
| Public medication availability services | National/regional public stock indicators |

### Example partner capabilities

- Non-Mediloop pharmacy exposes **stock lookup API**
- Chain network exposes **branch inventory**
- Wholesaler exposes **real-time availability**
- Partner system exposes **reservation / hold API**
- External system accepts **fulfilment request webhook**

### Target future flow (illustrative)

```text
Patient requests other pharmacy
  → Mediloop checks:
       1. Mediloop pharmacy tenants (internal — shipped PR2/PR3)
       2. External integrated pharmacies (future adapter layer)
  → patient selects pharmacy (internal or external)
  → stock reserved (internal reservation or external API hold)  ← critical gap today
  → fulfilment request to target (internal inbox or external API)
```

**Design implications for later:**

- Adapter layer per partner (auth, rate limits, idempotency)
- Patient consent + minimum necessary data **before** any external share
- Separate audit trail for external calls (request/response correlation IDs)
- Fallback UX when external API unavailable (do not block Mediloop-only path)
- No clinical modification of prescription — routing only

---

## Stock reservation (cross-cutting — high priority)

**Problem:** PR2 lookup and PR3 transfer use **estimated** availability. Between:

1. nearby lookup  
2. patient selects candidate  
3. patient confirms transfer  
4. target pharmacy accepts  

…stock may be sold or allocated elsewhere.

**Future work:**

| Layer | Idea |
|-------|------|
| Internal (Mediloop tenant) | Soft hold / reservation TTL on `pharmacy_stock` or basket hold tied to `transfer_candidate` / `transfer_request` |
| External | Partner reservation API with expiry and release on reject/cancel |
| Patient UX | Show “availability not guaranteed until pharmacy accepts” → upgrade to “reserved until …” when hold exists |

**Related:** automatic restock orchestration (PR4 in original roadmap) may tie supplier PO to shortage line.

---

## Broader fulfilment gaps (pre-PR1 / parallel tracks)

These are **not** part of PR1–PR3 but often appear in the same UAT sessions:

| ID | Gap | Doc / track |
|----|-----|-------------|
| G1 | One accepting pharmacy per prescription (`409 already_accepted_elsewhere`) | Core routing — by design |
| A3.5 | Basket `transfer_remaining_to_other_pharmacy` does not auto-open patient re-route UI | Choice on basket; patient path via shortage notification |
| A2.7 | Pharmacist prep screen does not show other pharmacies’ stock | Source pharmacy sees own stock only |
| A4.5 | Patient payment on dashboard | Website `/my-prescription-orders` only |
| G6 | B2B supplier order payment / invoicing | Procurement track |
| D4 | Patient buys Rx via public `/products` checkout | Marketplace vs Rx order path |

---

## Suggested future PR sequence (indicative)

| Phase | Focus |
|-------|--------|
| **PR4** | Target pharmacy payment completion for transferred items; optional source-line payment exclusion; multi-supplier restock orchestration for source pharmacy |
| **PR5** | Internal stock reservation (candidate + transfer TTL holds) |
| **PR6** | Delivery orchestration for split fulfilment (multi-package, patient-visible status) |
| **PR7+** | External pharmacy adapter framework + first partner integration |
| **Policy** | Doctor re-approval workflow if required by jurisdiction |

Sequence is **not fixed** — reservation (PR5) may move earlier if product prioritizes reliability over payment polish.

---

## Compliance reminders (carry forward)

- Explicit **patient confirmation** before any cross-tenant or external share
- **Minimum necessary** prescription item data
- **Only selected target** receives data (one pharmacy at a time)
- **Audit trail** for lookup, selection, confirm, accept/reject, external API calls
- **No prescription alteration** — fulfilment routing only
- **Mediloop-first** until external adapters are formally governed

---

## Changelog

| Date | Change |
|------|--------|
| 2026-05-28 | Initial consolidation after PR3 merge; external pharmacy API definition; stock reservation emphasis |
