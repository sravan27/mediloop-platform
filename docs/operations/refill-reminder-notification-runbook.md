# Refill reminder notifications — operational runbook

Operator guide for the **scheduling-hint refill reminder sweep** and its notification delivery path. Use this before UAT when `MEDILOOP_REFILL_REMINDER_SWEEP_ENABLED=true` may be enabled in non-production environments.

**Related:** `docs/architecture/recurring-secured-refill-architecture.md`, PR #114 (refill review state / migration 105), PR #115 (patient reminder preferences / migration 106).

---

## What this path does (and does not)

| Does | Does not |
|------|----------|
| Scan active `recurring_prescription_plans` on a daily cron (when enabled) | Create `refill_requests` |
| Emit `refill.reminder_due` outbox events (`reminderSweep: true`) | Auto-approve refills |
| Fan out to patient + prescriber via `refillNotificationHandler` | Route to pharmacy |
| Respect patient `notification_preferences` (category `refill`) and `patient_refill_reminder_settings` | Send medication names in push/email copy |

**Legacy path (separate):** `RefillReminderService` can still create refill requests and emit one outbox event per request. It is **not** wired to the daily cron in `main.ts`. This runbook focuses on **`RefillSchedulingReminderSweepService`**.

---

## Architecture (end-to-end)

```mermaid
sequenceDiagram
  participant Cron as Deno cron (main.ts)
  participant Sweep as RefillSchedulingReminderSweepService
  participant Outbox as domain_event_outbox
  participant Pub as OutboxPublisher
  participant Handler as refillNotificationHandler
  participant NS as notificationService
  participant Q as BullMQ notifications queue
  participant W as Node notificationWorker

  Cron->>Sweep: runSweep() if MEDILOOP_REFILL_REMINDER_SWEEP_ENABLED=true
  Sweep->>Outbox: INSERT refill.reminder_due (reminderSweep)
  Pub->>Outbox: claimBatch + dispatch
  Pub->>Handler: handle(record)
  Handler->>NS: sendNotification(patient + prescriber)
  NS->>Q: enqueue (FCM / websocket / database per prefs)
  Q->>W: deliver push + in-app + inbox row
```

---

## Prerequisites

| Requirement | Notes |
|-------------|--------|
| PostgreSQL | `DATABASE_URL` (or `TEST_DATABASE_URL` for isolated checks) |
| Migration **104** | `recurring_prescription_plans.last_reminder_*` dedupe columns |
| Migration **105** | `refill_requests` review state (unrelated to sweep emit, but UAT stack) |
| Migration **106** | `patient_refill_reminder_settings` |
| Redis | BullMQ queue `notifications` |
| Node worker | `workers/notificationWorker.js` (FCM + WebSocket + DB inbox) |
| Outbox publisher | `OUTBOX_PUBLISHER_DISABLED` must **not** be `1` for delivery |

Apply migrations in order: **104 → 105 → 106**.

### Apply migration 106

```bash
deno run --allow-env --allow-read --allow-net backend/scripts/apply-clinical-option-c-migrations.ts
```

Or run the SQL file directly against the target database:

`backend/migrations/migration_106_patient_refill_reminder_settings.sql`

Verify with the smoke script (section 3).

---

## Environment variables

### Sweep (default: **disabled**)

| Variable | Default | Effect |
|----------|---------|--------|
| `MEDILOOP_REFILL_REMINDER_SWEEP_ENABLED` | unset / not `true` | **Master switch.** Cron and `runSweep()` no-op unless `force: true` in code/script. |
| `MEDILOOP_REFILL_REMINDER_SWEEP_INCLUDE_MANUAL_REVIEW` | unset | When `true`, global override: emit for `manual_review` plans even if patient has not opted in. |
| `MEDILOOP_REFILL_REMINDER_SWEEP_COOLDOWN_DAYS` | `7` | Min days between reminders per plan. |
| `MEDILOOP_REFILL_REMINDER_SWEEP_LIMIT` | `500` | Max plans scanned per tick (cap 2000). |

**Production / staging:** leave `MEDILOOP_REFILL_REMINDER_SWEEP_ENABLED` unset or explicitly `false`. Enable only in local/dev when testing.

### Outbox + notifications

