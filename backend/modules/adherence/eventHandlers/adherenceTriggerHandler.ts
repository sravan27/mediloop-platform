/**
 * AdherenceTriggerHandler — Phase B (PR 12).
 *
 * Outbox subscriber that turns `delivery.completed` events into
 * adherence snapshots. Choice 2.A says we are event-driven on this
 * trigger AND periodic via the sweep service — together they catch
 * both "normal completion" and "silent late patients".
 *
 * The handler is responsible for resolving the **order → refill_request
 * → recurring_plan** chain that the delivery payload doesn't include
 * directly. Once the plan id is known, it delegates to `AdherenceEngine`
 * for the actual scoring + persistence.
 *
 * Idempotency
 * -----------
 *   The engine's snapshot insert uses ON CONFLICT against the partial
 *   unique index on `(recurring_plan_id, triggered_by_outbox_id)`, so
 *   retries of the same `delivery.completed` row are safe. The
 *   handler itself is therefore stateless.
 *
 * Skip conditions (NOT errors)
 * ----------------------------
 *   - Order has no `refill_request_id` (a first-cycle dispense — no
 *     plan to score yet).
 *   - The refill_request points to a plan that has been cancelled
 *     mid-cycle.
 *   - The plan has no eligible consumption inputs (handled by the
 *     engine — it stamps an `unscored` snapshot, doesn't throw).
 *
 *   Skips are logged at `info`; errors bubble so the publisher
 *   retries with backoff.
 */

import { AdherenceEngine, adherenceEngine } from "../services/adherenceEngine.ts";
import {
  pharmacyOrderRepository,
  refillRequestRepository,
} from "../../prescriptions/repositories/index.ts";
import type {
  OutboxEventHandler,
  OutboxRecord,
} from "../../shared/events/outbox.types.ts";

const RELEVANT_EVENT_TYPES: ReadonlySet<string> = new Set([
  "delivery.completed",
]);

export interface AdherenceTriggerHandlerOptions {
  /** Used by tests to inject a recording fake engine. */
  engine?: AdherenceEngine;
  orderRepo?: typeof pharmacyOrderRepository;
  refillRepo?: typeof refillRequestRepository;
}

export function createAdherenceTriggerHandler(
  options: AdherenceTriggerHandlerOptions = {},
): OutboxEventHandler {
  const engine = options.engine ?? adherenceEngine;
  const orderRepo = options.orderRepo ?? pharmacyOrderRepository;
  const refillRepo = options.refillRepo ?? refillRequestRepository;

  return {
    name: "adherence.trigger.delivery_completed",
    supports(record: OutboxRecord): boolean {
      return RELEVANT_EVENT_TYPES.has(record.eventType);
    },
    async handle(record: OutboxRecord): Promise<void> {
      const orderId = record.payload?.orderId as string | undefined;
      if (!orderId) {
        console.warn(
          `[AdherenceTrigger] outbox=${record.id} delivery.completed had no orderId — skipping`,
        );
        return;
      }
      const order = await orderRepo.findById(orderId);
      if (!order) {
        // Skipping rather than throwing: a missing pharmacy_order row
        // is corruption-level and retrying won't fix it. Ops should
        // investigate via the warning log + outbox row id.
        console.warn(
          `[AdherenceTrigger] outbox=${record.id} order=${orderId} not found — skipping`,
        );
        return;
      }
      if (!order.refillRequestId) {
        // First-cycle order (no refill_request yet). Nothing to score.
        return;
      }
      const refill = await refillRepo.findById(order.refillRequestId);
      if (!refill) {
        console.warn(
          `[AdherenceTrigger] outbox=${record.id} refill=${order.refillRequestId} not found — skipping`,
        );
        return;
      }

      await engine.buildSnapshotForDelivery({
        outboxRecord: record,
        recurringPlanId: refill.recurringPlanId,
      });
    },
  };
}
