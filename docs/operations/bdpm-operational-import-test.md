# BDPM operational import — TEST and local dev

Operator guide for loading a **real ANSM BDPM export** so pharmacists can search the medication databank and link stock operationally.

This is an **operational ingestion pass**, not a new architecture change. Code path: manual files → `BdpmFlatFileParser` → chunked `MedicationImportService` → `medication_catalog`.

**Companion:** [medication-import-runbook.md](./medication-import-runbook.md) (rollback, FHIR, superadmin UI).

---

## Environment target (read first)

Mediloop can point at **more than one Neon database**. Imports must land on the **same branch your running API uses**, or the dashboard will look empty while SQL on another host shows rows.

| Target | Typical host (Neon pooler) | When it is used |
|--------|----------------------------|-----------------|
| **Local dev API** | `ep-small-base-…` (fallback when Vault is unavailable) | `deno task start-app` / `main.ts` without `DATABASE_URL_DEV` from Vault |
| **TEST branch** | `ep-icy-river-…` (from `.env.test`) | CI, explicit TEST scripts, imports **without** `MEDILOOP_IGNORE_TEST_DATABASE_URL` |

**Rules**

1. **Local pharmacist smoke tests** — import into the **local operational dev DB** (today: small-base fallback aligned with `main.ts`), not the TEST branch, unless you intentionally reconfigured the API to use TEST.
2. **`TEST_DATABASE_URL`** (`.env.test`) is a **separate Neon branch**. Do not assume an import hit local dev just because `.env.test` exists.
3. **CLI imports for local dev** — set `MEDILOOP_IGNORE_TEST_DATABASE_URL=1` so the import script follows the same resolution as `main.ts` (ignores `TEST_DATABASE_URL`).
4. **Before every apply** — confirm which DB host will be used (see below). If the host does not match your API, stop and fix env/Vault first.

**Confirm DB host before import**

Watch the first database lines in the import command output:

- `🧪 Using TEST_DATABASE_URL` → TEST branch (`icy-river` in typical setups)
- `🔗 Using development database URL from Vault` → Vault `DATABASE_URL_DEV`
- `🔗 Using fallback database URL from environment` → generic dev fallback (`small-base` in typical setups)

Optional: parse the hostname from your env file (mask credentials):

```powershell
# PowerShell — shows host only, not password
([uri]($env:DATABASE_URL -replace '^postgresql','postgres')).Host
```

With `MEDILOOP_IGNORE_TEST_DATABASE_URL=1`, the import uses the same path as the local API fallback/Vault dev URL, **not** `TEST_DATABASE_URL`.

**Stabilization recommendation (short term)** — Use one operational target for local work (small-base fallback) until Vault and TEST/prod targeting are finalized. Run capped validation imports there before a full national load on TEST.

---

## 1. Which BDPM files you need

### Required (minimal set — supported today)

| File | Role | Approx. size (typical drop) |
|------|------|-----------------------------|
| `CIS_CIP_bdpm.txt` | **Required** — one row per CIP13 pack (catalog grain) | ~5–15 MB |
| `CIS_COMPO_bdpm.txt` | Composition → `active_substance`, `strength` | ~3–8 MB |
| `CIS_ATC_bdpm.txt` | ATC → `atc_code` | ~1–2 MB |
| `CIS_bdpm.txt` | Specialty labels, form, route, status | ~2–4 MB |

### Not required for first TEST load

`CIS_GENER_bdpm.txt`, `CIS_CPD_bdpm.txt`, HAS files, UCD, etc. are **not parsed** in this tranche (`--file-set=full` is documented but not implemented).

### Encoding

ANSM documentation sometimes lists UTF-8; **many official flat-file drops are ISO-8859-1 / Windows-1252** (Latin-1). If you open a `.txt` in an editor configured as UTF-8 and see `comprim` or `comprimИ`, the file is **not** UTF-8.

| Detection | Parser behaviour |
|-----------|------------------|
| Valid UTF-8 bytes | Decode as **UTF-8** (golden test fixtures, some re-exports) |
| Invalid UTF-8 | Decode as **Windows-1252** (typical ANSM download) |
| Override | `BDPM_FILE_ENCODING=utf-8` or `windows-1252` (skip auto-detect) |

