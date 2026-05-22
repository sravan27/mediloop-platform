# Refill scheduling foundation (read-only)

Pure scheduling helpers prepare safe refill/reminder **visibility** without
creating notifications, auto-approving refills, or routing to pharmacy.

## Module

`backend/modules/prescriptions/scheduling/refillScheduling.ts`

| Function | Role |
|----------|------|
| `estimateDailyConsumptionFromStructuredDosage` | Derives units/day from structured dosage (PRN → manual review) |
| `calculateMedicationRunOutDate` | Anchor + quantity ÷ consumption |
| `determineReminderWindow` | Run-out minus buffer → next refill due |
| `calculateNextRefillDueDate` | Consumption-based due date (aligns with `next_eligible_refill_date`) |
| `computeRefillSchedulingHint` | Full hint: confidence, reason codes, cycle eligibility |

## Confidence

- **high** — `daily_count`, `interval`
- **medium** — `weekly_pattern`, `specific_times`, `cyclic` with inner schedule (even if parser flagged review)
- **low** — computable but missing `box_size`
- **manual_review** — PRN, missing frequency, cyclic without inner schedule, flagged complex schedules

## APIs (read-only)

- `GET …/recurring-plan` → `{ plan, schedulingHint }`
- `POST …/refill-scheduling-preview` → `{ schedulingHint }` (create-plan UI)

## Existing behaviour unchanged

- `RecurringPlanService.createPlan` still uses `ConsumptionEstimateService.computeAndPersist`
- Refill reminder / adherence sweeps remain unwired to cron
- No new outbox notification handlers

## Out of scope

Push reminders, patient calendar, AI, CPAM/CNS, delivery dashboard.
