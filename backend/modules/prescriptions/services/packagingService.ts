/**
 * PackagingService — Phase 2 PR 8.
 *
 * Owns the pharmacist-facing side of the package + delivery
 * lifecycle:
 *
 *   1. `createPackage(actor, orderId, body)`
 *      Pre-condition: order is `paid` and the calling pharmacist
 *      belongs to the same tenant.
 *      Effect: insert one `packages` row (status='created') with a
 *      generated `package_reference`. Emits `package.created`.
 *      Idempotency: 1:1 package-per-order (PR 8 design choice A1).
 *      A second call returns 409 `package_already_exists`.
 *
 *   2. `sealPackage(actor, packageId, body)`
 *      Pre-condition: the package is in status `created` and belongs
 *      to the calling tenant. Order must still be `paid` (we don't
 *      let a cancelled/refunded order be sealed).
 *      Effect: transition `created` -> `sealed`, generate a fresh
 *      delivery token (default 14 days, env-configurable, per-call
 *      override capped at 30 days), persist its hash to a new
 *      `deliveries` row, return the RAW token + expiry exactly once.
 *      Emits `package.sealed`.
 *
 *   3. `getPackage(actor, packageId)`
 *      Reads the package + (if sealed) the delivery view. NEVER
 *      surfaces the raw token — only the hash + expiry.
 *
 * All mutations run inside `withTransaction` so the row update +
 * outbox row commit atomically. Stripe-style external-system calls
 * happen pre-tx (here: just CSPRNG / hashing — no network round-trips).
 *
 * Driver-facing scan handling lives in `DeliveryScanService` because
 * it has a completely different auth model (API key, not user
 * session) and a different audit shape (every attempt is logged,
 * regardless of outcome).
 */

import type {
  CreatePackageBody,
  Delivery,
  Package,
  PharmacyPackageView,
  SealPackageBody,
  SealPackageResult,
} from "../types/index.ts";
import {
  DeliveryRepository,
  deliveryRepository,
  PackageRepository,
  packageRepository,
  PharmacyOrderRepository,
  pharmacyOrderRepository,
} from "../repositories/index.ts";
import { OutboxRepository } from "../../shared/events/outboxRepository.ts";
import {
  defaultDeliveryTokenLifetimeMs,
  generateDeliveryToken,
  MAX_DELIVERY_TOKEN_LIFETIME_MS,
} from "../delivery/index.ts";
import {
  type QueryRunner,
  withTransaction,
} from "../../../shared/services/transaction.ts";
import { PrescriptionServiceError } from "./errors.ts";
import type { PrescriptionActor } from "./prescriptionService.ts";

type WithTransactionFn = typeof withTransaction;

const UUID_RE =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

const PHARMACY_ROLES: ReadonlySet<string> = new Set([
  "pharmacist",
  "pharmacy_owner",
]);

const ONE_DAY_MS = 24 * 60 * 60 * 1000;

function isUuid(v: unknown): v is string {
  return typeof v === "string" && UUID_RE.test(v.trim());
}

/**
 * Lightweight, human-readable order package reference. Not a
 * cryptographic identifier — meant for pharmacist + driver eyeballs
 * ("PKG-2026-AB12CD"). Server-side IDs remain UUIDs.
 *
 * Collisions are tolerated at the schema level (no unique index on
 * package_reference); we make them rare with 6 base32 chars
 * (~1.07e9 space).
 */
function generatePackageReference(): string {
  const year = new Date().getUTCFullYear();
  const alphabet = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789"; // Crockford-ish
  const bytes = new Uint8Array(6);
  crypto.getRandomValues(bytes);
  let suffix = "";
  for (let i = 0; i < bytes.length; i++) {
    suffix += alphabet[bytes[i] % alphabet.length];
  }
  return `PKG-${year}-${suffix}`;
}

export class PackagingService {
  constructor(
    private readonly packageRepo: PackageRepository = packageRepository,
    private readonly deliveryRepo: DeliveryRepository = deliveryRepository,
    private readonly orderRepo: PharmacyOrderRepository =
      pharmacyOrderRepository,
    private readonly outbox: OutboxRepository = new OutboxRepository(),
    private readonly txRunner: WithTransactionFn = withTransaction,
    private readonly referenceGenerator: () => string = generatePackageReference,
  ) {}

  // -------------------------------------------------------------
  // CREATE
  // -------------------------------------------------------------

