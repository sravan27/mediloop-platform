/**
 * One-off: replay a payment-requested outbox row through the current handler.
 * Usage: deno run --allow-env --allow-read --allow-net scripts/replay-payment-notification.ts [outboxId]
 */
import { load } from "@std/dotenv";
import { postgresService } from "../shared/services/postgresService.ts";
import { createPaymentRequestedNotificationHandler } from "../modules/prescriptions/eventHandlers/paymentRequestedNotificationHandler.ts";
import type { OutboxRecord } from "../modules/shared/events/outbox.types.ts";

await load({ envPath: ".env.development", export: true });

const outboxId = Deno.args[0] ??
  "37dd2b95-abd5-4dd2-80fc-1b9961ad5a04";

const { rows } = await postgresService.query(
  `SELECT id::text AS id, event_type, aggregate_type, aggregate_id::text AS aggregate_id,
          tenant_id::text AS tenant_id, payload, metadata, correlation_id::text AS correlation_id,
          status, retry_count, next_attempt_at, last_error, created_at, published_at
     FROM domain_event_outbox WHERE id = $1::uuid`,
  [outboxId],
);
if (rows.length === 0) {
  console.error("Outbox row not found:", outboxId);
  Deno.exit(1);
}

const row = rows[0] as Record<string, unknown>;
const record: OutboxRecord = {
  id: String(row.id),
  eventType: String(row.event_type),
  aggregateType: String(row.aggregate_type),
  aggregateId: String(row.aggregate_id),
  tenantId: String(row.tenant_id),
  payload: (row.payload ?? {}) as Record<string, unknown>,
  metadata: (row.metadata ?? {}) as Record<string, unknown>,
  correlationId: row.correlation_id != null ? String(row.correlation_id) : null,
  status: row.status as OutboxRecord["status"],
  retryCount: Number(row.retry_count ?? 0),
  nextAttemptAt: String(row.next_attempt_at ?? ""),
  lastError: row.last_error != null ? String(row.last_error) : null,
  createdAt: String(row.created_at ?? ""),
  publishedAt: row.published_at != null ? String(row.published_at) : null,
};

const patientId = String(record.payload.patientId ?? "");
console.log("Replaying outbox", outboxId, "for patient", patientId);

const before = await postgresService.query(
  `SELECT count(*)::int AS c FROM public.notifications
    WHERE user_id = $1::uuid AND title ILIKE '%payment%'`,
  [patientId],
);
console.log("Payment-like notifications before:", before.rows[0]);

const handler = createPaymentRequestedNotificationHandler();
try {
  await handler.handle(record);
  console.log("Handler completed OK");
} catch (err) {
  console.error("Handler failed:", err);
  Deno.exit(1);
}

const after = await postgresService.query(
  `SELECT id, title, scope_type, event_type, data->>'checkoutUrl' AS checkout_url, sent_at
     FROM public.notifications
    WHERE user_id = $1::uuid
    ORDER BY sent_at DESC LIMIT 5`,
  [patientId],
);
console.log("Latest notifications:", JSON.stringify(after.rows, null, 2));

Deno.exit(0);
