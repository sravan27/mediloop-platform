/**
 * Phase 2 PR 3 — boot-time wiring for the prescription outbox publisher.
 *
 * Encapsulates everything `main.ts` needs to know about the publisher
 * lifecycle:
 *
 *   1. Construct a publisher with the configured polling interval
 *      (`OUTBOX_IDLE_POLL_MS`, default 1000ms).
 *   2. Register the FHIR MedicationRequest mirror handler. Future
 *      handlers (WebSocket broadcast, notifications, etc.) register
 *      here too.
 *   3. Start the polling loop (fire-and-forget — never blocks app boot).
 *   4. Install SIGINT / SIGTERM listeners that call `publisher.stop()`
 *      so an in-flight batch finishes before the process exits.
 *
 * The whole module is opt-in: callers explicitly invoke
 * `bootPrescriptionOutbox()` from `main.ts`. Tests can avoid the side
 * effects entirely by simply not importing it.
 *
 * Why a separate module?
 *   - Keeps the prescription handlers' registration logic next to the
 *     handlers themselves.
 *   - Makes the boot path easy to integration-test in isolation
 *     (e.g. "registering doesn't throw, start/stop is idempotent").
 *   - Lets us add an env-flag kill switch (`OUTBOX_PUBLISHER_DISABLED=1`)
 *     without polluting main.ts with conditionals.
 */

import { OutboxPublisher } from "../../shared/events/outboxPublisher.ts";
import { createFhirMirrorHandler } from "./fhirMirrorHandler.ts";
import { createPaymentRequestedNotificationHandler } from "./paymentRequestedNotificationHandler.ts";
import { createFhirMedicationDispenseHandler } from "./fhirMedicationDispenseHandler.ts";
import { createRecurringPlanNotificationHandler } from "./recurringPlanNotificationHandler.ts";
import { createRefillNotificationHandler } from "./refillNotificationHandler.ts";
import { createPharmacyShortageNotificationHandler } from "./pharmacyShortageNotificationHandler.ts";
import { createPharmacyTransferRequestNotificationHandler } from "./pharmacyTransferRequestNotificationHandler.ts";
import { createStockNotificationHandler } from "./stockNotificationHandler.ts";
import { createAdherenceTriggerHandler } from "../../adherence/eventHandlers/adherenceTriggerHandler.ts";
import { createFhirMedicationMirrorHandler } from "../../medication/eventHandlers/fhirMedicationMirrorHandler.ts";
import { createPrescriptionDocumentNotificationHandler } from "./prescriptionDocumentNotificationHandler.ts";
import { createPrescriptionLifecycleNotificationHandler } from "./prescriptionLifecycleNotificationHandler.ts";
import { createPrescriptionAttestedArtifactOutboxHandler } from "./prescriptionAttestedArtifactOutboxHandler.ts";
import type { OutboxEventHandler } from "../../shared/events/outbox.types.ts";

export interface PrescriptionOutboxRuntimeOptions {
  /**
   * When `true` (default unless `OUTBOX_PUBLISHER_DISABLED=1`), the
   * publisher loop starts on `start()`. Set to `false` in tests or
   * during a controlled-rollout window.
   */
  enabled?: boolean;
  /** Override the polling cadence. Default reads `OUTBOX_IDLE_POLL_MS`. */
  idlePollMs?: number;
  /**
   * Override the per-cycle batch size. Default reads
   * `OUTBOX_BATCH_SIZE` (fallback 20). Smaller values shorten
   * shutdown drain time.
   */
  batchSize?: number;
  /**
   * Inject extra handlers (used by tests or future modules). The FHIR
   * mirror handler is registered unconditionally.
   */
  extraHandlers?: OutboxEventHandler[];
  /**
   * Override the FHIR mirror handler factory (tests provide a fake).
   * Default uses the real `createFhirMirrorHandler()` with no options.
   */
  fhirMirrorHandler?: OutboxEventHandler;
  /**
   * Override the payment-requested notification handler (tests
   * inject a recording fake; production uses the real
   * notificationService-backed factory).
   */
  paymentRequestedHandler?: OutboxEventHandler;
  /**
   * Override the FHIR MedicationDispense mirror handler (tests
   * inject a recording fake; production uses the real
   * fhir-resourceLinks + HAPI POST/PUT-backed factory). Phase 2
   * PR 7 turned this from a stub into a real mirror.
   */
  fhirMedicationDispenseHandler?: OutboxEventHandler;
  /**
   * Override the recurring-plan lifecycle notification handler
   * (Phase 2 PR 10). Tests inject a recording fake; production
   * uses the real notificationService-backed factory.
   */
  recurringPlanNotificationHandler?: OutboxEventHandler;
  /**
   * Override the refill lifecycle notification handler (Phase 2
   * PR 10). Tests inject a recording fake; production uses the
   * real notificationService + topic-broadcast-backed factory.
   */
  refillNotificationHandler?: OutboxEventHandler;
  /** Override shortage notification handler (PR1). */
  pharmacyShortageNotificationHandler?: OutboxEventHandler;
  /** Override transfer request notification handler (PR3). */
  pharmacyTransferRequestNotificationHandler?: OutboxEventHandler;
  /** Override the low-stock notification handler (Phase 2 PR 11). */
  stockNotificationHandler?: OutboxEventHandler;
  /**
   * Override the adherence trigger handler (Phase B / PR 12 —
   * subscribes to `delivery.completed`, builds an adherence
   * snapshot). Tests inject a recording fake; production uses the
   * default `createAdherenceTriggerHandler()`.
   */
  adherenceTriggerHandler?: OutboxEventHandler;
  /**
   * Override the medication catalog FHIR mirror handler (Phase 2 PR 3).
   */
  fhirMedicationMirrorHandler?: OutboxEventHandler;
  /** Override uploaded-prescription attestation notification handler. */
  prescriptionDocumentNotificationHandler?: OutboxEventHandler;
  /** Override signed / routed prescription notification handler. */
  prescriptionLifecycleNotificationHandler?: OutboxEventHandler;
  /** Override attested upload artifact builder handler (H-track). */
  prescriptionAttestedArtifactHandler?: OutboxEventHandler;
}

