import { OutboxRepository } from "./outboxRepository.ts";
import type { OutboxEventHandler, OutboxRecord } from "./outbox.types.ts";

export interface OutboxPublisherOptions {
  /** Polling interval when there are no events. Default 1000ms. */
  idlePollMs?: number;
  /** Max events claimed per cycle. Default 20. */
  batchSize?: number;
  /** Optional repository (allows test injection). */
  repository?: OutboxRepository;
}

/**
 * Background worker that drains `domain_event_outbox`.
 *
 * Lifecycle:
 *   const publisher = new OutboxPublisher();
 *   publisher.register(myHandler);
 *   publisher.start();           // fires-and-forgets the loop
 *   ...
 *   await publisher.stop();      // graceful: finishes the current batch
 *
 * For tests, prefer `processOnce()` over `start()` — it deterministically
 * drains exactly one batch and returns the count of events processed.
 *
 * The publisher itself does not know about WebSockets, FHIR, push providers,
 * email, etc. Handlers register themselves and the publisher just routes each
 * event to every handler that `supports()` it.
 */
export class OutboxPublisher {
  private readonly repository: OutboxRepository;
  private readonly handlers: OutboxEventHandler[] = [];
  private readonly idlePollMs: number;
  private readonly batchSize: number;

  private running = false;
  private loopPromise: Promise<void> | null = null;
  private stopRequested = false;

  constructor(options: OutboxPublisherOptions = {}) {
    this.repository = options.repository ?? new OutboxRepository();
    this.idlePollMs = options.idlePollMs ?? 1000;
    this.batchSize = options.batchSize ?? 20;
  }

  register(handler: OutboxEventHandler): void {
    if (this.handlers.find((h) => h.name === handler.name)) {
      console.warn(`[Outbox] Handler "${handler.name}" already registered.`);
      return;
    }
    this.handlers.push(handler);
  }

  unregister(handlerName: string): void {
    const idx = this.handlers.findIndex((h) => h.name === handlerName);
    if (idx >= 0) this.handlers.splice(idx, 1);
  }

  start(): void {
    if (this.running) return;
    this.running = true;
    this.stopRequested = false;
    this.loopPromise = this.runLoop();
  }

  async stop(): Promise<void> {
    if (!this.running) return;
    this.stopRequested = true;
    await this.loopPromise;
    this.running = false;
    this.loopPromise = null;
  }

  /**
   * Drain exactly one batch. Used by tests and by callers that prefer manual
   * scheduling (e.g. a Deno cron rather than an in-process loop).
   *
   * Returns the number of events dispatched in this batch (after handler
   * outcomes are recorded).
   */
  async processOnce(): Promise<number> {
    const batch = await this.repository.claimBatch(this.batchSize);
    if (batch.length === 0) return 0;

    for (const record of batch) {
      await this.dispatch(record);
    }
    return batch.length;
  }

  private async runLoop(): Promise<void> {
    while (!this.stopRequested) {
      try {
        const processed = await this.processOnce();
        if (processed === 0) {
          await sleep(this.idlePollMs);
        }
      } catch (err) {
        console.error(
          "[Outbox] Publisher loop error (will retry):",
          err instanceof Error ? err.message : err,
        );
        await sleep(this.idlePollMs);
      }
    }
  }

  private async dispatch(record: OutboxRecord): Promise<void> {
    const interested = this.handlers.filter((h) => h.supports(record));

    // No handler interested → event is informational only (still valid).
    // Marking it published prevents permanent re-claim.
    if (interested.length === 0) {
      await this.repository.markPublished(record.id);
      return;
    }

    const errors: string[] = [];
    for (const handler of interested) {
      try {
        await handler.handle(record);
      } catch (err) {
        const message = err instanceof Error ? err.message : String(err);
        errors.push(`${handler.name}: ${message}`);
        console.error(
          `[Outbox] Handler "${handler.name}" failed for event ${record.id} (${record.eventType}):`,
          err,
        );
      }
    }

    if (errors.length === 0) {
      await this.repository.markPublished(record.id);
    } else {
      await this.repository.markFailed(record.id, errors.join(" | "));
    }
  }
}

function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}
