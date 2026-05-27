/**
 * Phase 2 PR 8 — unit tests for PackagingService.
 *
 * Everything below the service is stubbed: PackageRepository,
 * DeliveryRepository, PharmacyOrderRepository, OutboxRepository,
 * and `withTransaction`. We exercise the orchestrator in isolation
 * and cover:
 *
 *   - createPackage: happy path, wrong tenant, order not paid,
 *     1:1 already-exists, TOCTOU race inside the tx
 *   - sealPackage: happy path returns raw token ONCE, wrong tenant,
 *     wrong package status, order no longer paid, TTL override
 *     (positive, negative, > 30-day cap)
 *   - getPackage: returns delivery only when sealed-or-later;
 *     never surfaces raw token
 *   - role/actor guards: missing user, missing tenant, wrong role
 */

import { assert, assertEquals, assertRejects } from "https://deno.land/std@0.224.0/assert/mod.ts";
import { PackagingService } from "../../../backend/modules/prescriptions/services/packagingService.ts";
import { PrescriptionServiceError } from "../../../backend/modules/prescriptions/services/errors.ts";
import type {
  Delivery,
  Package,
  PharmacyOrder,
} from "../../../backend/modules/prescriptions/types/index.ts";
import type { QueryRunner } from "../../../backend/shared/services/transaction.ts";
import type { PrescriptionActor } from "../../../backend/modules/prescriptions/services/prescriptionService.ts";

const testOpts = { sanitizeResources: false, sanitizeOps: false } as const;

const TENANT = "11111111-1111-4111-8111-111111111111";
const OTHER_TENANT = "22222222-2222-4222-8222-222222222222";
const ORDER_ID = "33333333-3333-4333-8333-333333333333";
const PACKAGE_ID = "44444444-4444-4444-8444-444444444444";
const DELIVERY_ID = "55555555-5555-4555-8555-555555555555";

const PHARMACIST_ACTOR: PrescriptionActor = {
  userId: "user-1",
  role: "pharmacist",
  tenantId: TENANT,
  membershipId: "membership-1",
};
function fakeOrder(overrides: Partial<PharmacyOrder> = {}): PharmacyOrder {
  return {
    id: ORDER_ID,
    prescriptionId: "rx-1",
    refillRequestId: null,
    pharmacyTenantId: TENANT,
    createdByMembershipId: null,
    patientId: "patient-1",
    status: "paid",
    partialOrderReason: null,
    paymentId: null,
    totalAmount: 75,
    reimbursedAmount: 0,
    patientDueAmount: 75,
    currencyCode: "EUR",
    assembledAt: null,
    assembledByMembershipId: null,
    lockedForPaymentAt: null,
    lockedByMembershipId: null,
    createdAt: "2026-05-13T04:00:00.000Z",
    updatedAt: "2026-05-13T05:00:00.000Z",
    paidAt: "2026-05-13T05:30:00.000Z",
    cancelledAt: null,
    cancellationReason: null,
    ...overrides,
  };
}

function fakePackage(overrides: Partial<Package> = {}): Package {
  return {
    id: PACKAGE_ID,
    orderId: ORDER_ID,
    pharmacyTenantId: TENANT,
    packageReference: "PKG-2026-AB12CD",
    status: "created",
    packedByUserId: null,
    sealedAt: null,
    tamperEvidentSealCode: null,
    temperatureRequirement: "room_temperature",
    metadata: {},
    createdAt: "2026-05-13T05:30:00.000Z",
    updatedAt: "2026-05-13T05:30:00.000Z",
    ...overrides,
  };
}

function fakeDelivery(overrides: Partial<Delivery> = {}): Delivery {
  return {
    id: DELIVERY_ID,
    orderId: ORDER_ID,
    packageId: PACKAGE_ID,
    deliveryProviderId: null,
    assignedCourierUserId: null,
    assignedByUserId: null,
    assignedAt: null,
    assignmentConfirmedAt: null,
    serviceLevel: null,
    promisedBy: null,
    slaAcceptedAt: null,
    slaStatus: null,
    status: "pending_assignment",
    deliveryVerificationTokenHash: "abc123",
    tokenExpiresAt: "2026-05-27T05:30:00.000Z",
    deliveryQrFileId: null,
    recipientType: "patient",
    recipientName: null,
    recipientVerifiedAt: null,
    pickedUpAt: null,
    deliveredAt: null,
    failedAt: null,
    failureReason: null,
    metadata: {},
    createdAt: "2026-05-13T05:30:00.000Z",
    updatedAt: "2026-05-13T05:30:00.000Z",
    ...overrides,
  };
}

