/**
 * Privacy assertions across the prescription-platform lifecycle.
 */

import {
  assert,
  assertEquals,
} from "https://deno.land/std@0.224.0/assert/mod.ts";
import {
  assertNoPrivacyLeaks,
  buildPlatformHarness,
  PLATFORM_IDS,
  PlatformStore,
  runPlatformLifecycle,
} from "../../utils/prescriptionPlatformStore.ts";

const testOpts = { sanitizeResources: false, sanitizeOps: false } as const;

const ALLOWED_DELIVERY_SCAN_KEYS = new Set([
  "packageReference",
  "deliveryStatus",
  "recipientType",
  "recipientName",
  "transitionedAt",
]);

Deno.test(
  "privacy: delivery scan response is minimal (5 fields, no medical data)",
  testOpts,
  async () => {
    const store = new PlatformStore();
    const harness = buildPlatformHarness(store);
    await runPlatformLifecycle(harness, { stopAfter: "seal_package" });

    const scan = await harness.deliveryService.handleScan(
      harness.actors.deliveryCaller,
      {
        token: store.lastSealRawToken!,
        intent: "pickup",
      },
    );

    const keys = Object.keys(scan).sort();
    assertEquals(keys.length, ALLOWED_DELIVERY_SCAN_KEYS.size);
    for (const k of keys) {
      assert(ALLOWED_DELIVERY_SCAN_KEYS.has(k), `unexpected scan field: ${k}`);
    }
    assertNoPrivacyLeaks(scan, "delivery scan pickup");
  },
);

Deno.test(
  "privacy: getPackage after seal never returns raw delivery token",
  testOpts,
  async () => {
    const store = new PlatformStore();
    const harness = buildPlatformHarness(store);
    await runPlatformLifecycle(harness);

    const view = await harness.packagingService.getPackage(
      harness.actors.pharmacist,
      PLATFORM_IDS.PACKAGE_ID,
    );

    const viewJson = JSON.stringify(view);
    assert(!viewJson.includes("mlp-"), "getPackage must not expose raw delivery token");
    assert(
      !("rawToken" in view),
      "getPackage must not expose rawToken",
    );
    assert(
      !("qrPayload" in view),
      "getPackage must not expose qrPayload",
    );
  },
);

Deno.test(
  "privacy: official QR ref stays out of lifecycle-facing payloads",
  testOpts,
  async () => {
    const store = new PlatformStore();
    const harness = buildPlatformHarness(store);
    await runPlatformLifecycle(harness);

    const outboxJson = JSON.stringify(store.outbox);
    assert(!outboxJson.includes("qr-payload-ref-secret"));
    assert(!outboxJson.includes("PRIVATE clinical note"));
    assert(!outboxJson.includes("OFFICIAL-123"));

    // DB row may carry the ref; services must not echo it post-seal.
    assertEquals(
      store.rx?.officialPrescriptionQrPayloadRef,
      "qr-payload-ref-secret",
    );
    const pkgView = await harness.packagingService.getPackage(
      harness.actors.pharmacist,
      PLATFORM_IDS.PACKAGE_ID,
    );
    const pkgJson = JSON.stringify(pkgView);
    assert(!pkgJson.includes("mlp-"), "getPackage must not expose raw delivery token");
    assert(!pkgJson.includes("qr-payload-ref-secret"));
  },
);
