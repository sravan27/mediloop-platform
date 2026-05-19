# Medication Intelligence & National Databank Integration Layer

| Field | Value |
|-------|--------|
| **Status** | Phase 1 complete; Phase 2 ADRs accepted |
| **Scope** | Import, normalization, catalog, FHIR Medication mirror, domain consumption |
| **Out of scope** | VIDAL API, live BDPM/EMA/CNS network, CPAM/CNS/DSP Rx APIs, AI recommendations, reimbursement engine |

---

## 1. Purpose

Mediloop needs a **single internal medication intelligence layer** that:

1. Ingests trusted **national / EU reference datasets** (BDPM, EMA, Luxembourg CNS references).
2. Normalizes them into an **operational catalog** used by prescriptions, pharmacy stock, B2B supplier matching, recurring refill math, and (later) adherence + AI.
3. Optionally mirrors catalog entries to **FHIR Medication** on HAPI — without replacing HAPI or national gateways.

**Core principle:**

```text
External datasets
  → Mediloop Medication Service (import + normalization + matching)
  → medication_catalog (+ source provenance tables)
  → optional FHIR Medication mirror
  → operational domains (prescriptions, pharmacy, supplier, refill, adherence, AI)
```

Public marketplace products, pharmacy stock quantities, and supplier SKUs remain **downstream consumers** — never upstream sources of clinical truth.

---

## 2. Relationship to existing code

| Asset | Role today | Phase 1 change |
|-------|------------|----------------|
| `medication_catalog` (migration 058) | Operational lookup table; manual seed | **Extended** columns + import provenance |
| `MedicationLookupAdapter` / `InternalCatalogAdapter` | Prescription search | Unchanged default; import writes same table |
| `prescription_items` | `medication_code` + `medication_code_system` | Unchanged — still MedicationRequest domain |
| `fhirMirrorHandler` | MedicationRequest mirror | Unchanged |
| Marketplace `productGuards` | Blocks Rx checkout | Backend `medicationComplianceGuards` aligns rules |
| [marketplace-architecture.md](../ecommerce/marketplace-architecture.md) | FHIR layering | Canonical product doc |

---

## 3. Data model decision

### 3.1 Keep `medication_catalog` as operational truth

**Decision:** Extend `medication_catalog` rather than replace it. Prescription items, stock, and supplier links already assume `(code, code_system)` uniqueness.

**Add** (migration 097):

- Provenance: `source_system`, `source_identifier`, `import_batch_id`
- Display: `normalized_display_name`, `brand_name`, `generic_name`, `language`
- Clinical flags: `prescription_required`, `marketing_authorization_status`
- Packaging: `package_unit_count`, `package_unit_type` (complement `box_size` / `unit`)
- Reference: `atc_code`, `ema_product_number`
- Last import: link to batch

### 3.2 New tables (provenance & idempotency)

| Table | Purpose |
|-------|---------|
| `medication_import_batches` | One row per import run (source, version, dry_run, stats) |
| `medication_source_records` | Per-source-row audit: raw hash, normalized JSON, apply status |

### 3.3 Deferred tables (Phase 2+)

Documented for future RFC; **not** in migration 097:

- `medication_active_substances` — many-to-many when composition search is needed
- `medication_packaging` — multiple SKUs per CIS
- `medication_substitution_groups` — today `generic_group_code` on catalog suffices
- `medication_classifications` — ATC hierarchy table when UI needs tree navigation
- `medication_regulatory_flags` — split when flags exceed JSONB metadata

---

## 4. Normalized record shape

Import adapters emit `NormalizedMedicationRecord` (TypeScript) — see `backend/modules/medication/types/normalizedMedication.ts`.

Maps 1:1 to catalog columns + metadata for source-specific fields.

---

## 5. Import adapter architecture

```mermaid
flowchart TB
  subgraph sources [Data sources - fixtures in Phase 1]
    BDPM[BdpmMedicationAdapter]
    EMA[EmaMedicationAdapter]
    LU[LuxembourgMedicationReferenceAdapter]
    VIDAL[VidalMedicationEnrichmentAdapter - disabled]
  end

  subgraph core [Mediloop Medication Service]
    IMP[MedicationImportService]
    NORM[Normalization helpers]
    MATCH[Matching helpers]
  end

  subgraph storage [Postgres]
    BATCH[medication_import_batches]
    SRC[medication_source_records]
    CAT[medication_catalog]
  end

  BDPM --> IMP
  EMA --> IMP
  LU --> IMP
  IMP --> NORM
  IMP --> SRC
  IMP --> CAT
  IMP --> BATCH
```

**Interface:** `MedicationDataSourceAdapter` — `parseFixtures()`, `sourceSystem`, `defaultSourceVersion()`.

**Not** the same as `MedicationLookupAdapter` (read path for prescribing UI). Import adapters are **write** path only.

---

## 6. Import job design

| Mode | Behaviour |
|------|-----------|
| **Dry-run** | Parse + normalize + conflict report; no catalog writes |
| **Apply** | Upsert catalog + write `medication_source_records` |
| **Idempotent** | `content_hash` per source row; skip if unchanged |
| **Versioning** | `medication_import_batches.source_version` (file date, release id) |

**Conflict detection:**

- Same `(code, code_system)` with different hash → `conflict` status; report for review
- Stricter fields (`is_controlled`) never auto-downgraded

**Rollback:**