interface Calls {
  packageCreate: number;
  packageFindByOrderId: number;
  packageFindById: number;
  packageMarkSealed: number;
  deliveryCreate: number;
  deliveryFindByPackageId: number;
  deliveryMarkReturnedToPharmacy: number;
  orderFindById: number;
  outbox: Array<{ eventType: string; aggregateId: string }>;
  outboxPayloads: Array<Record<string, unknown>>;
  tx: number;
}

function makeService(opts: {
  order?: PharmacyOrder | null;
  existingPackage?: Package | null;
  existingPackageInsideTx?: Package | null;
  packageById?: Package | null;
  markSealedReturns?: Package | null;
  delivery?: Delivery | null;
  /** Return value of `deliveryRepo.markReturnedToPharmacy`. Null
   *  simulates a guarded-UPDATE-missed race (driver picked up
   *  between the read and the re-seal). */
  markReturnedToPharmacyReturns?: Delivery | null;
  /** Override what `deliveryRepo.findById` returns after a missed
   *  `markReturnedToPharmacy` so the conflict carries the real
   *  current status. */
  deliveryFindByIdReturns?: Delivery | null;
} = {}): { service: PackagingService; calls: Calls } {
  const calls: Calls = {
    packageCreate: 0,
    packageFindByOrderId: 0,
    packageFindById: 0,
    packageMarkSealed: 0,
    deliveryCreate: 0,
    deliveryFindByPackageId: 0,
    deliveryMarkReturnedToPharmacy: 0,
    orderFindById: 0,
    outbox: [],
    outboxPayloads: [],
    tx: 0,
  };

  let findByOrderIdCallCount = 0;

  const packageRepo = {
    create: (input: { orderId: string }) => {
      calls.packageCreate++;
      return Promise.resolve(fakePackage({
        orderId: input.orderId,
      }));
    },
    findById: () => {
      calls.packageFindById++;
      return Promise.resolve(opts.packageById ?? null);
    },
    findByOrderId: () => {
      findByOrderIdCallCount++;
      calls.packageFindByOrderId++;
      // Second call (inside tx) honours `existingPackageInsideTx`
      // for the TOCTOU race scenario.
      if (findByOrderIdCallCount >= 2) {
        return Promise.resolve(opts.existingPackageInsideTx ?? null);
      }
      return Promise.resolve(opts.existingPackage ?? null);
    },
    markSealed: () => {
      calls.packageMarkSealed++;
      return Promise.resolve(opts.markSealedReturns ?? null);
    },
    transitionStatus: () => Promise.resolve(null),
  } as unknown as ConstructorParameters<typeof PackagingService>[0];

  const deliveryRepo = {
    create: () => {
      calls.deliveryCreate++;
      return Promise.resolve(fakeDelivery());
    },
    findById: () => Promise.resolve(opts.deliveryFindByIdReturns ?? null),
    findByPackageId: () => {
      calls.deliveryFindByPackageId++;
      return Promise.resolve(opts.delivery ?? null);
    },
    markReturnedToPharmacy: () => {
      calls.deliveryMarkReturnedToPharmacy++;
      return Promise.resolve(opts.markReturnedToPharmacyReturns ?? null);
    },
  } as unknown as ConstructorParameters<typeof PackagingService>[1];

  const orderRepo = {
    findById: () => {
      calls.orderFindById++;
      return Promise.resolve(opts.order === undefined ? fakeOrder() : opts.order);
    },
  } as unknown as ConstructorParameters<typeof PackagingService>[2];

  const outbox = {
    appendEvent: (input: {
      eventType: string;
      aggregateId: string;
      payload?: Record<string, unknown>;
    }) => {
      calls.outbox.push({
        eventType: input.eventType,
        aggregateId: input.aggregateId,
      });
      calls.outboxPayloads.push(input.payload ?? {});
      return Promise.resolve(undefined as unknown);
    },
  } as unknown as ConstructorParameters<typeof PackagingService>[3];

  const tx = (async <T>(fn: (r: QueryRunner) => Promise<T>) => {
    calls.tx++;
    return await fn({} as QueryRunner);
  }) as unknown as ConstructorParameters<typeof PackagingService>[4];

  const refGen = () => "PKG-2026-TESTAB";

  const service = new PackagingService(
    packageRepo,
    deliveryRepo,
    orderRepo,
    outbox,
    tx,
    refGen,
  );

  return { service, calls };
}

