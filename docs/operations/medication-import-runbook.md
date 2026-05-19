# Medication import — operational runbook

Operator guide for **Medication Intelligence Phase 2**: national catalog import (BDPM flat files), superadmin reporting, FHIR Medication mirror, and batch rollback. This stack does **not** download live ANSM feeds, run schedulers, or integrate VIDAL.

**Related architecture:** `docs/architecture/medication-intelligence-layer.md`, ADR-008/009/010.

---

## Prerequisites

| Requirement | Notes |
|-------------|--------|
| PostgreSQL | `DATABASE_URL` or `TEST_DATABASE_URL` |
| Migration 097 | `medication_import_batches`, `medication_source_records`, `medication_catalog` extensions |
| Migration 100 | `unaccent` extension for accent-insensitive pharmacy search |
| Superadmin role | Dashboard import reports at `/superadmin/medication-imports` |
| BDPM files (apply) | Manually obtained ANSM flat-file drop on disk — **no live download in platform** |

### Environment target (do not mix databases)

Imports must use the **same PostgreSQL branch as the running API**, or pharmacist search will show no rows while another host has data.

| Target | Typical setup |
|--------|----------------|
| **Local dev API** | Neon `ep-small-base-…` fallback when Vault is unavailable (`deno task start-app`) |
| **TEST branch** | `TEST_DATABASE_URL` in `.env.test` (e.g. `ep-icy-river-…`) — **separate** from local fallback |

- **Local pharmacist smoke tests:** import into the local dev DB the API uses, not TEST, unless the API is intentionally pointed at TEST.
- **CLI aligned with `main.ts`:** `MEDILOOP_IGNORE_TEST_DATABASE_URL=1` before import so scripts skip `TEST_DATABASE_URL`.
- **Before apply:** read import stdout — `Using TEST_DATABASE_URL` vs `Using fallback database URL` — and confirm the **hostname** matches your API.

Full detail, Phase B capped command (`--limit=1500`), encoding (UTF-8 vs Windows-1252), and workflows: **[bdpm-operational-import-test.md](./bdpm-operational-import-test.md)** (sections *Environment target*, *Encoding*).

---

## 1. Apply migration 097

One-time per environment:

```bash
deno run --allow-env --allow-read --allow-net backend/scripts/apply-medication-intelligence-migration.ts
```

Verify:

```bash
deno run --allow-env --allow-read --allow-net backend/scripts/check-medication-intelligence-stack.ts
```

---

## 2. Smoke-check the stack

Automated, non-destructive checks (dry-run import, optional rollback dry-run if an apply batch exists):

```bash
deno run --allow-env --allow-read --allow-net backend/scripts/check-medication-intelligence-stack.ts
```

| Flag | Effect |
|------|--------|
| `--skip-db` | Static + parse-only only (no DB) |
| `--probe-hapi` | GET HAPI `/metadata` when `FHIR_ENABLED=true` |

The smoke script **never** runs `import --apply` or `deactivate --apply`.

---

## 3. Fixture import (dev / CI)

Bundled JSON fixtures — no network, no ANSM directory.

### Parse only (no database)

```bash
deno run --allow-read --allow-env backend/scripts/import-medication-fixtures.ts -- \
  --source=BDPM --parse-only
```

### Dry-run (reads DB for idempotency; **no batch row**, no catalog writes)

```bash
deno run --allow-env --allow-read --allow-net backend/scripts/import-medication-fixtures.ts -- \
  --source=BDPM --dry-run
```

### Apply (writes batch + catalog + outbox events)

```bash
deno run --allow-env --allow-read --allow-net backend/scripts/import-medication-fixtures.ts -- \
  --source=BDPM --apply
```

**Dry-run vs apply**

| Mode | `medication_import_batches` row | Catalog writes | Outbox events |
|------|----------------------------------|----------------|---------------|
| `--parse-only` | No | No | No |
| `--dry-run` (default) | No | No | No |
| `--apply` | Yes | Yes (insert/update) | `medication.catalog.created` / `.updated` on changed rows only |