- Parser strips BOM and splits on `\t`.
- A warning is logged per file when Latin-1 fallback is used (`fileEncodings` in parse output).
- **Do not** manually re-save files to UTF-8 unless you verify characters; let the importer detect encoding.
- Pharmacy search uses PostgreSQL `unaccent` (migration **100**) so `paracetamol` matches `paracétamol` after accents are stored correctly.

---

## 2. Expected directory layout

Use a **dated folder** per release (directory name becomes default `source_version` if you omit `--source-version`):

**Project-local path (recommended, gitignored):**

```text
backend/data/bdpm/2026-05-28/
  CIS_CIP_bdpm.txt      # required
  CIS_COMPO_bdpm.txt    # strongly recommended
  CIS_ATC_bdpm.txt      # recommended
  CIS_bdpm.txt          # recommended
```

See `backend/data/bdpm/<date>/README.md` for the drop checklist.

Example version string: `bdpm-2026-05-28` (pass `--source-version` explicitly).

Legacy absolute paths (e.g. `C:\data\bdpm\...`) work but are discouraged on Windows.

---

## 3. Dataset scale and performance (France BDPM)

| Metric | Typical order of magnitude |
|--------|----------------------------|
| CIP13 rows parsed | ~12 000 – ~16 000 presentations |
| Parsed records in memory | ~50–150 MB JSON-equivalent (full parse loads all files into RAM) |
| SHA-256 hash per row | ~15k × &lt;1 ms CPU (seconds total) |
| DB apply (chunked 500, outbox off) | ~15–45 min on TEST Neon (network + upsert bound) |
| Outbox **on** (not recommended) | +1 domain event per insert/update → hours + worker load |

**Memory:** The parser reads each `.txt` file fully into memory and holds all normalized records until apply finishes. Plan **≥2 GB free RAM** on the importer host for a full France drop.

**Transactions:** Apply uses **chunked commits** (default **500 rows/transaction**), not one giant transaction. A failed chunk leaves earlier chunks committed; use `--resume-batch=<uuid>` to continue.

---

## 4. Prerequisites (TEST)

| Step | Command / check |
|------|-----------------|
| Migrations | **097** (intelligence tables), **098** (pharmacy stock link), **099** (search indexes), **100** (`unaccent` for accent-insensitive search) |
| Env | `TEST_DATABASE_URL` in `.env.test` or shell |
| FHIR mirror | **`MEDICATION_FHIR_MIRROR_ENABLED=false`** during bulk apply |
| Outbox worker | Optional off, or expect backlog if mirror enabled |

```bash
# One-time schema (097)
deno run --allow-env --allow-read --allow-net backend/scripts/apply-medication-intelligence-migration.ts

# Search indexes (099) — run SQL against TEST, e.g. psql or Neon console
# File: backend/migrations/migration_099_medication_catalog_search_ops.sql
```

Stack smoke (non-destructive):

```bash
deno run --allow-env --allow-read --allow-net backend/scripts/check-medication-intelligence-stack.ts
```

---

## 5. How to obtain BDPM exports (exact steps)