// =============================================================
// createPackage
// =============================================================

Deno.test("createPackage — happy path: inserts row + emits package.created", testOpts, async () => {
  const { service, calls } = makeService();
  const pkg = await service.createPackage(PHARMACIST_ACTOR, ORDER_ID, {});

  assertEquals(pkg.orderId, ORDER_ID);
  assertEquals(calls.packageCreate, 1);
  assertEquals(calls.tx, 1);
  assertEquals(calls.outbox.length, 1);
  assertEquals(calls.outbox[0].eventType, "package.created");
});

Deno.test("createPackage — order from another tenant returns 404 (no leak)", testOpts, async () => {
  const { service } = makeService({
    order: fakeOrder({ pharmacyTenantId: OTHER_TENANT }),
  });

  const err = await assertRejects(
    () => service.createPackage(PHARMACIST_ACTOR, ORDER_ID, {}),
    PrescriptionServiceError,
  );
  assertEquals((err as PrescriptionServiceError).status, 404);
  assertEquals((err as PrescriptionServiceError).code, "order_not_found");
});

Deno.test("createPackage — order missing -> 404", testOpts, async () => {
  const { service } = makeService({ order: null });
  const err = await assertRejects(
    () => service.createPackage(PHARMACIST_ACTOR, ORDER_ID, {}),
    PrescriptionServiceError,
  );
  assertEquals((err as PrescriptionServiceError).status, 404);
});

Deno.test("createPackage — order not paid -> 409 invalid_order_status", testOpts, async () => {
  const { service } = makeService({
    order: fakeOrder({ status: "awaiting_payment" }),
  });
  const err = await assertRejects(
    () => service.createPackage(PHARMACIST_ACTOR, ORDER_ID, {}),
    PrescriptionServiceError,
  );
  assertEquals((err as PrescriptionServiceError).status, 409);
  assertEquals((err as PrescriptionServiceError).code, "invalid_order_status");
});

Deno.test("createPackage — second create is rejected 409 package_already_exists", testOpts, async () => {
  const { service, calls } = makeService({ existingPackage: fakePackage() });

  const err = await assertRejects(
    () => service.createPackage(PHARMACIST_ACTOR, ORDER_ID, {}),
    PrescriptionServiceError,
  );
  assertEquals((err as PrescriptionServiceError).status, 409);
  assertEquals((err as PrescriptionServiceError).code, "package_already_exists");
  assertEquals(calls.packageCreate, 0);
  assertEquals(calls.outbox.length, 0);
});

Deno.test("createPackage — TOCTOU race: pre-tx empty, in-tx finds row -> 409", testOpts, async () => {
  const { service, calls } = makeService({
    existingPackage: null,
    existingPackageInsideTx: fakePackage(),
  });

  const err = await assertRejects(
    () => service.createPackage(PHARMACIST_ACTOR, ORDER_ID, {}),
    PrescriptionServiceError,
  );
  assertEquals((err as PrescriptionServiceError).code, "package_already_exists");
  assertEquals(calls.tx, 1);
  assertEquals(calls.packageCreate, 0);
});

Deno.test("createPackage — wrong role rejected with 403", testOpts, async () => {
  const { service } = makeService();
  const err = await assertRejects(
    () =>
      service.createPackage(
        { ...PHARMACIST_ACTOR, role: "patient" },
        ORDER_ID,
        {},
      ),
    PrescriptionServiceError,
  );
  assertEquals((err as PrescriptionServiceError).status, 403);
});