| Variable | Notes |
|----------|--------|
| `OUTBOX_PUBLISHER_DISABLED` | `1` stops outbox drain → events never reach handler. |
| `OUTBOX_IDLE_POLL_MS` | Publisher poll interval (default 1000). |
| `OUTBOX_BATCH_SIZE` | Claims per cycle (default 20). |
| `REDIS_HOST` / `REDIS_PORT` / `REDIS_PASSWORD` | BullMQ |
| Firebase / FCM | Required for mobile push delivery |
| `SMS_PROVIDER`, `SMS_API_KEY`, `SMS_API_SECRET`, `SMS_SENDER_ID` | Used by `smsService` elsewhere; **refill reminders do not call SMS today** |

### Cron schedule

When enabled, `main.ts` registers:

`Deno.cron("Refill Reminder Sweep", "15 6 * * *", ...)` — daily **06:15 UTC**.

---

## Enable sweep locally

1. Apply migrations 104–106 on the DB your API uses.
2. Set in `.env` (or shell):

   ```bash
   MEDILOOP_REFILL_REMINDER_SWEEP_ENABLED=true
   ```

3. Ensure `OUTBOX_PUBLISHER_DISABLED` is not set.
4. Start Redis + Node notification worker + Deno API (`deno task start-app`).
5. Watch logs for `[RefillReminderSweep] Sweep complete`.

To disable: remove the env var or set any value other than `true`, then restart the API.

---

## Manual / safe preview (no writes)

Use the read-only smoke script:

```bash
deno run --allow-env --allow-read --allow-net backend/scripts/check-refill-reminder-notifications.ts
```

| Flag | Effect |
|------|--------|
| `--dry-run` | Runs sweep evaluation with `force: true, dryRun: true` — counts would-emit plans, **no** outbox rows, **no** `last_reminder_*` updates |
| `--skip-db` | Env + static checks only |

The script never creates refill requests, approvals, or pharmacy routing.

---

## Expected artifacts

### Outbox event (`refill.reminder_due`)

- `aggregate_type`: `recurring_plan`
- `aggregate_id`: plan UUID
- `payload.reminderSweep`: `true`
- `payload.refillRequestId`: `null`
- `payload.patientId`, `prescriberUserId`, `recurringPlanId`, `prescriptionId`, …
- Optional: `manualReviewRequired`, `nextRefillDueDate`, scheduling metadata

### After handler runs

Two `sendNotification` calls per event (patient + prescriber), category **`refill`**.

### Notification records

Node worker may create rows in `public.notifications` and send FCM / WebSocket depending on effective channels.

---

## Channel behavior

| Channel | Preference key | Delivery | Refill reminder notes |
|---------|------------------|----------|------------------------|
| **In-app** | `in_app` → websocket + database | Yes, via BullMQ worker | Not suppressed by quiet hours |
| **Push** | `push` → fcm | Yes, if user has FCM token | Suppressed during quiet hours (push only) |
| **Email** | `email` in DB | **No worker path** | Preference row may exist; no email worker enqueued |
| **SMS** | Reserved in API (`channels.sms: false`) | **No** | Handler `maybeSendRefillReminderSms` is a no-op |

**Push tokens:** FCM delivery requires a registered device token for the user. Missing token → job may succeed with FCM skipped; in-app/history may still work.

---

## Patient preferences

Stored in:

1. **`notification_preferences`** — category `refill`, channels `all` / `in_app` / `push` / `email`, quiet hours on `push`
2. **`patient_refill_reminder_settings`** — `reminder_lead_days`, `allow_manual_review_reminders`

API: `GET/PATCH /api/patient/reminder-preferences`

Sweep skips when:

- Master `all` disabled → `reminders_disabled`
- All delivery surfaces dropped (incl. quiet hours with no in-app) → `quiet_hours` or `reminders_disabled`

Handler always enqueues when the outbox event exists; **`notificationService` drops channels** per preferences at enqueue time.

---

## Manual review behavior

Plans with scheduling hint `manualReviewRequired`:

- **Default:** sweep skips (`manual_review`) unless patient `allow_manual_review_reminders = true`
- **Global override:** `MEDILOOP_REFILL_REMINDER_SWEEP_INCLUDE_MANUAL_REVIEW=true`
- Patient copy when emitted with manual review: mentions doctor review may be required (no clinical detail)

---

## Dedupe

