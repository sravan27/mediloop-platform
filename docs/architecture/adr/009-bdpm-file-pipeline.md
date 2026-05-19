# ADR-009: BDPM file import pipeline (Medication Intelligence Phase 2)

| Field | Value |
|-------|--------|
| **Status** | Accepted (planning) |
| **Date** | 2026-05-19 |
| **Deciders** | Medication Intelligence / Platform |
| **Depends on** | Phase 1 import service, `migration_097`, fixture CLI |
| **Companion** | [008-fhir-medication-mirror.md](./008-fhir-medication-mirror.md), [medication-data-sources.md](../medication-data-sources.md) |

---

## Context

Phase 1 proved import mechanics with JSON fixtures (`bdpm-sample.json`, CLI dry-run/apply). Phase 2 must support **real ANSM BDPM flat files** supplied manually by ops—**no** automated download from application servers, **no** production cron, **no** VIDAL.

Prescription and pharmacy workflows stay unchanged; only the **write path** into `medication_catalog` expands.

---

## Decision summary

| Topic | Decision |
|-------|----------|
| Delivery | Ops places official `.txt` files on disk (or mounted volume) |
| Entry | Extend CLI: `--source=BDPM --file-dir=<path>` (and optional `--file-set=minimal\|full`) |
| Parsing | New `BdpmFlatFileParser` → `NormalizedMedicationRecord[]` consumed by existing `MedicationImportService` |
| Versioning | `source_version` = `bdpm-YYYY-MM-DD` from file metadata or directory manifest |
| Conflicts | Same as Phase 1: hash + `(code, code_system)` rules |
| Rollback | Batch-scoped deactivation + audit; no automatic DELETE |
| Scheduler | **Deferred** to Phase 3+ |
| Network | **No** live fetch in Phase 2 |

---

## Expected BDPM files

ANSM open data publishes tab-separated UTF-8 files (names may vary slightly by release). Phase 2 targets:

### Minimal set (MVP prescribing + stock codes)

| File (typical name) | Purpose | Catalog grain |
|---------------------|---------|---------------|
| `CIS_bdpm.txt` | Specialties (CIS), status, form, route | 1 row per CIS (`code_system=CIS`) **or** driver for presentations |
| `CIS_CIP_bdpm.txt` | Presentations / packs (CIP13) | 1 row per CIP13 (`code_system=CIP13`) — **recommended primary grain** for dispensing |
| `CIS_COMPO_bdpm.txt` | Composition (substances, strengths) | Merged into catalog `active_substance` / `strength` |
| `CIS_ATC_bdpm.txt` | ATC classification | `atc_code` on catalog row |

### Full set (later tranche, same pipeline)

| File | Purpose |
|------|---------|
| `CIS_GENER_bdpm.txt` | Generic groups → `generic_group_code` |
| `CIS_CPD_bdpm.txt` | Reimbursement / pricing hints → `reimbursement_rate` (informational) |
| `CIS_HAS_SMR_bdpm.txt`, `CIS_HAS_ASMR_bdpm.txt` | HAS opinions → `metadata` only |
| `CIS_MITM_bdpm.txt` | Interactions placeholder → `metadata` (no clinical engine) |
| `CIS_UCD_bdpm.txt` | UCD hospital codes → optional rows `code_system=UCD` |

**Phase 2 implementation order:** `CIS_CIP_bdpm.txt` + `CIS_COMPO_bdpm.txt` + `CIS_ATC_bdpm.txt` (+ join to CIS for status flags). Additional files behind `--file-set=full`.

**Open question BDPM-01 (resolved for Phase 2):** Primary operational grain = **CIP13** (aligns with pharmacy barcodes / FR dispensing). CIS-only rows optional for search grouping.

---

## Import frequency (operational, not automated)

| Environment | Expected cadence | Mechanism |
|-------------|------------------|-----------|
| Dev / test | Ad hoc | Manual copy + CLI |
| Staging | Weekly or on ANSM release | Manual + runbook |
| Production | Weekly–monthly (per pharmacy ops) | **Manual** in Phase 2; scheduler Phase 3 |

ANSM typically refreshes daily; Mediloop does **not** need daily sync until search UX and ops capacity justify it.

---

## Manual file workflow

```mermaid
flowchart LR
  subgraph ops [Ops]
    DL[Download ANSM ZIP from official portal]
    UNZIP[Unzip to dated directory]
  end
  subgraph cli [Mediloop CLI]
    DRY[dry-run]
    APP[apply]
  end
  subgraph db [Postgres]
    BATCH[medication_import_batches]
    SRC[medication_source_records]
    CAT[medication_catalog]
  end
  DL --> UNZIP
  UNZIP --> DRY
  DRY --> APP
  APP --> BATCH
  APP --> SRC
  APP --> CAT
```

### CLI (Phase 2)

```bash
# 1. Validate parse + conflicts (no catalog writes)
deno run --allow-env --allow-read --allow-net \
  backend/scripts/import-medication-fixtures.ts \
  -- --source=BDPM --file-dir=/data/bdpm/2026-05-15 --dry-run

# 2. Apply
deno run --allow-env --allow-read --allow-net \
  backend/scripts/import-medication-fixtures.ts \
  -- --source=BDPM --file-dir=/data/bdpm/2026-05-15 --apply \
  --source-version=bdpm-2026-05-15
```