Deno.test("createPackage — missing actor tenant rejected with 403", testOpts, async () => {
  const { service } = makeService();
  const err = await assertRejects(
    () =>
      service.createPackage(
        { ...PHARMACIST_ACTOR, tenantId: "" },
        ORDER_ID,
        {},
      ),
    PrescriptionServiceError,
  );
  assertEquals((err as PrescriptionServiceError).status, 403);
});

Deno.test("createPackage — bad order id format returns 400", testOpts, async () => {
  const { service } = makeService();
  const err = await assertRejects(
    () => service.createPackage(PHARMACIST_ACTOR, "not-a-uuid", {}),
    PrescriptionServiceError,
  );
  assertEquals((err as PrescriptionServiceError).status, 400);
});

// =============================================================
// sealPackage
// =============================================================

Deno.test("sealPackage — happy path returns rawToken + qrPayload + expiry, emits package.sealed", testOpts, async () => {
  const sealed = fakePackage({
    status: "sealed",
    sealedAt: "2026-05-13T06:00:00.000Z",
    packedByUserId: "user-1",
    metadata: { recipientTypeAtCreate: "patient" },
  });
  const { service, calls } = makeService({
    packageById: fakePackage({ status: "created" }),
    markSealedReturns: sealed,
  });

  const result = await service.sealPackage(PHARMACIST_ACTOR, PACKAGE_ID, {});

  // Raw token surfaced exactly once here.
  assertEquals(typeof result.rawToken, "string");
  assert(result.rawToken.startsWith("mlp-"));
  assertEquals(result.rawToken, result.qrPayload);
  assertEquals(typeof result.tokenExpiresAt, "string");
  assertEquals(result.package.status, "sealed");
  assertEquals(calls.outbox.length, 1);
  assertEquals(calls.outbox[0].eventType, "package.sealed");
});

Deno.test("sealPackage — outbox payload deliberately omits rawToken", testOpts, async () => {
  const sealed = fakePackage({
    status: "sealed",
    sealedAt: "2026-05-13T06:00:00.000Z",
    packedByUserId: "user-1",
  });
  let capturedPayload: Record<string, unknown> | null = null;

  // Custom outbox capture so we can inspect the payload bytes.
  const calls = {
    tx: 0,
  };
  const packageRepo = {
    create: () => Promise.resolve(fakePackage()),
    findById: () => Promise.resolve(fakePackage({ status: "created" })),
    findByOrderId: () => Promise.resolve(null),
    markSealed: () => Promise.resolve(sealed),
    transitionStatus: () => Promise.resolve(null),
  } as unknown as ConstructorParameters<typeof PackagingService>[0];
  const deliveryRepo = {
    create: () => Promise.resolve(fakeDelivery()),
    findById: () => Promise.resolve(null),
    findByPackageId: () => Promise.resolve(null),
  } as unknown as ConstructorParameters<typeof PackagingService>[1];
  const orderRepo = {
    findById: () => Promise.resolve(fakeOrder()),
  } as unknown as ConstructorParameters<typeof PackagingService>[2];
  const outbox = {
    appendEvent: (input: { payload?: Record<string, unknown> }) => {
      capturedPayload = input.payload ?? {};
      return Promise.resolve(undefined as unknown);
    },
  } as unknown as ConstructorParameters<typeof PackagingService>[3];
  const tx = (async <T>(fn: (r: QueryRunner) => Promise<T>) => {
    calls.tx++;
    return await fn({} as QueryRunner);
  }) as unknown as ConstructorParameters<typeof PackagingService>[4];

  const service = new PackagingService(
    packageRepo,
    deliveryRepo,
    orderRepo,
    outbox,
    tx,
    () => "PKG-2026-X",
  );
  const result = await service.sealPackage(PHARMACIST_ACTOR, PACKAGE_ID, {});

  assert(capturedPayload !== null);
  const keys = Object.keys(capturedPayload!).sort();
  assert(!keys.includes("rawToken"));
  assert(!keys.includes("token"));
  // Hash is also intentionally absent from the outbox payload —
  // the delivery row already carries it; we don't want it
  // re-exposed to every event consumer.
  assert(!keys.includes("deliveryVerificationTokenHash"));
  // But the expiry is present so downstream notifications can
  // reason about token freshness.
  assert(keys.includes("tokenExpiresAt"));
  assert(result.rawToken.length > 0);
});

