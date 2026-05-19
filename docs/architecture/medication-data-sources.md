# Medication Data Sources

**Status:** Architecture / foundation (Phase 1)  
**Companion:** [medication-intelligence-layer.md](./medication-intelligence-layer.md)

This document describes **external** medication datasets Mediloop may import, how they map to the internal catalog, and what is explicitly **out of scope** for Phase 1.

---

## Source overview

| Source | `source_system` | Primary identifiers | Jurisdiction | Phase 1 |
|--------|-----------------|---------------------|--------------|---------|
| **BDPM** (Base de Données Publique des Médicaments) | `BDPM` | CIS, CIP/CIP13, ATC, UCD | France | Fixture import only |
| **EMA** (EU medicines database) | `EMA` | EMA product number, EU number | EU-wide | Fixture import only |
| **CNS Luxembourg** (reference / reimbursement) | `CNS_LU` | National / LU codes (`LU_NATIONAL`) | Luxembourg | Adapter stub; no live fetch |
| **VIDAL** | `VIDAL` | VIDAL product id | FR (+ LU enrichment) | **Placeholder only — no API** |
| **INTERNAL** | `INTERNAL` | `internal` code system | Any | Manual / ops seed |

Marketplace SKUs, B2B supplier products, and pharmacy stock rows are **never** authoritative medication sources.

---

## France — BDPM

### What BDPM provides (research)

- Public open data on authorized medicines: presentations (CIP), specialties (CIS), compositions, ATC, reimbursement hints, regulatory status.
- Typical files: `CIS_bdpm.txt`, `CIS_CIP_bdpm.txt`, `CIS_COMPO_bdpm.txt`, etc. (ANSM open data).

### Import strategy (planned)

1. **Download** official flat files to secure object storage (not from app servers in prod without review).
2. **Parse** via `BdpmMedicationAdapter` into `NormalizedMedicationRecord`.
3. **Hash** each source row (`content_hash`) for idempotent upsert.
4. **Merge** into `medication_catalog` with `code_system` ∈ (`CIS`, `CIP13`, `ATC`, `UCD`) and `source_system = BDPM`.
5. **Version** each run in `medication_import_batches.source_version` (file date or ANSM release id).

### Normalization notes

- One CIS may map to many CIP13 (pack sizes) → multiple catalog rows, shared `generic_group_code` / CIS-level grouping in metadata.
- `prescription_required` derived from legal status fields (research per column mapping).
- `requires_secure_flow` / `is_controlled` from BDPM sécurité sanitaire flags — cross-check with Mediloop secured prescription rules.

### Risks / open questions

| ID | Question |
|----|----------|
| BDPM-01 | Which BDPM file set is minimal for prescribing UX (CIS only vs all CIP)? |
| BDPM-02 | Update cadence — daily delta vs full refresh? |
| BDPM-03 | License/redistribution for hosted copies |

---

## EU — EMA

### What EMA provides

- Centralised and decentralised product data: substance, form, strength, MAH, status.

### Import strategy (planned)

1. **EMA medicines output** (JSON/CSV per EMA download portal) → `EmaMedicationAdapter`.
2. Catalog rows use `code_system` placeholder strategy: store EMA id in `source_identifier`, display code in `metadata.emaProductNumber`.
3. **Country** often `EU_OTHER` or linked FR/LU presentations via crosswalk (future).

### Normalization notes

- EMA rows may **enrich** FR BDPM entries (substance synonyms, MA status) rather than replace CIP-level dispensing codes.
- `marketing_authorization_status` mapped from EMA lifecycle.

### Open questions

| ID | Question |
|----|----------|
| EMA-01 | Crosswalk EMA ↔ CIS for combined display |
| EMA-02 | Language coverage (EN vs FR labels for LU) |

---

## Luxembourg — CNS reference

### What we need (research)

- National medicine identifiers used in LU prescribing / reimbursement (if distinct from FR CIP).
- Reimbursement codes and rates (**informational** until official API confirmed).

### Import strategy (planned)

1. `LuxembourgMedicationReferenceAdapter` — stub returns `unavailable` until public machine-readable source identified.
2. Rows use `code_system = LU_NATIONAL`, `source_system = CNS_LU`, `country_code = LU`.
3. Align with [RFC Luxembourg CNS/DSP](./rfc-luxembourg-cns-dsp-interoperability.md) — medication reference is **not** e-prescription submission.

### Open questions

| ID | Question |
|----|----------|
| LU-01 | Published open dataset vs CNS partner API |
| LU-02 | FR CIP reuse rate in Luxembourg pharmacies |

---

## VIDAL — future enrichment (not Phase 1)

### Role

- Clinical enrichment: interactions, contraindications, patient leaflets, advanced search.
- **Must not** become the primary catalog key — BDPM/CIS/CIP remain dispensing truth in France.

### Placeholder adapter

`VidalMedicationEnrichmentAdapter`:

- `isEnabled()` → always false in Phase 1.
- `enrich(catalogId)` → returns `{ status: "unavailable" }`.

### Preconditions before integration

- Commercial license, API terms, data residency.
- AllergyIntolerance + MedicationStatement context in FHIR.
- No AI auto-prescribing from VIDAL snippets.

---

## Source precedence (merge rules)

When the same `(code, code_system)` is imported from multiple sources:

1. **Higher trust for dispensing:** BDPM > CNS_LU > EMA > INTERNAL manual.
2. **Never overwrite** `is_controlled` / `requires_secure_flow` downward without manual review flag.
3. **Reimbursement fields** — source-specific; store provenance in `medication_source_records`.

---

## Compliance boundaries (all sources)

- Reimbursement rates in catalog are **informational** until tied to an official payer API.
- Import audit rows retained for traceability (`medication_import_batches`, `medication_source_records`).
- No patient PHI in source payloads stored long-term — product data only.

---

## Phase 1 implementation status

| Capability | Status |
|------------|--------|
| Architecture docs | This file + companion |
| Adapter interfaces | Code — fixture only |
| Live BDPM/EMA/CNS network | **Out of scope** |
| VIDAL API | **Out of scope** |
| Scheduler / cron | **Out of scope** |
| Phase 2 ADRs | [009 BDPM file pipeline](./adr/009-bdpm-file-pipeline.md) |

## Phase 2 — BDPM flat-file CLI

Manual import from an ANSM directory on disk (no network from the app):

```bash
# Parse only (no database)
deno run --allow-read --allow-env backend/scripts/import-medication-fixtures.ts -- \
  --source=BDPM --file-dir=/data/bdpm/2026-05-15 --parse-only

# Dry-run (read-only DB checks; no batch or catalog writes)
deno run --allow-env --allow-read --allow-net backend/scripts/import-medication-fixtures.ts -- \
  --source=BDPM --file-dir=/data/bdpm/2026-05-15 --source-version=bdpm-2026-05-15 --dry-run

# Apply (requires migration_097)
deno run --allow-env --allow-read --allow-net backend/scripts/import-medication-fixtures.ts -- \
  --source=BDPM --file-dir=/data/bdpm/2026-05-15 --source-version=bdpm-2026-05-15 --apply
```

**Minimal files:** `CIS_CIP_bdpm.txt` (required), `CIS_COMPO_bdpm.txt`, `CIS_ATC_bdpm.txt`, optional `CIS_bdpm.txt`.

Golden samples: `backend/modules/medication/fixtures/bdpm-flat-minimal/`.