- Phase 1: manual — deactivate batch via `is_active = false` on affected catalog rows tagged with `import_batch_id`
- Phase 2: snapshot table or transactional batch revert

**Audit:**

- Batch stats JSON: `{ inserted, updated, skipped, conflicts, errors }`
- No PHI in import payloads

**Scheduling:** Out of scope — ops CLI / Deno script only.

---

## 7. Normalization & matching services

| Function | Use case |
|----------|----------|
| `normalizeMedicationName()` | Search, dedup |
| `normalizeStrength()` | Display + matching |
| `normalizeDosageForm()` | Form equivalence |
| `matchMedicationReference()` | Prescription item → catalog |
| `findGenericAlternatives()` | Pharmacy substitution |
| `resolvePackageSizeForRefillCalculation()` | Recurring depletion (`box_size`, `package_unit_count`) |

Implemented in `backend/modules/medication/services/`.

---

## 8. Domain consumption

| Domain | How catalog is used |
|--------|---------------------|
| **Prescriptions** | `defaultMedicationAdapter.search` / `findByCode`; flags drive secure flow |
| **Pharmacy stock** | `medication_code` + `generic_group_code` for alternatives |
| **Refill / adherence** | `box_size`, frequency, units for depletion |
| **B2B supplier** | Optional `medication_catalog_id` on products — match via codes |
| **Marketplace** | Enrichment only; `prescription_required` guards block direct sale |
| **FHIR** | `Medication` mirror from catalog row |
| **AI (future)** | Reference metadata only — not diagnostic authority |

---

## 9. FHIR alignment

| Mediloop | FHIR R4 |
|----------|---------|
| `medication_catalog` row | **Medication** (mirror) |
| `prescription_items` | **MedicationRequest** (existing) |
| Pharmacy dispense | **MedicationDispense** (existing) |
| Patient-reported (future) | **MedicationStatement** |
| Allergies (future) | **AllergyIntolerance** |

Mapper: `backend/modules/medication/fhir/medication.mapper.ts`.

HAPI remains the **interoperability bus** — not BDPM, not CNS.

Link table: extend `fhir_resource_links` pattern (`aggregate_type = medication_catalog`).

---

## 10. Compliance & safety rules

| Rule | Enforcement |
|------|-------------|
| Marketplace must not sell `prescription_required` products directly | `medicationComplianceGuards` + existing `productGuards.ts` |
| `requires_secure_flow` / secured catalog flag → secured prescription workflow | Prescription validation + UI |
| Controlled substances → stricter expiry / refill (see secured refill RFC) | Policy services |
| Reimbursement fields informational | UI disclaimer; no auto-claim |
| AI uses catalog as reference, not diagnosis | Documented; no AI module in Phase 1 |
| Allergies before interaction / VIDAL | Future gate |

---

## 11. Module layout

```text
backend/modules/medication/
  types/           # NormalizedMedicationRecord, import types
  adapters/        # MedicationDataSourceAdapter + BDPM/EMA/LU/VIDAL
  services/        # import, normalization, matching, compliance
  fhir/            # medication.mapper.ts
  fixtures/        # bdpm-sample.json, ema-sample.json
  repositories/    # batch + source record persistence
```

Prescription module keeps `MedicationLookupAdapter` for backward compatibility; medication module owns import.

---

## 12. Risks & open questions

| ID | Risk / question |
|----|-----------------|
| M-01 | Catalog bloat — full BDPM CIP set size vs indexed search |
| M-02 | Multi-country prescribers — which catalog row wins |
| M-03 | Free-text prescription items without catalog match |
| M-04 | Stale reimbursement data liability |
| M-05 | FHIR Medication versioning on catalog update |

---

## 13. Phase 1 checklist

- [x] Architecture documentation (this file + [medication-data-sources.md](./medication-data-sources.md))
- [x] Schema proposal (migration 097)
- [x] Adapter interfaces + fixture import
- [x] Import service (dry-run / apply, idempotent hash)
- [x] Normalization + matching helpers
- [x] Compliance guards
- [x] FHIR Medication mapper
- [x] Unit tests
- [x] Phase 2 ADRs — [008 FHIR Medication mirror](./adr/008-fhir-medication-mirror.md), [009 BDPM file pipeline](./adr/009-bdpm-file-pipeline.md), [010 implementation plan](./adr/010-medication-intelligence-phase2-implementation-plan.md)
- [ ] BDPM manual flat-file import (Phase 2 — PR 1)
- [ ] FHIR Medication outbox handler (Phase 2 — PR 3)
- [ ] Dashboard import admin UI (Phase 3+)

---

## 14. Phase 2 ADRs

| ADR | Topic |
|-----|--------|
| [008](./adr/008-fhir-medication-mirror.md) | FHIR Medication mirror — outbox, idempotency, POST/PUT, retries |
| [009](./adr/009-bdpm-file-pipeline.md) | Real BDPM files — manual import, versioning, conflicts, rollback |
| [010](./adr/010-medication-intelligence-phase2-implementation-plan.md) | PR breakdown and test matrix |

---

## 15. References

- `backend/migrations/migration_058_medication_catalog.sql`
- `backend/modules/prescriptions/medication/medicationLookupAdapter.ts`
- `docs/ecommerce/marketplace-architecture.md`
- `docs/architecture/rfc-luxembourg-cns-dsp-interoperability.md`