Deno.test("sealPackage — package from another tenant returns 404", testOpts, async () => {
  const { service } = makeService({
    packageById: fakePackage({ pharmacyTenantId: OTHER_TENANT }),
  });
  const err = await assertRejects(
    () => service.sealPackage(PHARMACIST_ACTOR, PACKAGE_ID, {}),
    PrescriptionServiceError,
  );
  assertEquals((err as PrescriptionServiceError).status, 404);
  assertEquals((err as PrescriptionServiceError).code, "package_not_found");
});

Deno.test("sealPackage — order no longer paid -> 409 invalid_order_status", testOpts, async () => {
  const { service } = makeService({
    packageById: fakePackage({ status: "created" }),
    order: fakeOrder({ status: "cancelled" }),
  });
  const err = await assertRejects(
    () => service.sealPackage(PHARMACIST_ACTOR, PACKAGE_ID, {}),
    PrescriptionServiceError,
  );
  assertEquals((err as PrescriptionServiceError).status, 409);
  assertEquals((err as PrescriptionServiceError).code, "invalid_order_status");
});

Deno.test("sealPackage — already sealed with VALID (unexpired) token -> 409 package_already_sealed", testOpts, async () => {
  const farFuture = new Date(Date.now() + 7 * 24 * 60 * 60 * 1000).toISOString();
  const { service } = makeService({
    packageById: fakePackage({ status: "sealed" }),
    delivery: fakeDelivery({ tokenExpiresAt: farFuture }),
  });

  const err = await assertRejects(
    () => service.sealPackage(PHARMACIST_ACTOR, PACKAGE_ID, {}),
    PrescriptionServiceError,
  );
  assertEquals((err as PrescriptionServiceError).status, 409);
  assertEquals((err as PrescriptionServiceError).code, "package_already_sealed");
});

Deno.test("sealPackage — package in non-(created|sealed) status -> 409 invalid_package_status", testOpts, async () => {
  const { service } = makeService({
    packageById: fakePackage({ status: "delivered" }),
  });

  const err = await assertRejects(
    () => service.sealPackage(PHARMACIST_ACTOR, PACKAGE_ID, {}),
    PrescriptionServiceError,
  );
  assertEquals((err as PrescriptionServiceError).status, 409);
  assertEquals((err as PrescriptionServiceError).code, "invalid_package_status");
});

// =============================================================
// sealPackage — re-seal after token expiry
// =============================================================

Deno.test("sealPackage — re-seal happy path: expired token + pre-pickup delivery -> new token, package.sealed { reseal: true }", testOpts, async () => {
  const expiredIso =
    new Date(Date.now() - 24 * 60 * 60 * 1000).toISOString();
  const stale = fakeDelivery({
    tokenExpiresAt: expiredIso,
    status: "pending_assignment",
  });

  const { service, calls } = makeService({
    packageById: fakePackage({
      status: "sealed",
      sealedAt: "2026-04-29T06:00:00.000Z",
      packedByUserId: "user-1",
      metadata: { recipientTypeAtCreate: "patient" },
    }),
    delivery: stale,
    markReturnedToPharmacyReturns: { ...stale, status: "returned_to_pharmacy" },
  });

  const result = await service.sealPackage(PHARMACIST_ACTOR, PACKAGE_ID, {});

  // Fresh token issued and surfaced exactly once.
  assertEquals(typeof result.rawToken, "string");
  assert(result.rawToken.startsWith("mlp-"));
  assertEquals(result.rawToken, result.qrPayload);

  // Package row NOT re-stamped — sealed_at keeps the original date.
  assertEquals(result.package.sealedAt, "2026-04-29T06:00:00.000Z");

  // Old delivery was invalidated; a new delivery row was created.
  assertEquals(calls.deliveryMarkReturnedToPharmacy, 1);
  assertEquals(calls.deliveryCreate, 1);
  // packageRepo.markSealed must NOT be called on the re-seal path.
  assertEquals(calls.packageMarkSealed, 0);

  // Outbox event still package.sealed, but flagged reseal:true with
  // a supersedesDeliveryId pointer so consumers can reconcile.
  assertEquals(calls.outbox.length, 1);
  assertEquals(calls.outbox[0].eventType, "package.sealed");
  const payload = calls.outboxPayloads[0];
  assertEquals(payload.reseal, true);
  assertEquals(payload.supersedesDeliveryId, stale.id);
  // Defensive: still no raw token in the payload.
  assert(!Object.keys(payload).includes("rawToken"));
  assert(!Object.keys(payload).includes("token"));
});