  async createPackage(
    actor: PrescriptionActor,
    orderId: string,
    body: CreatePackageBody = {},
  ): Promise<Package> {
    this.requirePharmacyActor(actor);

    if (!isUuid(orderId)) {
      throw PrescriptionServiceError.badRequest(
        "invalid_order_id",
        "Order id must be a UUID.",
      );
    }

    const order = await this.orderRepo.findById(orderId);
    if (!order || order.pharmacyTenantId !== actor.tenantId) {
      // Same 404 whether the row doesn't exist OR belongs to a
      // different tenant — don't leak cross-tenant existence.
      throw PrescriptionServiceError.notFound(
        "order_not_found",
        "Pharmacy order does not exist.",
      );
    }
    if (order.status !== "paid") {
      throw PrescriptionServiceError.conflict(
        "invalid_order_status",
        `Order is in status "${order.status}"; packaging requires paid.`,
        { currentStatus: order.status, expectedStatus: "paid" },
      );
    }

    // 1:1 package-per-order guard (design choice A1).
    const existing = await this.packageRepo.findByOrderId(order.id);
    if (existing) {
      throw PrescriptionServiceError.conflict(
        "package_already_exists",
        "A package already exists for this order.",
        { packageId: existing.id, status: existing.status },
      );
    }

    const reference = this.referenceGenerator();
    const temperatureRequirement = body.temperatureRequirement ??
      "room_temperature";

    return await this.txRunner(async (runner) => {
      // Re-check inside the transaction to defeat a TOCTOU race
      // where two pharmacists hit createPackage simultaneously. A
      // partial unique index could replace this guard, but we
      // chose to keep migration_069 untouched (multi-package support
      // is a future story).
      const stillEmpty = await this.packageRepo.findByOrderId(order.id, runner);
      if (stillEmpty) {
        throw PrescriptionServiceError.conflict(
          "package_already_exists",
          "A package already exists for this order.",
          { packageId: stillEmpty.id, status: stillEmpty.status },
        );
      }

      const created = await this.packageRepo.create(
        {
          orderId: order.id,
          pharmacyTenantId: order.pharmacyTenantId,
          packageReference: reference,
          temperatureRequirement,
          metadata: {
            ...(body.metadata ?? {}),
            createdByMembershipId: actor.membershipId,
            recipientTypeAtCreate: body.recipientType ?? "patient",
            recipientNameAtCreate: body.recipientName ?? null,
          },
        },
        runner,
      );

      await this.outbox.appendEvent(
        {
          eventType: "package.created",
          aggregateType: "package",
          aggregateId: created.id,
          tenantId: created.pharmacyTenantId,
          payload: {
            packageId: created.id,
            packageReference: created.packageReference,
            orderId: created.orderId,
            pharmacyTenantId: created.pharmacyTenantId,
            createdByMembershipId: actor.membershipId,
            temperatureRequirement: created.temperatureRequirement,
            occurredAt: created.createdAt,
          },
        },
        runner,
      );

      return created;
    });
  }

  // -------------------------------------------------------------
  // SEAL
  // -------------------------------------------------------------

