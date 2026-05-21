# Structured dosage / posology (schema v1)

Additive model on `prescription_items.structured_dosage` (JSONB). Legacy columns (`dose_amount`, `frequency_per_day`, `duration_days`, `route`, `instructions`) remain and are auto-filled when derivable.

## Scope (V1)

- Enums for dose units, frequency types, duration units, routes (extensible strings)
- Validation is lenient — complex schedules set `requiresManualReview` instead of blocking draft creation
- Secured canonical payload includes `structuredDosage` per line item
- Pharmacy preparation exposes `dosageSummary` (human-readable)
- Recurring consumption uses structured fields when legacy scalars are missing

Out of scope: reminders, AI, CPAM/CNS, FHIR Dosage timing objects.

## Dev migration

```bash
cd backend
deno run -A scripts/apply-prescription-structured-dosage-migration.ts
```

## Module

`backend/modules/prescriptions/dosage/structuredDosage.ts`