Deno.test("sealPackage — re-seal rejected when delivery already picked_up (409 delivery_in_progress)", testOpts, async () => {
  const expiredIso =
    new Date(Date.now() - 24 * 60 * 60 * 1000).toISOString();
  const { service } = makeService({
    packageById: fakePackage({ status: "sealed" }),
    delivery: fakeDelivery({
      tokenExpiresAt: expiredIso,
      status: "picked_up",
    }),
  });

  const err = await assertRejects(
    () => service.sealPackage(PHARMACIST_ACTOR, PACKAGE_ID, {}),
    PrescriptionServiceError,
  );
  assertEquals((err as PrescriptionServiceError).status, 409);
  assertEquals((err as PrescriptionServiceError).code, "delivery_in_progress");
});

Deno.test("sealPackage — re-seal rejected when guarded UPDATE misses (driver picked up between checks)", testOpts, async () => {
  const expiredIso =
    new Date(Date.now() - 24 * 60 * 60 * 1000).toISOString();
  const { service } = makeService({
    packageById: fakePackage({ status: "sealed" }),
    delivery: fakeDelivery({
      tokenExpiresAt: expiredIso,
      status: "pending_assignment",
    }),
    // Simulate the race: pre-tx check OKs the re-seal, but inside
    // the tx the guarded UPDATE returns null because the row
    // already transitioned to picked_up.
    markReturnedToPharmacyReturns: null,
    deliveryFindByIdReturns: fakeDelivery({ status: "picked_up" }),
  });

  const err = await assertRejects(
    () => service.sealPackage(PHARMACIST_ACTOR, PACKAGE_ID, {}),
    PrescriptionServiceError,
  );
  assertEquals((err as PrescriptionServiceError).status, 409);
  assertEquals((err as PrescriptionServiceError).code, "delivery_in_progress");
});

Deno.test("sealPackage — sealed package with NO delivery row -> 409 delivery_missing_for_sealed_package", testOpts, async () => {
  const { service } = makeService({
    packageById: fakePackage({ status: "sealed" }),
    delivery: null,
  });

  const err = await assertRejects(
    () => service.sealPackage(PHARMACIST_ACTOR, PACKAGE_ID, {}),
    PrescriptionServiceError,
  );
  assertEquals((err as PrescriptionServiceError).status, 409);
  assertEquals(
    (err as PrescriptionServiceError).code,
    "delivery_missing_for_sealed_package",
  );
});

Deno.test("sealPackage — invalid tokenTtlDays rejected with 400", testOpts, async () => {
  const { service } = makeService({
    packageById: fakePackage({ status: "created" }),
  });
  const err = await assertRejects(
    () =>
      service.sealPackage(PHARMACIST_ACTOR, PACKAGE_ID, { tokenTtlDays: 0 }),
    PrescriptionServiceError,
  );
  assertEquals((err as PrescriptionServiceError).status, 400);
});

Deno.test("sealPackage — tokenTtlDays over 30-day cap rejected with 400", testOpts, async () => {
  const { service } = makeService({
    packageById: fakePackage({ status: "created" }),
  });
  const err = await assertRejects(
    () =>
      service.sealPackage(PHARMACIST_ACTOR, PACKAGE_ID, { tokenTtlDays: 365 }),
    PrescriptionServiceError,
  );
  assertEquals((err as PrescriptionServiceError).status, 400);
  assertEquals((err as PrescriptionServiceError).code, "token_ttl_exceeds_cap");
});

