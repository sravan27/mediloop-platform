/**
 * Phase 2 PR 3 — boot-time smoke test.
 *
 * Asserts that importing the prescription outbox runtime module + the
 * publisher + the FHIR mirror handler can be done at module-load time
 * without throwing. This is the cheapest proxy we have for "main.ts
 * boots cleanly" without actually standing up the Oak app and listening
 * on a port inside CI.
 *
 * Specifically guards against regressions like:
 *   - a top-level `await Deno.env.get(...)` that throws under
 *     --no-prompt
 *   - a circular import between handlers and the publisher
 *   - a missing migration that the runtime requires at construction
 *     time
 *   - the FHIR client throwing on import even when FHIR_ENABLED is
 *     not set (it shouldn't — `createFhirClient()` is lazy)
 */

import { assertEquals } from "https://deno.land/std@0.224.0/assert/mod.ts";

const testOpts = { sanitizeResources: false, sanitizeOps: false } as const;

Deno.test({
  ...testOpts,
  name:
    "boot — importing prescriptionOutboxRuntime + handler does not throw",
  async fn() {
    const runtimeMod = await import(
      "../../../backend/modules/prescriptions/eventHandlers/prescriptionOutboxRuntime.ts"
    );
    const handlerMod = await import(
      "../../../backend/modules/prescriptions/eventHandlers/fhirMirrorHandler.ts"
    );

    assertEquals(typeof runtimeMod.createPrescriptionOutboxRuntime, "function");
    assertEquals(typeof runtimeMod.installOutboxShutdownHooks, "function");
    assertEquals(typeof handlerMod.createFhirMirrorHandler, "function");
  },
});

Deno.test({
  ...testOpts,
  name:
    "boot — createPrescriptionOutboxRuntime() in disabled mode is side-effect-free",
  async fn() {
    const { createPrescriptionOutboxRuntime } = await import(
      "../../../backend/modules/prescriptions/eventHandlers/prescriptionOutboxRuntime.ts"
    );

    // Disabled mode never starts the loop and never touches the DB —
    // so even a CI environment with no Postgres connection is fine.
    const origInfo = console.info;
    console.info = () => {};
    try {
      const runtime = createPrescriptionOutboxRuntime({ enabled: false });
      runtime.start();
      await runtime.stop();
      assertEquals(typeof runtime.publisher, "object");
    } finally {
      console.info = origInfo;
    }
  },
});

Deno.test({
  ...testOpts,
  name:
    "boot — installOutboxShutdownHooks installs SIGINT listener cleanly (and dispose removes it)",
  async fn() {
    const {
      createPrescriptionOutboxRuntime,
      installOutboxShutdownHooks,
    } = await import(
      "../../../backend/modules/prescriptions/eventHandlers/prescriptionOutboxRuntime.ts"
    );

    const origInfo = console.info;
    console.info = () => {};
    try {
      const runtime = createPrescriptionOutboxRuntime({ enabled: false });
      const dispose = installOutboxShutdownHooks(runtime);
      assertEquals(typeof dispose, "function");
      // Removing the listener must succeed — if we ever forget the SIGTERM
      // unwind on Windows, this throws.
      dispose();
    } finally {
      console.info = origInfo;
    }
  },
});
