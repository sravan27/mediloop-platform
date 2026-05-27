import { assertEquals } from "https://deno.land/std@0.224.0/assert/mod.ts";
import { OutboxRepository } from "../../../backend/modules/shared/events/outboxRepository.ts";
import { postgresService } from "../../../backend/shared/services/postgresService.ts";

type CapturedQuery = { sql: string; params: unknown[] };
function stubPostgresQuery(
  responder: (sql: string, params: unknown[]) => { rows: Record<string, unknown>[] },
): { captured: CapturedQuery[]; restore: () => void } {
  const captured: CapturedQuery[] = [];
  const original = postgresService.query.bind(postgresService);
  (postgresService as unknown as {
    query: (sql: string, params?: unknown[]) => Promise<{ rows: Record<string, unknown>[] }>;
  }).query = (sql: string, params?: unknown[]) => {
    captured.push({ sql, params: params ?? [] });
    return Promise.resolve(responder(sql, params ?? []));
  };
  return {
    captured,
    restore: () => {
      (postgresService as unknown as { query: typeof original }).query = original;
    },
  };
}

// postgresService module-load consumes a Vault fetch response; suppress the
// resulting Deno leak detection for these tests.
const testOpts = { sanitizeResources: false, sanitizeOps: false } as const;

const SAMPLE_ROW = {
  id: "11111111-1111-1111-1111-111111111111",
  event_type: "prescription.signed",
  aggregate_type: "prescription",
  aggregate_id: "22222222-2222-2222-2222-222222222222",
  tenant_id: "33333333-3333-3333-3333-333333333333",
  payload: { medicationName: "Amoxicillin" },
  metadata: { actorUserId: "doc-1" },
  correlation_id: null,
  status: "pending",
  retry_count: 0,
  next_attempt_at: "2026-05-13T00:00:00.000Z",
  last_error: null,
  created_at: "2026-05-13T00:00:00.000Z",
  published_at: null,
};

Deno.test({
  ...testOpts,
  name: "OutboxRepository.appendEvent — INSERTs with all fields and returns the row",
  async fn() {
    const stub = stubPostgresQuery((sql, _params) => {
      if (sql.includes("INSERT INTO domain_event_outbox")) {
        return { rows: [SAMPLE_ROW] };
      }
      return { rows: [] };
    });

    try {
      const repo = new OutboxRepository();
      const result = await repo.appendEvent({
        eventType: "prescription.signed",
        aggregateType: "prescription",
        aggregateId: "22222222-2222-2222-2222-222222222222",
        tenantId: "33333333-3333-3333-3333-333333333333",
        payload: { medicationName: "Amoxicillin" },
        metadata: { actorUserId: "doc-1" },
      });

      assertEquals(stub.captured.length, 1);
      const call = stub.captured[0];
      assertEquals(call.sql.includes("INSERT INTO domain_event_outbox"), true);
      assertEquals(call.params[0], "prescription.signed");
      assertEquals(call.params[1], "prescription");
      assertEquals(call.params[2], "22222222-2222-2222-2222-222222222222");
      assertEquals(call.params[3], "33333333-3333-3333-3333-333333333333");
      // payload & metadata are JSON-stringified
      assertEquals(typeof call.params[4], "string");
      assertEquals(typeof call.params[5], "string");
      assertEquals((call.params[4] as string).includes("Amoxicillin"), true);

      assertEquals(result.eventType, "prescription.signed");
      assertEquals(result.aggregateType, "prescription");
      assertEquals(result.status, "pending");
      assertEquals(result.retryCount, 0);
    } finally {
      stub.restore();
    }
  },
});

Deno.test({
  ...testOpts,
  name: "OutboxRepository.appendEvent — defaults missing fields cleanly",
  async fn() {
    const stub = stubPostgresQuery(() => ({ rows: [SAMPLE_ROW] }));

    try {
      const repo = new OutboxRepository();
      await repo.appendEvent({
        eventType: "prescription.draft_created",
        aggregateType: "prescription",
        aggregateId: "22222222-2222-2222-2222-222222222222",
      });

      const params = stub.captured[0].params;
      assertEquals(params[3], null); // tenantId
      assertEquals(params[4], "{}"); // payload defaults to empty object
      assertEquals(params[5], "{}"); // metadata
      assertEquals(params[6], null); // correlationId
    } finally {
      stub.restore();
    }
  },
});

Deno.test({
  ...testOpts,
  name: "OutboxRepository.claimBatch — uses FOR UPDATE SKIP LOCKED and flips status to publishing",
  async fn() {
    const stub = stubPostgresQuery((sql) => {
      if (sql.includes("FOR UPDATE SKIP LOCKED")) {
        return { rows: [SAMPLE_ROW] };
      }
      return { rows: [] };
    });

    try {
      const repo = new OutboxRepository();
      const batch = await repo.claimBatch(5);

      assertEquals(batch.length, 1);
      const call = stub.captured[0];
      assertEquals(call.sql.includes("FOR UPDATE SKIP LOCKED"), true);
      assertEquals(call.sql.includes("SET status = 'publishing'"), true);
      assertEquals(call.params[0], 5);
    } finally {
      stub.restore();
    }
  },
});

Deno.test({
  ...testOpts,
  name: "OutboxRepository.markPublished — sets status + published_at",
  async fn() {
    const stub = stubPostgresQuery(() => ({ rows: [] }));

    try {
      const repo = new OutboxRepository();
      await repo.markPublished("evt-1");

      const call = stub.captured[0];
      assertEquals(call.sql.includes("SET status = 'published'"), true);
      assertEquals(call.sql.includes("published_at = now()"), true);
      assertEquals(call.params[0], "evt-1");
    } finally {
      stub.restore();
    }
  },
});

Deno.test({
  ...testOpts,
  name: "OutboxRepository.markFailed — escalates to dead_letter after retry cap",
  async fn() {
    const stub = stubPostgresQuery(() => ({ rows: [] }));

    try {
      const repo = new OutboxRepository();
      await repo.markFailed("evt-2", "transport down");

      const call = stub.captured[0];
      assertEquals(call.sql.includes("retry_count = retry_count + 1"), true);
      assertEquals(call.sql.includes("'dead_letter'"), true);
      assertEquals(call.params[0], "evt-2");
      assertEquals(call.params[1], "transport down");
      assertEquals(call.params[2], OutboxRepository.DEAD_LETTER_AFTER_RETRIES);
    } finally {
      stub.restore();
    }
  },
});

Deno.test({
  ...testOpts,
  name: "OutboxRepository.markFailed — truncates very long error messages",
  async fn() {
    const stub = stubPostgresQuery(() => ({ rows: [] }));

    try {
      const repo = new OutboxRepository();
      const longMessage = "x".repeat(5000);
      await repo.markFailed("evt-3", longMessage);

      const errParam = stub.captured[0].params[1] as string;
      assertEquals(errParam.length, 4000);
    } finally {
      stub.restore();
    }
  },
});

Deno.test({
  ...testOpts,
  name: "OutboxRepository.releaseClaimed — no-ops on empty input, otherwise issues UPDATE",
  async fn() {
    const stub = stubPostgresQuery(() => ({ rows: [] }));

    try {
      const repo = new OutboxRepository();
      await repo.releaseClaimed([]);
      assertEquals(stub.captured.length, 0);

      await repo.releaseClaimed(["evt-1", "evt-2"]);
      assertEquals(stub.captured.length, 1);
      assertEquals(stub.captured[0].sql.includes("SET status = 'pending'"), true);
      assertEquals(stub.captured[0].params[0], ["evt-1", "evt-2"]);
    } finally {
      stub.restore();
    }
  },
});
