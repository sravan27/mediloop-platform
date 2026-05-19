# Medication Intelligence Phase 2 — implementation plan

| Field | Value |
|-------|--------|
| **Status** | Planning |
| **Date** | 2026-05-19 |
| **ADRs** | [008 FHIR Medication mirror](./008-fhir-medication-mirror.md), [009 BDPM file pipeline](./009-bdpm-file-pipeline.md) |
| **Phase 1 status** | ✅ Fixtures (BDPM + EMA) verified on test Neon |

---

## Phase 2 goals

1. **Manual BDPM flat-file import** (directory on disk, no network).
2. **FHIR Medication mirror** via outbox (optional flag).
3. **Tests** for idempotency, conflicts, FHIR mapping—no prescription workflow changes.

**Explicitly not in Phase 2:** live download, VIDAL, production scheduler, Rx/MedicationRequest changes.

---

## Verified baseline (2026-05-19)

| Check | Result |
|-------|--------|
| BDPM fixtures `--apply` | 3 catalog rows in test Neon |
| EMA fixtures `--apply` | 1 catalog row (`EMEA-H-000123`) |
| Re-apply idempotency | `skipped` = parsed count |
| `migration_097` | Batches + source records tables present |

---

## Work packages (recommended order)

### PR 1 — BDPM flat-file parser + CLI

| Task | Detail |
|------|--------|
| `BdpmFlatFileParser` | Parse `CIS_CIP_bdpm.txt`, `CIS_COMPO_bdpm.txt`, `CIS_ATC_bdpm.txt` (minimal set) |
| `BdpmMedicationAdapter.parseFromDirectory()` | Wire parser; derive `source_version` from flag or dir name |
| CLI | `--file-dir`, `--source-version`, `--file-set=minimal` |
| Tests | Golden-file samples (trimmed 5–10 line excerpts in `fixtures/bdpm/`) |
| Docs | Update [medication-data-sources.md](../medication-data-sources.md) CLI section |

**Acceptance:** `dry-run` on minimal file dir reports parsed > 0, no DB writes; `apply` upserts without duplicate rows on second run.

---

### PR 2 — Import reporting + conflict UX

| Task | Detail |
|------|--------|
| CLI report | `filesProcessed`, clearer conflict summary |
| Repository | Optional query helper `listConflictsForBatch(batchId)` |
| Tests | Conflict when same `(code, code_system)` + different hash; controlled flag not lowered |

**Acceptance:** Forced conflict fixture → `apply_status=conflict`, catalog unchanged, identifier in stdout.

---

### PR 3 — FHIR Medication mirror

| Task | Detail |
|------|--------|
| Types | `medication.catalog.*` events + `medication_catalog` aggregate |
| Import service | `appendEvent` on insert/update/deactivate (apply only) |
| Handler | `createFhirMedicationMirrorHandler()` |
| `main.ts` | Register handler; env `MEDICATION_FHIR_MIRROR_ENABLED` |
| Tests | POST/PUT/idempotency (mirror `fhirMedicationDispenseHandler.test.ts`) |

**Acceptance:** With FHIR test stub, apply emits event → link row created; second apply with hash change → PUT.

**Ops note:** Keep mirror **disabled** during first large BDPM apply; optional backfill script `mirror-medication-catalog-to-fhir.ts` for rows missing links.

---

### PR 4 — Rollback + deactivate (ops)

| Task | Detail |
|------|--------|
| Script | `deactivate-medication-import-batch.ts --batch-id=…` |
| Events | Emit `medication.catalog.deactivated` when mirror enabled |
| Docs | Runbook section in ADR-009 |

---

## Test matrix (must-have)

| Area | Cases |
|------|--------|
| **Idempotency** | Same file twice → all `skipped`; batch rows = 2 |
| **Hash change** | Alter normalized field → `updated`, new `medication_source_records` row |
| **Conflict** | Same code, incompatible hash → `conflict`, no catalog mutation |
| **Safety** | Import cannot set `is_controlled=false` when already true |
| **Parser** | Bad line skipped; valid lines counted |
| **FHIR map** | `toFhirMedication` snapshot tests (identifier, ATC, status, ingredient) |
| **FHIR handler** | No link → POST + save link; link exists → PUT; disabled flag → no HTTP |

Existing: `tests/backend/medication/*` (15 tests) — extend, do not replace.

---

## Environment flags

| Variable | Default | Purpose |
|----------|---------|---------|
| `MEDICATION_IMPORT_BDPM_ENABLED` | `true` | Adapter gate |
| `MEDICATION_FHIR_MIRROR_ENABLED` | `false` | Outbox → HAPI Medication |
| `FHIR_ENABLED` | env-specific | Master FHIR switch (existing) |

---

## Estimated scope

| PR | Rough size |
|----|------------|
| PR1 BDPM files | Medium–large (parser + fixtures) |
| PR2 Reports | Small |
| PR3 FHIR mirror | Medium |
| PR4 Rollback script | Small |

---

## Phase 2 completion criteria

- [ ] Ops can import a real BDPM directory with dry-run + apply
- [ ] Import batch + source record audit complete for file runs
- [ ] FHIR Medication mirror works behind flag in dev/test
- [ ] Test suite covers idempotency, conflicts, mapping
- [ ] No prescription / MedicationRequest code changes
- [ ] Architecture docs linked from [medication-intelligence-layer.md](../medication-intelligence-layer.md)

---

## Phase 3 preview (not scheduled)

- Scheduled import worker + object storage drop zone
- EMA bulk file adapter (not fixture JSON)
- CNS LU reference when source identified
- Dashboard import admin + DLQ viewer
- FHIR backfill job for catalog without links
