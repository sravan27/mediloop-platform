# BDPM drop — 2026-05-28

Place ANSM flat files here (tab-separated UTF-8, as published). This directory is **gitignored** except this README.

## Required

- `CIS_CIP_bdpm.txt`

## Recommended

- `CIS_COMPO_bdpm.txt`
- `CIS_bdpm.txt`
- `CIS_ATC_bdpm.txt`

## Optional (not parsed in current import tranche)

- `CIS_ATC_bdpm.txt` (ATC codes on catalog rows — add from full ANSM ZIP if missing)
- `CIS_HAS_ASMR_bdpm.txt`
- `CIS_HAS_SMR_bdpm.txt`

**2026-05-28 drop:** `CIS_CIP`, `CIS_COMPO`, `CIS_bdpm` present; `CIS_ATC` not in folder (import warns and continues).

**Encoding:** ANSM files here are **Windows-1252 (Latin-1)**, not UTF-8. The importer auto-detects this (see runbook). Do not re-save as UTF-8 in an editor.

## Import (from repo root, local dev DB)

```powershell
$env:MEDILOOP_IGNORE_TEST_DATABASE_URL = "1"
deno run --allow-env --allow-read --allow-net backend/scripts/import-medication-fixtures.ts -- `
  --source=BDPM `
  --file-dir=backend/data/bdpm/2026-05-28 `
  --source-version=bdpm-2026-05-28 `
  --parse-only
```

See `docs/operations/bdpm-operational-import-test.md`.
