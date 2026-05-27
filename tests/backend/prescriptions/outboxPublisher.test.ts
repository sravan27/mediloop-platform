import { assertEquals } from "https://deno.land/std@0.224.0/assert/mod.ts";
import { OutboxPublisher } from "../../../backend/modules/shared/events/outboxPublisher.ts";
import { OutboxRepository } from "../../../backend/modules/shared/events/outboxRepository.ts";
import type {
  OutboxEventHandler,
  OutboxRecord,
} from "../../../backend/modules/shared/events/outbox.types.ts";

const testOpts = { sanitizeResources: false, sanitizeOps: false } as const;
function makeRecord(overrides: Partial<OutboxRecord> = {}): OutboxRecord {
  return {
    id: "evt-1",
    eventType: "prescription.signed",
    aggregateType: "prescription",
    aggregateId: "rx-1",
    tenantId: "tenant-1",
    payload: {},
    metadata: {},
    correlationId: null,
    status: "publishing",
    retryCount: 0,
    nextAttemptAt: new Date().toISOString(),
    lastError: null,
    createdAt: new Date().toISOString(),
    publishedAt: null,
    ...overrides,
  };
}

/**
 * In-memory fake repository. Avoids touching Postgres at all.
 */
class FakeRepo extends OutboxRepository {
  batches: OutboxRecord[][] = [];
  published: string[] = [];
  failed: Array<{ id: string; error: string }> = [];

  // deno-lint-ignore require-await
  override async claimBatch(_limit = 20): Promise<OutboxRecord[]> {
    return this.batches.shift() ?? [];
  }
  // deno-lint-ignore require-await
  override async markPublished(id: string): Promise<void> {
    this.published.push(id);
  }
  // deno-lint-ignore require-await
  override async markFailed(id: string, errorMessage: string): Promise<void> {
    this.failed.push({ id, error: errorMessage });
  }
}

Deno.test({
  ...testOpts,
  name: "OutboxPublisher.processOnce — returns 0 when there are no events",
  async fn() {
    const repo = new FakeRepo();
    const publisher = new OutboxPublisher({ repository: repo });

    const processed = await publisher.processOnce();
    assertEquals(processed, 0);
    assertEquals(repo.published.length, 0);
    assertEquals(repo.failed.length, 0);
  },
});

Deno.test({
  ...testOpts,
  name: "OutboxPublisher — marks event published when all interested handlers succeed",
  async fn() {
    const repo = new FakeRepo();
    repo.batches.push([makeRecord()]);

    const handled: string[] = [];
    const handler: OutboxEventHandler = {
      name: "test_handler_ok",
      supports: () => true,
      handle: (record) => {
        handled.push(record.id);
        return Promise.resolve();
      },
    };

    const publisher = new OutboxPublisher({ repository: repo });
    publisher.register(handler);

    const processed = await publisher.processOnce();

    assertEquals(processed, 1);
    assertEquals(handled, ["evt-1"]);
    assertEquals(repo.published, ["evt-1"]);
    assertEquals(repo.failed.length, 0);
  },
});

Deno.test({
  ...testOpts,
  name: "OutboxPublisher — marks event published with no error when NO handler is interested",
  async fn() {
    const repo = new FakeRepo();
    repo.batches.push([makeRecord()]);

    const handler: OutboxEventHandler = {
      name: "uninterested",
      supports: () => false,
      handle: () => Promise.reject(new Error("should not be called")),
    };

    const publisher = new OutboxPublisher({ repository: repo });
    publisher.register(handler);

    const processed = await publisher.processOnce();
    assertEquals(processed, 1);
    assertEquals(repo.published, ["evt-1"]);
    assertEquals(repo.failed.length, 0);
  },
});

Deno.test({
  ...testOpts,
  name: "OutboxPublisher — marks event failed when any handler throws, aggregates error messages",
  async fn() {
    const repo = new FakeRepo();
    repo.batches.push([makeRecord()]);

    const okHandler: OutboxEventHandler = {
      name: "ok_handler",
      supports: () => true,
      handle: () => Promise.resolve(),
    };
    const failHandler: OutboxEventHandler = {
      name: "fail_handler",
      supports: () => true,
      handle: () => Promise.reject(new Error("transport timeout")),
    };

    const publisher = new OutboxPublisher({ repository: repo });
    publisher.register(okHandler);
    publisher.register(failHandler);

    // Swallow the publisher's expected console.error noise.
    const origError = console.error;
    console.error = () => {};
    try {
      const processed = await publisher.processOnce();
      assertEquals(processed, 1);
      assertEquals(repo.published.length, 0);
      assertEquals(repo.failed.length, 1);
      assertEquals(repo.failed[0].id, "evt-1");
      assertEquals(repo.failed[0].error.includes("fail_handler"), true);
      assertEquals(repo.failed[0].error.includes("transport timeout"), true);
    } finally {
      console.error = origError;
    }
  },
});

Deno.test({
  ...testOpts,
  name: "OutboxPublisher.register — rejects duplicate handler names",
  async fn() {
    const repo = new FakeRepo();
    const publisher = new OutboxPublisher({ repository: repo });

    const handler: OutboxEventHandler = {
      name: "dup",
      supports: () => true,
      handle: () => Promise.resolve(),
    };

    const origWarn = console.warn;
    let warnings = 0;
    console.warn = () => warnings++;
    try {
      publisher.register(handler);
      publisher.register(handler);
      assertEquals(warnings, 1);
    } finally {
      console.warn = origWarn;
    }
  },
});

Deno.test({
  ...testOpts,
  name: "OutboxPublisher.start/stop — drains existing batch then exits cleanly",
  async fn() {
    const repo = new FakeRepo();
    repo.batches.push([makeRecord({ id: "evt-a" }), makeRecord({ id: "evt-b" })]);

    const handler: OutboxEventHandler = {
      name: "h",
      supports: () => true,
      handle: () => Promise.resolve(),
    };

    const publisher = new OutboxPublisher({
      repository: repo,
      idlePollMs: 5,
    });
    publisher.register(handler);

    publisher.start();
    // Give the loop one tick to pick up the batch.
    await new Promise((r) => setTimeout(r, 20));
    await publisher.stop();

    assertEquals(repo.published.sort(), ["evt-a", "evt-b"]);
  },
});
