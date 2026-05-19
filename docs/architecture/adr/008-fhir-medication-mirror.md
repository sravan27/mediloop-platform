# ADR-008: FHIR Medication mirror (Medication Intelligence Phase 2)

| Field | Value |
|-------|--------|
| **Status** | Accepted (planning) |
| **Date** | 2026-05-19 |
| **Deciders** | Medication Intelligence / Platform |
| **Depends on** | Phase 1 (`migration_097`, `toFhirMedication`, outbox, `fhir_resource_links`) |
| **Companion** | [009-bdpm-file-pipeline.md](./009-bdpm-file-pipeline.md), [medication-intelligence-layer.md](../medication-intelligence-layer.md) |

---

## Context

Phase 1 established `medication_catalog` as operational truth and implemented `toFhirMedication()` without wiring HAPI. Prescription flows already mirror **MedicationRequest** and **MedicationDispense** via outbox handlers (`fhir.medication-request-mirror`, `fhir.medication-dispense-mirror`).

Phase 2 adds an **asynchronous mirror** of reference **Medication** resources so HAPI stays aligned with the catalog for interoperability, analytics, and future FHIR-native prescribing aids—**without** changing prescription workflow or MedicationRequest authoring.

---

## Decision summary

| Topic | Decision |
|-------|----------|
| Trigger | Outbox events emitted after successful catalog **apply** (insert/update/deactivate) |
| Handler | `fhir.medication-mirror` registered on `OutboxPublisher` |
| Idempotency | `fhir_resource_links` keyed by `(medication_catalog, catalog_id, Medication)` |
| HTTP verb | **POST** if no link; **PUT** if link exists |
| Tenant | `tenant_id = NULL` on links (catalog is platform-global) |
| Gating | `FHIR_ENABLED=true` **and** `MEDICATION_FHIR_MIRROR_ENABLED=true` (default off in prod until ops-ready) |
| Retries | Same outbox policy as other FHIR handlers (exponential backoff, dead letter after 12) |

---

## When to mirror

Mirror **only** when all of the following hold:

1. Catalog row was **mutated** in an import apply or an explicit ops action (not dry-run).
2. Row `is_active = true` **or** we need to reflect deactivation in FHIR (`status: inactive`).
3. Feature flags allow mirror (see above).

**Do not mirror:**

- Dry-run imports (`medication_import_batches.dry_run = true`).
- Skipped source rows (unchanged `content_hash` — no catalog write, no event).
- Conflict rows left unresolved (`apply_status = conflict`).

### Event emission points

Emit from `MedicationImportService` **inside the same transaction** as catalog upsert + `medication_source_records` (via `OutboxRepository.appendEvent` + `runner`), **after** successful upsert:

| Catalog outcome | Outbox `event_type` | `aggregate_type` | `aggregate_id` |
|-----------------|---------------------|------------------|----------------|
| Insert | `medication.catalog.created` | `medication_catalog` | `catalog.id` |
| Update (hash changed) | `medication.catalog.updated` | `medication_catalog` | `catalog.id` |
| Deactivate (`is_active → false`) | `medication.catalog.deactivated` | `medication_catalog` | `catalog.id` |

**Payload (minimal, stable):**

```json
{
  "catalogId": "<uuid>",
  "code": "<code>",
  "codeSystem": "CIP13",
  "sourceSystem": "BDPM",
  "sourceIdentifier": "cip-…",
  "importBatchId": "<uuid>",
  "contentHash": "<sha256-hex>",
  "action": "inserted | updated | deactivated"
}
```

`metadata` may include `correlationId` = `importBatchId` for traceability.

> **Note:** `DomainEventType` / `DomainAggregateType` in `statuses.ts` must gain `medication.catalog.*` and `medication_catalog` in the implementation PR (migration not required for outbox TEXT columns).

---

## Outbox handler behaviour

### Handler contract

- **Name:** `fhir.medication-mirror`
- **Supports:** `medication.catalog.created`, `medication.catalog.updated`, `medication.catalog.deactivated`
- **Pattern:** Copy `fhirMirrorHandler` / `fhirMedicationDispenseHandler` structure (lazy `createFhirClient`, injectable repo for tests).

### Processing steps

1. If FHIR disabled → log + return (mark published).
2. Load catalog row by `aggregateId`; if missing → warn + return (no retry).
3. Build `toFhirMedication({ catalogId, tenantId: "platform", reference: … })`.
   - `tenantId` in FHIR `meta.tag` uses literal `platform` (catalog has no tenant FK).
4. `getFhirIdForMediloopResource({ mediloopResourceType: "medication_catalog", mediloopResourceId, fhirResourceType: "Medication" })`.
5. If link exists → `client.update("Medication", fhirId, resource)`; else → `client.create("Medication", resource)`.
6. `saveFhirResourceLink({ tenantId: null, mediloopResourceType: "medication_catalog", … })`.
7. On `deactivated` event, set FHIR `status: inactive` even if mapper would otherwise read DB `is_active`.

### POST vs PUT

| State | Action |
|-------|--------|
| No `fhir_resource_links` row | **POST** `/Medication` → persist returned `id` in link table |
| Link row exists | **PUT** `/Medication/{fhir_resource_id}` with full replacement body from mapper |
| POST returns 409 / duplicate identifier (HAPI-specific) | Lookup by `identifier` system+value; recover link + **PUT** (handler idempotency recovery path — same as dispense tests) |