1. Open the official French open-data medicament portal: [Base de données publique des médicaments (ANSM)](https://base-donnees-publique.medicaments.gouv.fr/) → section **Téléchargement** / open-data exports.
2. Download the **full flat-file export** (ZIP of `.txt` files), not the web UI alone.
3. Unzip into `backend/data/bdpm/<date>/` (e.g. `backend/data/bdpm/2026-05-28/` — gitignored).
4. Confirm **`CIS_CIP_bdpm.txt`** exists at the top level of that folder.
5. Copy optional `CIS_COMPO_bdpm.txt`, `CIS_ATC_bdpm.txt`, `CIS_bdpm.txt` into the same directory.
6. Do **not** rename columns or convert separators; use files as published.

> Mediloop does **not** download ANSM data automatically. Files must be placed on disk by an operator.

---

## 6. Recommended workflow (phases)

| Phase | Rows | Purpose |
|-------|------|---------|
| **A** | Fixtures / parse-only | Pipeline smoke (e.g. 2-row minimal fixture) |
| **B** | **500–2000** (capped) | Operational validation on real ANSM files — search, stock, UX |
| **C** | Full (dry-run) | Count inserts/updates/conflicts before full apply |
| **D** | Full (~15k) | National catalog after B + C are acceptable |

### Phase A — Parse only (no database)

Validates files, encoding, and row counts:

```bash
deno run --allow-read --allow-env backend/scripts/import-medication-fixtures.ts -- \
  --source=BDPM \
  --file-dir=backend/data/bdpm/2026-05-28 \
  --source-version=bdpm-2026-05-28 \
  --parse-only
```

Check stdout `stats.parsed` and `warnings` (missing optional files are OK).

**Local fixture apply (2 rows, no ANSM ZIP):**

```powershell
$env:MEDILOOP_IGNORE_TEST_DATABASE_URL = "1"
deno run --allow-env --allow-read --allow-net backend/scripts/import-medication-fixtures.ts -- `
  --source=BDPM `
  --file-dir=backend/modules/medication/fixtures/bdpm-flat-minimal `
  --source-version=fixture-bdpm-local `
  --apply `
  --disable-outbox
```

### Phase B — Medium real BDPM subset (local dev or TEST)

**Target ~500–2000 medications** from a real ANSM directory before a full national import. Validates search UX, indexing, add-to-stock, and dashboard responsiveness.

**Local dev** (same DB as `main.ts` when Vault is off — confirm host in console first):

```powershell
$env:MEDILOOP_IGNORE_TEST_DATABASE_URL = "1"

deno run --allow-env --allow-read --allow-net backend/scripts/import-medication-fixtures.ts -- `
  --source=BDPM `
  --file-dir=backend/data/bdpm/2026-05-28 `
  --source-version=bdpm-medium-2026-05-28 `
  --apply `
  --only-active `
  --disable-outbox `
  --limit=1500 `
  --chunk-size=500 `
  --progress-every=500
```

Replace `--file-dir` with your unzipped ANSM folder. Adjust `--limit` (e.g. `500` or `2000`) as needed.

Verify in dashboard: `/pharmacy/medication-catalog` (search brand, substance, CIP13). Superadmin: `/superadmin/medication-imports` for batch stats.

### Re-import / encoding fix (idempotent, no manual DB cleanup)

After correcting parser encoding or refreshing the same ANSM directory, **re-apply with a new `--source-version`** (audit trail). The importer:

- **Skips** rows whose latest `medication_source_records` hash is unchanged (no outbox).
- **Updates** rows when the normalized hash changed — even if `metadata.lastContentHash` on the catalog row is stale (e.g. prior UTF-8 misread).
- Does **not** require clearing `lastContentHash` in SQL.
- Does **not** delete catalog entries missing from the new file drop (use batch rollback instead).

Example (same directory, post-encoding fix):

```powershell
$env:MEDILOOP_IGNORE_TEST_DATABASE_URL = "1"

# 1) Dry-run — expect mostly updated/skipped, conflicts only on manualOverride rows
deno run --allow-env --allow-read --allow-net backend/scripts/import-medication-fixtures.ts -- `
  --source=BDPM `
  --file-dir=backend/data/bdpm/2026-05-28 `
  --source-version=bdpm-2026-05-28-v2 `
  --dry-run `
  --only-active `
  --limit=1500

# 2) Apply
deno run --allow-env --allow-read --allow-net backend/scripts/import-medication-fixtures.ts -- `
  --source=BDPM `
  --file-dir=backend/data/bdpm/2026-05-28 `
  --source-version=bdpm-2026-05-28-v2 `
  --apply `
  --only-active `
  --disable-outbox `
  --limit=1500 `
  --chunk-size=500

# 3) Identical second apply — expect skipped ≈ limit, updated = 0
```

Full decision matrix: [medication-import-runbook.md § Repeated import idempotency](./medication-import-runbook.md#repeated-import-idempotency).

### Phase C — Dry-run (full catalog, no writes)

```bash
deno run --allow-env --allow-read --allow-net backend/scripts/import-medication-fixtures.ts -- \
  --source=BDPM \
  --file-dir=/absolute/path/to/bdpm/2026-05-15 \
  --source-version=bdpm-2026-05-15 \
  --dry-run \
  --only-active
```

Review `inserted` / `updated` / `conflicts`. Resolve conflict policy before apply if `conflicts > 0`.

### Phase D — Full apply (national catalog)

```bash
deno run --allow-env --allow-read --allow-net backend/scripts/import-medication-fixtures.ts -- \
  --source=BDPM \
  --file-dir=/absolute/path/to/bdpm/2026-05-15 \
  --source-version=bdpm-2026-05-15 \
  --apply \
  --only-active \
  --disable-outbox \
  --chunk-size=500 \
  --progress-every=1000
```

`--disable-outbox` (alias `--skip-fhir`) avoids one outbox row per changed catalog line. Re-enable FHIR mirror later if needed (controlled backfill — not automated in this pass).

### Phase E — Post-import verification

1. Superadmin: `/superadmin/medication-imports` → batch detail (stats, conflicts).
2. Pharmacist: `/pharmacy/medication-catalog` — search brand, generic, CIP13 code.
3. Optional: add one stock row from databank (requires migration **098**).

---

## 7. CLI flags (operational)

| Flag | Default | Purpose |
|------|---------|---------|
| `--file-dir=` | — | Directory containing BDPM `.txt` files |
| `--source-version=` | directory basename | Audit version on batch |
| `--parse-only` | — | Parse only, no DB |
| `--dry-run` | default if no `--apply` | Read DB, no writes |
| `--apply` | — | Chunked write to catalog |
| `--limit=N` | all rows | Cap rows after parse (smoke) |
| `--chunk-size=N` | 500 | Rows per transaction |
| `--progress-every=N` | 1000 | Console progress interval |
| `--only-active` | off | Skip rows with `is_active=false` |
| `--disable-outbox` | off | No `medication.catalog.*` events |
| `--skip-fhir` | — | Same as `--disable-outbox` |
| `--resume-batch=<uuid>` | — | Continue failed batch (skips recorded rows) |
| `--created-by=` | — | Optional operator id on batch |

Environment: `MEDICATION_IMPORT_DISABLE_OUTBOX=true` also disables outbox.

---

## 8. Indexes touched during import

| Object | When |
|--------|------|
| `medication_catalog` PK + `UNIQUE (code, code_system)` | Every upsert |
| `idx_medication_catalog_source` | Source id lookups |
| `idx_medication_catalog_atc` | ATC writes |
| `idx_medication_catalog_*_trgm` (099) | **After** bulk load — build once via migration 099 |
| `medication_import_batches` / `medication_source_records` | Every apply row |

Run **migration 099 after 097, before or after first full apply** (indexes can be created on empty or full table; large index build may take a few minutes post-load).

---

## 9. Rollback if import quality is bad

**Do not DELETE catalog rows** — prescriptions and stock may reference them.

### Soft rollback (preferred)

```bash
deno run --allow-env --allow-read --allow-net backend/scripts/deactivate-medication-import-batch.ts -- \
  --batch-id=<uuid-from-apply-json> \
  --reason="TEST BDPM drop rejected — <date>" \
  --apply
```

This sets `is_active = false` on rows tied to that batch.

### Re-import after fix

1. Fix source files or conflict resolution.
2. New `--source-version` (e.g. `bdpm-2026-05-15-v2`).
3. Apply again (idempotent skips unchanged hashes).

### Catastrophic case

Restore TEST database from backup. Truncate `medication_catalog` only if **no** clinical/stock references exist (greenfield TEST).

---

## 10. Cancellation and failure

| Situation | Action |
|-----------|--------|
| Ctrl+C mid-chunk | Current chunk may commit; note `batchId` from logs |
| Batch status `failed` | Fix cause; `--resume-batch=<batchId>` |
| Partial TEST data OK | Rollback batch or leave and re-apply with new version |
| OOM during parse | Use more RAM or `--limit` for partial testing |

---

## 11. Logging volume

- Console: progress every `--progress-every` rows (default 1000).
- DB: one `medication_source_records` row per catalog row processed; batch `stats` JSON at end.
- Outbox: **zero** when `--disable-outbox` (recommended).

---

## 12. What we explicitly did not add

- Live ANSM download
- Scheduler / cron
- VIDAL / CPAM / CNS feeds
- Prescription workflow changes

---

## Quick command (copy-paste TEST full apply)

```bash
export TEST_DATABASE_URL="postgresql://..."   # or use .env.test

deno run --allow-env --allow-read --allow-net backend/scripts/import-medication-fixtures.ts -- \
  --source=BDPM \
  --file-dir=backend/data/bdpm/2026-05-28 \
  --source-version=bdpm-2026-05-28 \
  --apply \
  --only-active \
  --disable-outbox \
  --chunk-size=500 \
  --progress-every=1000
```