export interface PrescriptionOutboxRuntime {
  publisher: OutboxPublisher;
  /** Idempotent start — calling twice is a no-op. */
  start: () => void;
  /** Awaits in-flight batch then stops the polling loop. */
  stop: () => Promise<void>;
}

/**
 * Default factory used by `main.ts`. Reads env, registers handlers,
 * returns a runtime with start/stop. Does NOT install signal listeners —
 * that's the caller's responsibility so tests can drive shutdown
 * deterministically.
 */
export function createPrescriptionOutboxRuntime(
  options: PrescriptionOutboxRuntimeOptions = {},
): PrescriptionOutboxRuntime {
  const envDisabled = Deno.env.get("OUTBOX_PUBLISHER_DISABLED") === "1";
  const enabled = options.enabled ?? !envDisabled;

  const idlePollMs = options.idlePollMs ??
    Number(Deno.env.get("OUTBOX_IDLE_POLL_MS") ?? "1000");
  const batchSize = options.batchSize ??
    Number(Deno.env.get("OUTBOX_BATCH_SIZE") ?? "20");

  const publisher = new OutboxPublisher({
    idlePollMs,
    batchSize,
  });

  const handlers: OutboxEventHandler[] = [
    options.fhirMirrorHandler ?? createFhirMirrorHandler(),
    options.paymentRequestedHandler ??
      createPaymentRequestedNotificationHandler(),
    options.fhirMedicationDispenseHandler ??
      createFhirMedicationDispenseHandler(),
    options.recurringPlanNotificationHandler ??
      createRecurringPlanNotificationHandler(),
    options.refillNotificationHandler ?? createRefillNotificationHandler(),
    options.pharmacyShortageNotificationHandler ??
      createPharmacyShortageNotificationHandler(),
    options.pharmacyTransferRequestNotificationHandler ??
      createPharmacyTransferRequestNotificationHandler(),
    options.stockNotificationHandler ?? createStockNotificationHandler(),
    options.adherenceTriggerHandler ?? createAdherenceTriggerHandler(),
    options.fhirMedicationMirrorHandler ?? createFhirMedicationMirrorHandler(),
    options.prescriptionDocumentNotificationHandler ??
      createPrescriptionDocumentNotificationHandler(),
    options.prescriptionLifecycleNotificationHandler ??
      createPrescriptionLifecycleNotificationHandler(),
    options.prescriptionAttestedArtifactHandler ??
      createPrescriptionAttestedArtifactOutboxHandler(),
    ...(options.extraHandlers ?? []),
  ];
  for (const handler of handlers) {
    publisher.register(handler);
  }

  let started = false;

  return {
    publisher,
    start() {
      if (!enabled) {
        console.info(
          "[Outbox] Publisher disabled (OUTBOX_PUBLISHER_DISABLED=1); start() is a no-op",
        );
        return;
      }
      if (started) return;
      started = true;
      console.info(
        "[Outbox] Starting prescription publisher loop",
        { idlePollMs, batchSize, handlers: handlers.map((h) => h.name) },
      );
      publisher.start();
    },
    async stop() {
      if (!started) return;
      console.info("[Outbox] Stopping prescription publisher loop (graceful)");
      await publisher.stop();
      started = false;
      console.info("[Outbox] Publisher loop stopped");
    },
  };
}

/**
 * Install SIGINT / SIGTERM handlers that call `runtime.stop()` before
 * the process exits. SIGTERM is only available on Linux/macOS — on
 * Windows we register SIGINT (Ctrl-C) only and rely on the runtime to
 * also call `stop()` from a Deno `unload` listener.
 *
 * The returned `dispose()` function unwinds the listeners (used by
 * tests to prevent leaks across test runs).
 */
export function installOutboxShutdownHooks(
  runtime: PrescriptionOutboxRuntime,
): () => void {
  let stopping = false;

  const handler = () => {
    if (stopping) return;
    stopping = true;
    // We deliberately don't await here — Deno's signal handler is sync.
    // The `stop()` resolves the in-flight batch; if the process is then
    // exited externally, that's fine — events stay claimed and will be
    // re-released by the next worker boot (publisher releases on init).
    runtime.stop().catch((err) => {
      console.error("[Outbox] Error during signal shutdown:", err);
    });
  };

  Deno.addSignalListener("SIGINT", handler);
  let removeTerm: (() => void) | null = null;
  try {
    Deno.addSignalListener("SIGTERM", handler);
    removeTerm = () => Deno.removeSignalListener("SIGTERM", handler);
  } catch {
    // SIGTERM is not supported on Windows — silently skip.
  }

  // `unload` fires on `Deno.exit(0)` and on normal process termination.
  const unloadHandler = () => {
    if (stopping) return;
    stopping = true;
    // We can't await inside `unload`, but kicking off `.stop()` lets the
    // current batch try to finish before the event loop terminates.
    runtime.stop().catch(() => {});
  };
  globalThis.addEventListener("unload", unloadHandler);

  return () => {
    Deno.removeSignalListener("SIGINT", handler);
    removeTerm?.();
    globalThis.removeEventListener("unload", unloadHandler);
  };
}