**Flags:**

| Flag | Meaning |
|------|---------|
| `--file-dir` | Directory containing BDPM `.txt` files |
| `--source-version` | Overrides default; stored on batch row |
| `--file-set=minimal\|full` | Parser profile |
| `--dry-run` / `--apply` | Existing semantics |
| `--fixture-path` | Still supported for samples |

**Adapter change:** `BdpmMedicationAdapter.parseFromDirectory()` calls parser; `parseFromFixtures()` unchanged for tests.

---

## Source versioning

`medication_import_batches.source_version` MUST be stable and human-readable:

- Preferred: `bdpm-YYYY-MM-DD` from directory name or `--source-version`.
- Fallback: max `Date` from file headers if ANSM embeds one.
- Never use only git commit hash (ops-unfriendly).

All `medication_source_records` for the run reference the batch id. Catalog rows set `import_batch_id` to latest successful apply.

**Re-import same version:** Idempotent skip when `content_hash` unchanged.

**Re-import new version:** Changed hashes upsert catalog; unchanged rows skipped.

---

## Conflict handling

Unchanged from Phase 1 (`MedicationImportService`):

| Condition | `apply_status` | Catalog effect |
|-----------|----------------|----------------|
| Same `(source_system, source_identifier)` + same hash | `skipped` | None |
| Same `(code, code_system)`, different hash | `conflict` | **No** auto-overwrite if `contentHashHint` on catalog disagrees |
| New code | `applied` | Insert |

**Safety rules (retained):**

- `is_controlled` / `requires_secure_flow`: never lowered via import (`GREATEST` in SQL).
- `prescription_required`: never lowered.

**Conflict resolution (ops):**

1. Inspect batch report JSON + `medication_source_records` where `apply_status = conflict`.
2. Fix mapping bug or accept national data → manual SQL or future `import-medication-resolve-conflict.ts` (optional Phase 2.1).
3. Re-run apply.

---

## Rollback strategy

Phase 2 does **not** delete catalog rows or FHIR resources.

**Batch rollback procedure:**

1. Identify `import_batch_id` from report.
2. `UPDATE medication_catalog SET is_active = false WHERE import_batch_id = $batch` (and optionally clear `import_batch_id`).
3. Emit `medication.catalog.deactivated` per row **or** run FHIR backfill deactivation job (if mirror enabled).
4. Mark batch `status = cancelled` with note in `error_summary`.

**Forward fix:** Re-apply a corrected file set under a new `source_version`.

**No snapshot table** in Phase 2; row-level history lives in `medication_source_records`.

---

## Import reports

### CLI stdout (existing + extensions)

```json
{
  "batchId": "uuid",
  "sourceSystem": "BDPM",
  "sourceVersion": "bdpm-2026-05-15",
  "dryRun": false,
  "stats": { "parsed", "inserted", "updated", "skipped", "conflicts", "errors" },
  "conflictSourceIdentifiers": ["cip-…"],
  "errorMessages": [],
  "filesProcessed": ["CIS_CIP_bdpm.txt", "CIS_COMPO_bdpm.txt"]
}
```

### Persistent audit

| Store | Content |
|-------|---------|
| `medication_import_batches` | Run metadata, `stats` JSONB, `status`, timestamps |
| `medication_source_records` | Per-row hash, normalized JSON, `apply_status`, `medication_catalog_id` |
| Application logs | Parser warnings (malformed lines skipped) |

**Optional Phase 2.1:** Write report artifact to `storage/imports/{batchId}.json` (local path only).

---

## Parser design notes

- **Encoding:** UTF-8; reject or strip BOM.
- **Delimiter:** Tab per ANSM spec; validate column counts per file type.
- **Malformed lines:** Count in `stats.errors` or `stats.skipped` with line number in `errorMessages` (cap 50).
- **Performance:** Stream large files; batch DB writes inside existing transaction per import run (may need chunking if >100k rows—Phase 2.1).
- **No PHI:** Product reference data only.

---

## Production scheduler (explicitly deferred)

Phase 3+ may add:

- Secure object storage drop zone (S3/R2)
- Deno cron / worker with `MEDICATION_IMPORT_BDPM_SCHEDULED=1`
- Alerting on batch `failed` / high `conflicts`

**Not in Phase 2** per product constraints.

---

## Non-goals

- Automated ANSM download from app servers
- VIDAL merge
- CNS Luxembourg live feed
- Dashboard admin UI (optional later)
- Marketplace / supplier SKU import

---

## Consequences

| Benefit | Cost |
|---------|------|
| Ops-controlled, auditable national data | Manual steps until scheduler |
| Reuses Phase 1 idempotency | Large CIP files need streaming/chunking eventually |
| Same conflict semantics as fixtures | Column mapping maintenance when ANSM changes layout |

---

## References

- [ANSM — Base de données publique des médicaments](https://base-donnees-publique.medicaments.gouv.fr/) (human portal; files via open data)
- `backend/modules/medication/adapters/bdpmMedicationAdapter.ts`
- `backend/modules/medication/services/medicationImportService.ts`
- `backend/scripts/import-medication-fixtures.ts`