Deno.test("sealPackage — tokenTtlDays=7 honoured, expiry ~7 days out", testOpts, async () => {
  const sealed = fakePackage({
    status: "sealed",
    sealedAt: "2026-05-13T06:00:00.000Z",
    packedByUserId: "user-1",
    metadata: { recipientTypeAtCreate: "patient" },
  });
  const { service } = makeService({
    packageById: fakePackage({ status: "created" }),
    markSealedReturns: sealed,
  });

  const before = Date.now();
  const result = await service.sealPackage(PHARMACIST_ACTOR, PACKAGE_ID, {
    tokenTtlDays: 7,
  });
  const expiresAt = Date.parse(result.tokenExpiresAt);
  const sevenDays = 7 * 24 * 60 * 60 * 1000;
  assert(expiresAt - before <= sevenDays + 5000);
  assert(expiresAt - before >= sevenDays - 5000);
});

// =============================================================
// getPackage
// =============================================================

Deno.test("getPackage — returns delivery when package is sealed", testOpts, async () => {
  const { service, calls } = makeService({
    packageById: fakePackage({ status: "sealed" }),
    delivery: fakeDelivery(),
  });
  const view = await service.getPackage(PHARMACIST_ACTOR, PACKAGE_ID);
  assertEquals(view.package.status, "sealed");
  assert(view.delivery !== null);
  assertEquals(calls.deliveryFindByPackageId, 1);
});

Deno.test("getPackage — delivery is null when package is in `created` state", testOpts, async () => {
  const { service, calls } = makeService({
    packageById: fakePackage({ status: "created" }),
  });
  const view = await service.getPackage(PHARMACIST_ACTOR, PACKAGE_ID);
  assertEquals(view.delivery, null);
  assertEquals(calls.deliveryFindByPackageId, 0);
});

Deno.test("getPackage — wrong tenant -> 404", testOpts, async () => {
  const { service } = makeService({
    packageById: fakePackage({ pharmacyTenantId: OTHER_TENANT }),
  });
  const err = await assertRejects(
    () => service.getPackage(PHARMACIST_ACTOR, PACKAGE_ID),
    PrescriptionServiceError,
  );
  assertEquals((err as PrescriptionServiceError).status, 404);
});

Deno.test("getPackage — response NEVER contains rawToken, token, or any 'mlp-' plaintext", testOpts, async () => {
  // Hardens the spec promise that the raw QR token is one-shot:
  // surfaced ONLY at POST /seal, never echoed by GET endpoints.
  const { service } = makeService({
    packageById: fakePackage({ status: "sealed" }),
    delivery: fakeDelivery({
      // Even if a bogus raw-token-shaped value somehow ended up in
      // the hash column, this assert would still pass because we
      // also reject any 'mlp-...' substring anywhere in the JSON.
      deliveryVerificationTokenHash: "abc123hashonly",
    }),
  });
  const view = await service.getPackage(PHARMACIST_ACTOR, PACKAGE_ID);

  // 1. Structural: no top-level token / rawToken / qrPayload field.
  const topKeys = Object.keys(view);
  assert(!topKeys.includes("rawToken"));
  assert(!topKeys.includes("token"));
  assert(!topKeys.includes("qrPayload"));

  // 2. Defense in depth: serialised view must not contain the
  //    Mediloop delivery-token prefix anywhere (a stray field
  //    accidentally carrying the token would surface here).
  const serialised = JSON.stringify(view);
  assert(
    !serialised.includes("mlp-"),
    `getPackage view leaked something token-shaped: ${serialised}`,
  );

  // 3. The hash IS present (so downstream readers can correlate
  //    with the scan-attempt audit table) — but that's a one-way
  //    digest of the token, not the token itself.
  assert(view.delivery !== null);
  assertEquals(
    typeof view.delivery!.deliveryVerificationTokenHash,
    "string",
  );
});

Deno.test("getPackage — non-pharmacist role rejected with 403", testOpts, async () => {
  const { service } = makeService({ packageById: fakePackage() });
  const err = await assertRejects(
    () =>
      service.getPackage(
        { ...PHARMACIST_ACTOR, role: "patient" },
        PACKAGE_ID,
      ),
    PrescriptionServiceError,
  );
  assertEquals((err as PrescriptionServiceError).status, 403);
});