  async sealPackage(
    actor: PrescriptionActor,
    packageId: string,
    body: SealPackageBody = {},
  ): Promise<SealPackageResult> {
    this.requirePharmacyActor(actor);

    if (!isUuid(packageId)) {
      throw PrescriptionServiceError.badRequest(
        "invalid_package_id",
        "Package id must be a UUID.",
      );
    }

    const pkg = await this.packageRepo.findById(packageId);
    if (!pkg || pkg.pharmacyTenantId !== actor.tenantId) {
      throw PrescriptionServiceError.notFound(
        "package_not_found",
        "Package does not exist.",
      );
    }

    // The order must still be paid. A cancelled or refunded order
    // should never produce a sealed-delivery side effect.
    const order = await this.orderRepo.findById(pkg.orderId);
    if (!order) {
      throw PrescriptionServiceError.notFound(
        "order_not_found",
        "Order backing this package no longer exists.",
      );
    }
    if (order.status !== "paid") {
      throw PrescriptionServiceError.conflict(
        "invalid_order_status",
        `Cannot seal: order is in status "${order.status}".`,
        { currentStatus: order.status, expectedStatus: "paid" },
      );
    }

    // ----- Token generation: external CSPRNG, NEVER inside the tx
    const lifetimeMs = this.resolveTokenLifetimeMs(body.tokenTtlDays);
    const generated = await generateDeliveryToken(lifetimeMs);

    return await this.txRunner(async (runner) => {
      // Guarded transition created -> sealed. Returns null if the
      // package raced past us (someone else just sealed it).
      const sealed = await this.packageRepo.markSealed(
        {
          packageId: pkg.id,
          packedByUserId: actor.userId,
          tamperEvidentSealCode: body.tamperEvidentSealCode ?? null,
        },
        runner,
      );
      if (!sealed) {
        // Re-read so the 409 carries the actual current status.
        const fresh = await this.packageRepo.findById(pkg.id, runner);
        throw PrescriptionServiceError.conflict(
          "invalid_package_status",
          `Cannot seal: package is in status "${fresh?.status ?? "unknown"}".`,
          { currentStatus: fresh?.status ?? "unknown", expectedStatus: "created" },
        );
      }

      const delivery = await this.deliveryRepo.create(
        {
          orderId: sealed.orderId,
          packageId: sealed.id,
          deliveryVerificationTokenHash: generated.tokenHash,
          tokenExpiresAt: generated.expiresAt,
          // Defaults: patient is the recipient. The pharmacist may
          // override at create-package time; we forward that through
          // package.metadata.
          recipientType:
            (sealed.metadata.recipientTypeAtCreate as
              | "patient"
              | "trusted_person") ?? "patient",
          recipientName: typeof sealed.metadata.recipientNameAtCreate ===
              "string"
            ? sealed.metadata.recipientNameAtCreate
            : null,
          metadata: {
            sealedByMembershipId: actor.membershipId,
            tokenTtlDays: Math.round(lifetimeMs / ONE_DAY_MS),
          },
        },
        runner,
      );

      await this.outbox.appendEvent(
        {
          eventType: "package.sealed",
          aggregateType: "package",
          aggregateId: sealed.id,
          tenantId: sealed.pharmacyTenantId,
          payload: {
            packageId: sealed.id,
            packageReference: sealed.packageReference,
            orderId: sealed.orderId,
            pharmacyTenantId: sealed.pharmacyTenantId,
            sealedByMembershipId: actor.membershipId,
            sealedAt: sealed.sealedAt,
            deliveryId: delivery.id,
            tokenExpiresAt: delivery.tokenExpiresAt,
            // DELIBERATELY no raw token in the event payload.
          },
        },
        runner,
      );

      return {
        package: sealed,
        delivery,
        rawToken: generated.token,
        qrPayload: generated.token,
        tokenExpiresAt: generated.expiresAt,
      };
    });
  }

  // -------------------------------------------------------------
  // READ
  // -------------------------------------------------------------

  async getPackage(
    actor: PrescriptionActor,
    packageId: string,
  ): Promise<PharmacyPackageView> {
    this.requirePharmacyActor(actor);

    if (!isUuid(packageId)) {
      throw PrescriptionServiceError.badRequest(
        "invalid_package_id",
        "Package id must be a UUID.",
      );
    }

    const pkg = await this.packageRepo.findById(packageId);
    if (!pkg || pkg.pharmacyTenantId !== actor.tenantId) {
      throw PrescriptionServiceError.notFound(
        "package_not_found",
        "Package does not exist.",
      );
    }

    let delivery: Delivery | null = null;
    if (
      pkg.status === "sealed" || pkg.status === "picked_up" ||
      pkg.status === "delivered" || pkg.status === "returned"
    ) {
      delivery = await this.deliveryRepo.findByPackageId(pkg.id);
    }

    return { package: pkg, delivery };
  }

  // -------------------------------------------------------------
  // Helpers
  // -------------------------------------------------------------

  private resolveTokenLifetimeMs(
    overrideDays: number | undefined,
  ): number {
    if (overrideDays == null) return defaultDeliveryTokenLifetimeMs();
    if (!Number.isFinite(overrideDays) || overrideDays <= 0) {
      throw PrescriptionServiceError.badRequest(
        "invalid_token_ttl",
        "tokenTtlDays must be a positive integer.",
      );
    }
    const ms = overrideDays * ONE_DAY_MS;
    if (ms > MAX_DELIVERY_TOKEN_LIFETIME_MS) {
      throw PrescriptionServiceError.badRequest(
        "token_ttl_exceeds_cap",
        `tokenTtlDays cap is ${
          Math.round(MAX_DELIVERY_TOKEN_LIFETIME_MS / ONE_DAY_MS)
        } days.`,
        { maxDays: Math.round(MAX_DELIVERY_TOKEN_LIFETIME_MS / ONE_DAY_MS) },
      );
    }
    return ms;
  }

  private requirePharmacyActor(actor: PrescriptionActor): void {
    if (!actor || !actor.userId || !actor.role) {
      throw PrescriptionServiceError.unauthorized(
        "missing_actor",
        "Authenticated user is required.",
      );
    }
    if (!actor.tenantId) {
      throw PrescriptionServiceError.forbidden(
        "missing_active_context",
        "Active pharmacy tenant context is required.",
      );
    }
    if (!PHARMACY_ROLES.has(actor.role.toLowerCase())) {
      throw PrescriptionServiceError.forbidden(
        "role_cannot_package",
        "Only pharmacy roles may create or seal packages.",
        { role: actor.role },
      );
    }
  }
}