Unchanged source hashes are **skipped** (no catalog write, no outbox). Changed hashes **update** the catalog safely. **Conflicts** are rare (manual protection or `source_identifier` mismatch) — see [§ Repeated import idempotency](#repeated-import-idempotency).

### Example apply JSON (stdout)

```json
{
  "batchId": "uuid",
  "sourceSystem": "BDPM",
  "sourceVersion": "bdpm-test",
  "dryRun": false,
  "runMode": "apply",
  "stats": {
    "parsed": 2,
    "inserted": 2,
    "updated": 0,
    "skipped": 0,
    "conflicts": 0,
    "errors": 0
  },
  "conflicts": { "count": 0, "sourceIdentifiers": [] },
  "errors": { "count": 0, "messages": [] }
}
```

---

## 4. BDPM flat-file import (production path)

**Operational TEST guide (real ANSM drop, chunking, flags):** [bdpm-operational-import-test.md](./bdpm-operational-import-test.md)

Obtain ANSM BDPM files out of band and point at a directory on the importer host.

```bash
deno run --allow-env --allow-read --allow-net backend/scripts/import-medication-fixtures.ts -- \
  --source=BDPM \
  --file-dir=backend/data/bdpm/2026-05-28 \
  --source-version=bdpm-2026-05-28 \
  --dry-run

deno run --allow-env --allow-read --allow-net backend/scripts/import-medication-fixtures.ts -- \
  --source=BDPM \
  --file-dir=backend/data/bdpm/2026-05-28 \
  --source-version=bdpm-2026-05-28 \
  --apply \
  --disable-outbox \
  --chunk-size=500 \
  --only-active
```

Use a stable `source-version` (directory date or ANSM release id) for audit and operator dashboards.

| Flag | Meaning |
|------|---------|
| `--disable-outbox` / `--skip-fhir` | No outbox rows during bulk load |
| `--chunk-size=500` | Rows per transaction (default 500) |
| `--only-active` | Skip discontinued CIP rows |
| `--limit=N` | Cap rows (smoke tests) |
| `--resume-batch=<uuid>` | Continue a failed apply batch |

---

## 5. Catalog visibility (e-commerce vs pharmacy)

| Audience | Regulated medicines (`prescription_required`, secured, controlled) |
|----------|---------------------------------------------------------------------|
| **Public e-commerce** | **Never shown** — OTC / parapharmacy / wellness only |
| **Pharmacy dashboard** | **Visible** — `GET /api/pharmacy/medication-catalog` (pharmacist / pharmacy_owner) |
| **Superadmin** | Import batches only — not patient catalog browse |

Pharmacy UI: `/pharmacy/medication-catalog` (Operations → Medication databank).

---

## 6. Superadmin import dashboard

**URL:** `/superadmin/medication-imports` (dashboard app, **superadmin** JWT only).

| Screen | Purpose |
|--------|---------|
| List | Apply batches only (dry-run CLI runs do not appear) |
| Detail | Stats, files processed, warnings, conflicts, rollback marker |
| Source records | Per-row apply status summaries — **no raw `normalized_record` JSON** |

### Who should have access?

- **Superadmin** platform operators only (catalog national data, conflict resolution, rollback decisions).
- Not doctors, pharmacists, or suppliers — they use the operational catalog via prescriptions/stock, not import tooling.

### Why are raw payloads hidden?

- Reduce leakage of full national source payloads in the browser.
- API rejects `includePayload=true` on source-record endpoints.
- Operators still see **summaries** (code, name, ATC, strength) and conflict messages.

### Why is rollback soft-deactivation only?

- Prescriptions and stock may already reference `medication_catalog` rows by `(code, code_system)`.
- **DELETE** would break FK integrity and historical audit.
- Rollback sets `is_active = false`, `marketing_authorization_status = withdrawn`, and records `stats.rollback` on the batch — rows remain for lookup and FHIR link history.

### Prescriptions referencing inactive catalog rows

Inactive rows stay in the database. Existing `prescription_items` and lookups by code remain valid; new prescribing should prefer active alternatives via your clinical UX (catalog search typically filters `is_active`).

---

## 6. Repeated import idempotency

Repeated BDPM applies are **incremental synchronization**, not blind re-insert. You do **not** need to clear `metadata.lastContentHash` manually after an encoding fix or corrected ANSM drop.

| Incoming row vs database | Decision | Catalog write | Outbox (when enabled) |
|--------------------------|----------|---------------|------------------------|
| New `source_identifier` (no catalog row for code) | **insert** | Yes | `medication.catalog.created` |
| Same `source_identifier`, same `content_hash` as latest applied/skipped source record | **skip** | No | None |
| Same `source_identifier`, new `content_hash`, catalog not manually protected | **update** | Yes (merged metadata) | `medication.catalog.updated` |
| Catalog has `metadata.manualOverride` or `importLocked` | **conflict** | No | None |
| Same `(code, code_system)` but different `source_identifier` | **conflict** | No | None |

**Hash sources**

- **Primary skip key:** latest `medication_source_records.content_hash` for `(source_system, source_identifier)` with `apply_status` in `applied`, `skipped`.
- **Catalog sync key:** if `metadata.lastContentHash` (or `contentHashHint`) already equals the incoming hash and `source_identifier` matches, the row is **skipped** even when source history has a newer stale hash row (common after encoding re-imports).
- Re-imports do **not** require clearing `lastContentHash` manually.

**Protected fields**

- `metadata.manualOverride` / `importLocked` block automated overwrite (conflict).
- `metadata.curatedDisplayName` is preserved across imports when already set.
- Import does **not** DELETE catalog rows when a CIP disappears from ANSM files.

**Removed / deprecated ANSM rows**

- Rows missing from a new file drop are **not** auto-deleted or deactivated.
- Use explicit **batch rollback** (`deactivate-medication-import-batch`) or a future dedicated deactivation workflow — never rely on re-import to purge catalog.

**Typical re-import workflow (e.g. encoding fix)**

1. `--parse-only` on the directory (validate counts / encoding warnings).
2. `--dry-run` with a new `--source-version` (reports `inserted` / `updated` / `skipped` / `conflicts` without writes).
3. `--apply` with `--disable-outbox` for bulk load; omit flag when you want FHIR mirror events per changed row.
4. Second **identical** apply should show `skipped` ≈ row count, `updated` = 0, no new outbox events.

---

## 7. Conflict review flow

1. Run import **apply**; note `conflicts` in CLI JSON or dashboard.
2. Open batch **detail** → **Conflicts** table.
3. Each conflict is one of:
   - **Manual protection** — `metadata.manualOverride` or `importLocked` on the catalog row.
   - **Source identity clash** — existing catalog row for `(code, code_system)` is tied to a different `source_identifier` than the incoming BDPM row.
4. Resolve operationally: clear protection only if automation should resume, or fix catalog/source mapping; do **not** clear `lastContentHash` as a routine step.
5. Conflicts do **not** emit outbox / FHIR events.

---

## 8. Rollback / deactivation

When an **apply** batch is bad, use the rollback CLI (not the dashboard — read-only marker only).

### Preview (default)

```bash
deno run --allow-env --allow-read --allow-net backend/scripts/deactivate-medication-import-batch.ts -- \
  --batch-id=<uuid> \
  --reason="incorrect ANSM drop 2026-05-15"
```

### Apply deactivation

```bash
deno run --allow-env --allow-read --allow-net backend/scripts/deactivate-medication-import-batch.ts -- \
  --batch-id=<uuid> \
  --reason="incorrect ANSM drop 2026-05-15" \
  --apply
```

### Optional FHIR mirror events

Requires `FHIR_ENABLED=true`, `MEDICATION_FHIR_MIRROR_ENABLED=true`, and explicit flag:

```bash
  --apply --emit-fhir-events=true
```

### Example rollback JSON (stdout)

```json
{
  "batchId": "uuid",
  "dryRun": true,
  "apply": false,
  "reason": "incorrect ANSM drop",
  "affectedCatalogCount": 42,
  "affectedSourceRecordCount": 42,
  "affectedCodes": [{ "code": "3400930000000", "codeSystem": "CIP13", "name": "..." }],
  "fhirEventsEmitted": 0,
  "warnings": [],
  "errors": []
}
```

**Safety:** non-empty `--reason`, rejects missing/dry-run batches and batches with no inserts/updates. Does not delete rows or `fhir_resource_links`.

---

## 8. FHIR Medication mirror

| Variable | Default | Meaning |
|----------|---------|---------|
| `FHIR_ENABLED` | off | Master FHIR integration |
| `MEDICATION_FHIR_MIRROR_ENABLED` | off | Catalog → HAPI `Medication` outbox handler |
| `HAPI_FHIR_BASE_URL` | `http://localhost:8080/fhir` | HAPI base |

Mirror is active only when **both** `FHIR_ENABLED` and `MEDICATION_FHIR_MIRROR_ENABLED` are `true`.

**Recommendation:** Keep `MEDICATION_FHIR_MIRROR_ENABLED=false` during **large bulk BDPM applies** unless you intentionally want one outbox event per changed row. Enable after bulk load, or run a controlled backfill.

Events:

| Import apply | Outbox |
|--------------|--------|
| Insert | `medication.catalog.created` |
| Update | `medication.catalog.updated` |
| Rollback `--apply --emit-fhir-events=true` | `medication.catalog.deactivated` |

Handler: POST/PUT via `fhir_resource_links` (`medication_catalog` → `Medication`). Prescription **MedicationRequest** / **MedicationDispense** mirrors are unchanged.

---

## 10. Troubleshooting

| Symptom | Check |
|---------|--------|
| Schema error on import | Run migration 097; run stack smoke script |
| Dry-run listed in dashboard | Only **apply** creates batch rows — expected |
| No FHIR Medication updates | Both FHIR flags; outbox worker running; event type in dead-letter table |
| Conflicts spike | Manual override rows, or `source_identifier` clash — not routine hash drift |
| Re-import shows 1000+ conflicts after encoding fix | Old build treated hash hint as conflict; upgrade idempotency policy and re-apply (no `lastContentHash` cleanup) |
| Rollback rejected | Batch must be apply with inserted/updated > 0; not `running` |
| Vault warnings in CLI | Set `VAULT_TOKEN` or rely on `.env` `DATABASE_URL` |

---

## 11. Rollback / recovery playbook

| Scenario | Action |
|----------|--------|
| Bad apply batch | `deactivate-medication-import-batch` dry-run → review codes → `--apply` |
| Wrong FHIR state after rollback | Re-enable mirror; events on `--emit-fhir-events=true` or manual HAPI fix |
| Need re-import same version | Fix source data; resolve conflicts; apply again (idempotent skips) |
| Catastrophic catalog corruption | Restore DB backup; do not rely on DELETE in platform tooling |

---

## Command quick reference

```bash
# Migration
deno run --allow-env --allow-read --allow-net backend/scripts/apply-medication-intelligence-migration.ts

# Smoke
deno run --allow-env --allow-read --allow-net backend/scripts/check-medication-intelligence-stack.ts

# Import
deno run --allow-env --allow-read --allow-net backend/scripts/import-medication-fixtures.ts -- --source=BDPM --dry-run
deno run --allow-env --allow-read --allow-net backend/scripts/import-medication-fixtures.ts -- --source=BDPM --apply

# BDPM directory
deno run --allow-env --allow-read --allow-net backend/scripts/import-medication-fixtures.ts -- \
  --source=BDPM --file-dir=/path/to/bdpm --source-version=bdpm-YYYY-MM-DD --apply

# Rollback
deno run --allow-env --allow-read --allow-net backend/scripts/deactivate-medication-import-batch.ts -- \
  --batch-id=<uuid> --reason="..." 

# Rollback apply + FHIR
deno run --allow-env --allow-read --allow-net backend/scripts/deactivate-medication-import-batch.ts -- \
  --batch-id=<uuid> --reason="..." --apply --emit-fhir-events=true
```