- Same plan + same `nextRefillDueDate` window → `duplicate_window` skip (`last_reminder_due_date`)
- Cooldown since `last_reminder_sent_at` → `cooldown` skip (env `MEDILOOP_REFILL_REMINDER_SWEEP_COOLDOWN_DAYS`)

---

## Privacy / safety checks

- **No** `review_note` or doctor internal fields in patient notification `data`
- **No** medication name, dose, CIS code, or instructions in title/body
- Rejection `reason` only on `refill.rejected`, in `data.rejectionReason`, never in push body
- Scheduling sweep uses generic copy: “Your medication may need a refill soon…”

---

## Outbox retry and dead letter

`OutboxRepository`:

- Exponential backoff: 30s × 2^retryCount (cap 1h)
- Status `dead_letter` after **12** failed handler attempts

If handler throws (e.g. missing `patientId`), the event retries; fix data or mark dead letter manually in ops.

---

## Troubleshooting

| Symptom | Likely cause | Action |
|---------|--------------|--------|
| No sweep activity | `MEDILOOP_REFILL_REMINDER_SWEEP_ENABLED` not `true` | Enable locally or use script `--dry-run` with `force` |
| Outbox row, no notification | `OUTBOX_PUBLISHER_DISABLED=1` or publisher not running | Restart API; check publisher logs |
| Event emitted, handler OK, no push | Quiet hours, push opted out, or no FCM token | Check `notification_preferences`; verify device token |
| In-app works, push missing | Quiet hours | Expected; in-app not gated by quiet hours |
| Duplicate suppressed | `last_reminder_due_date` matches due date | Expected dedupe |
| Patient disabled | `refill` category `all` disabled | Patient settings / PATCH preferences |
| `manual_review` skip | Default policy | Patient opt-in or env include flag |
| SMS never arrives | Not wired for refill | Expected; see Channel behavior |

### Queries (read-only)

Recent outbox events:

```sql
SELECT id, event_type, status, retry_count, last_error, created_at, published_at
FROM domain_event_outbox
WHERE event_type = 'refill.reminder_due'
ORDER BY created_at DESC
LIMIT 20;
```

Recent inbox rows (patient):

```sql
SELECT id, user_id, title, body, created_at
FROM notifications
WHERE data->>'kind' = 'refill.reminder_due'
  AND data->>'recipient' = 'patient'
ORDER BY created_at DESC
LIMIT 20;
```

---

## Rollback / disable procedure

1. Unset `MEDILOOP_REFILL_REMINDER_SWEEP_ENABLED` (or set to `false`).
2. Restart Deno API (cron registration is at boot).
3. Optional: leave outbox publisher on to drain existing `refill.reminder_due` rows without new emits.
4. To stop all refill notifications temporarily: `OUTBOX_PUBLISHER_DISABLED=1` (affects **all** outbox handlers — use with care).

No automatic rollback of `last_reminder_*` columns; they only affect dedupe.

---

## Future work

- **Admin visibility:** read-only panel for recent `refill.reminder_due` events + per-channel delivery status (not in this PR).
- **Email channel:** wire Node email worker + enqueue from `notificationService`.
- **Refill SMS:** gate via `channels.sms` + `maybeSendRefillReminderSms` implementation.

---

## Smoke script

```bash
deno run --allow-env --allow-read --allow-net backend/scripts/check-refill-reminder-notifications.ts
deno run --allow-env --allow-read --allow-net backend/scripts/check-refill-reminder-notifications.ts --dry-run
```

Exits `0` when checks pass; prints FAIL lines for schema/env gaps.

---

## UAT checklist

- [ ] Migrations 104, 105, 106 applied on target DB
- [ ] Sweep **disabled** on staging/prod (env unset)
- [ ] Sweep enabled locally; `--dry-run` shows expected plan count
- [ ] One real emit: outbox `refill.reminder_due` with `reminderSweep: true`, no new `refill_requests`
- [ ] Patient with reminders off receives **no** sweep emit
- [ ] Quiet hours: in-app delivered, push suppressed (if only push in quiet window)
- [ ] Manual review plan skipped by default; opt-in patient receives reminder
- [ ] Notification title/body contain no medication identifiers
- [ ] Patient `data.screenPath` = `/adherence/:planId` for sweep events
- [ ] Redis + notification worker running; inbox row visible in app