**Never** POST twice for the same `catalogId` if a link exists.

### Idempotency guarantees

- **Outbox:** Handlers must tolerate replay of the same `event.id` (HAPI PUT is safe).
- **Links:** `ON CONFLICT DO UPDATE` on `fhir_resource_links` (existing `saveFhirResourceLink`).
- **Content:** Handler always maps **current** catalog row, not stale payload—so out-of-order `updated` after `deactivated` converges to DB truth.

---

## Retry and dead-letter

Reuse `OutboxRepository` policy (documented in `fhirMirrorHandler.ts`):

- Transient failures (network, HAPI 5xx, timeout): handler **throws** → `markFailed` → exponential backoff `30s × 2^retryCount` (cap 1h).
- After **12** retries → `status = dead_letter`, `last_error` retained for ops.
- **Non-retryable:** missing catalog row, FHIR disabled → return success (published).

**Dead-letter operations (manual):**

1. Fix HAPI / config / data issue.
2. Reset row: `status = pending`, `retry_count = 0`, `next_attempt_at = now()` (ops SQL or future admin tool).
3. Optional: replay by re-emitting `medication.catalog.updated` for affected `catalogId`s.

No separate DLQ table in Phase 2.

---

## Mapping rules (`medication_catalog` → FHIR Medication R4)

Implemented in `backend/modules/medication/fhir/medication.mapper.ts` (extend as needed):

| Catalog column | FHIR element |
|----------------|--------------|
| `id` | `identifier[mediloop-catalog].value` |
| `code` + `code_system` | `identifier` + `code.coding` (system `https://mediloop.com/medication/{codeSystem}`) |
| `name` / `normalized_display_name` | `code.text` / `code.coding.display` |
| `atc_code` | `code.coding` (system `http://www.whocc.no/atc`) |
| `active_substance` | `ingredient[].itemCodeableConcept.text` |
| `dosage_form` | `form.text` |
| `strength` | extension `medication-strength-text` |
| `is_active` | `status` (`active` / `inactive`) |
| `ema_product_number` | additional `identifier` when present |
| `source_system`, `source_identifier` | optional `meta.tag` or extension (provenance) |

**Not mapped in Phase 2:** reimbursement, `package_unit_*`, VIDAL enrichment, batch pricing.

**MedicationRequest linkage:** Prescription items continue to reference medications by **code** in MedicationRequest; optional future enhancement to add `medicationReference` when a catalog link exists—**out of scope** (no prescription workflow changes).

---

## Updates and superseded source records

Import idempotency uses `medication_source_records.content_hash`:

- **Unchanged hash** → skip catalog write → **no outbox event** → no FHIR call.
- **Changed hash, same `(code, code_system)`** → catalog upsert → `medication.catalog.updated` → **PUT** Medication.
- **New source row, new code** → insert → `medication.catalog.created` → **POST**.

Historical rows remain in `medication_source_records` for audit; FHIR holds **one** Medication per catalog id. Superseded hashes do not create duplicate FHIR resources.

**Deactivation / rollback:** When ops sets `is_active = false` (batch rollback), emit `medication.catalog.deactivated` → PUT `status: inactive`. Does not DELETE FHIR resource (audit retention).

---

## Non-goals (Phase 2)

- Live national API fetch
- VIDAL enrichment
- MedicationKnowledge / substance definitions
- Automatic Patient/Practitioner bootstrap
- Changing MedicationRequest or dispense handlers
- Dashboard UI for DLQ

---

## Consequences

### Positive

- Consistent with existing FHIR mirror patterns; testable with stub client + query capture on `fhir_resource_links`.
- Catalog remains source of truth; HAPI is projection.

### Negative / risks

| Risk | Mitigation |
|------|------------|
| Large catalog → many outbox rows on first BDPM apply | Batch import emits one event per changed row; consider `MEDICATION_FHIR_MIRROR_ENABLED` off during bulk load, then backfill script |
| HAPI load on full refresh | Rate-limit publisher batch size; run mirror after hours |
| Global Medication without tenant | Document; use `meta.tag` tenant-id=`platform` |
| M-05 (FHIR version drift) | PUT full resource; store `fhir_version` in links if HAPI returns versionId |

---

## Implementation checklist (post-ADR)

- [ ] Extend `DomainEventType` / `DomainAggregateType`
- [ ] Emit events from `MedicationImportService` (apply path only)
- [ ] `createFhirMedicationMirrorHandler()` + register in `main.ts`
- [ ] Tests: POST first, PUT on update, skip when FHIR disabled, idempotent retry
- [ ] Ops note: enable `MEDICATION_FHIR_MIRROR_ENABLED` after first bulk import optional

---

## References

- `backend/modules/medication/fhir/medication.mapper.ts`
- `backend/modules/prescriptions/eventHandlers/fhirMirrorHandler.ts`
- `backend/modules/fhir/fhir.resourceLinks.ts`
- `tests/backend/fhir/prescriptionSync.test.ts`, `fhirMedicationDispenseHandler.test.ts`
