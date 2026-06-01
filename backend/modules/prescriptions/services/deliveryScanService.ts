/**
 * DeliveryScanService — Phase 2 PR 8 (driver-facing).
 *
 * Auth model
 * ----------
 * No Mediloop user session. Drivers / dispatch apps authenticate
 * with an `x-delivery-provider-key` HTTP header (PR 8 choice A2).
 * The route layer resolves the key to a `(providerId, apiKeyId)`
 * pair via `DeliveryProviderRepository.verifyApiKey` and passes
 * it in here as a trusted `DeliveryScanCaller`.
 *
 * Lifecycle handled
 * -----------------
 *
 *   intent='pickup'
 *     pending_assignment | assigned -> picked_up
 *     also: packages.sealed -> picked_up (mirrored on the package row)
 *     outbox: delivery.started
 *
 *   intent='deliver'
 *     picked_up | in_transit -> delivered
 *     also: packages.picked_up -> delivered
 *     outbox: delivery.completed
 *
 *   intent='fail'
 *     any open status -> failed
 *     package row NOT mirrored (the package may still be physically
 *     intact; ops re-issues a new delivery later).
 *     outbox: delivery.failed
 *
 * Idempotency
 * -----------
 * Each transition is a guarded UPDATE WHERE status IN (...).
 * Re-scanning a token after it has already transitioned returns
 * a 409 `already_*` (we surface a specific code per outcome).
 *
 * Audit
 * -----
 * EVERY scan attempt — valid, invalid, expired, already-used —
 * inserts a row in `delivery_qr_scan_attempts`. This is outside
 * the transaction so a hardened DB write doesn't roll back the
 * audit signal that "someone with a valid provider key tried a
 * bogus token at 03:17 UTC".
 *
 * Response body
 * -------------
 * Minimal by design (PR 8 choice A4). NO medical / order /
 * prescription / address details. The driver's own dispatch
 * system already has routing data; Mediloop's role is only to
 * verify handover.
 */

import type {
  DeliveryFailureReason,
  DeliveryRecipientType,
  DeliveryScanBody,
  DeliveryScanIntent,
  DeliveryScanSuccessResponse,
  Package,
} from "../types/index.ts";
import {
  DeliveryRepository,
  deliveryRepository,
  DeliveryScanAttemptRepository,
  deliveryScanAttemptRepository,
  PackageRepository,
  packageRepository,
} from "../repositories/index.ts";
import { OutboxRepository } from "../../shared/events/outboxRepository.ts";
import { hashDeliveryToken } from "../delivery/index.ts";
import {
  type QueryRunner,
  withTransaction,
} from "../../../shared/services/transaction.ts";
import { deliveryCourierRepository } from "../repositories/deliveryCourierRepository.ts";
import {
  deliveryProviderProfileRepository,
  type DeliveryProviderProfileRepository,
} from "../repositories/deliveryProviderProfileRepository.ts";
import type { DeliveryCourierRepository } from "../repositories/deliveryCourierRepository.ts";
import type { Delivery } from "../types/delivery.ts";
import { PrescriptionServiceError } from "./errors.ts";

type WithTransactionFn = typeof withTransaction;

/**
 * Trusted view of the calling delivery provider, populated by the
 * route handler after a successful `verifyApiKey`.
 */
export interface DeliveryScanCaller {
  providerId: string;
  apiKeyId: string;
  /** Optional driver identifier the provider passes through their
   *  scanner app. Audit-only; we don't index on it. */
  driverExternalId?: string | null;
  /** Set when scan is performed by a logged-in Mediloop courier. */
  authenticatedCourierUserId?: string | null;
  scanActorSource?: "provider_api_key" | "mediloop_courier_jwt";
  ipAddress?: string | null;
  userAgent?: string | null;
}

export class DeliveryScanService {
  constructor(
    private readonly deliveryRepo: DeliveryRepository = deliveryRepository,
    private readonly packageRepo: PackageRepository = packageRepository,
    private readonly scanAttemptRepo: DeliveryScanAttemptRepository =
      deliveryScanAttemptRepository,
    private readonly outbox: OutboxRepository = new OutboxRepository(),
    private readonly txRunner: WithTransactionFn = withTransaction,
    private readonly providerProfileRepo: Pick<
      DeliveryProviderProfileRepository,
      "findById"
    > = deliveryProviderProfileRepository,
    private readonly courierRepo: Pick<
      DeliveryCourierRepository,
      "findByProviderAndUser"
    > = deliveryCourierRepository,
  ) {}

  async handleScan(
    caller: DeliveryScanCaller,
    body: DeliveryScanBody,
  ): Promise<DeliveryScanSuccessResponse> {
    this.validateBody(body);

    const tokenHash = await hashDeliveryToken(body.token);

    // ----- Fast-path lookup. Find by hash WITHOUT a transaction;
    //       the actual transition runs inside one.
    const delivery = await this.deliveryRepo.findByTokenHash(tokenHash);
    if (!delivery) {
      await this.logAttempt({
        deliveryId: null,
        scannedTokenHash: tokenHash,
        outcome: "invalid",
        caller,
        geoLat: body.geoLat ?? null,
        geoLng: body.geoLng ?? null,
      });
      throw PrescriptionServiceError.notFound(
        "invalid_token",
        "Delivery token is not valid.",
      );
    }

    // Expiry check — the token-hash unique index does NOT enforce
    // this; we do it at the service layer so we can audit
    // expired-token replay attempts separately from genuine-but-
    // wrong tokens.
    if (Date.parse(delivery.tokenExpiresAt) <= Date.now()) {
      await this.logAttempt({
        deliveryId: delivery.id,
        scannedTokenHash: tokenHash,
        outcome: "expired",
        caller,
        geoLat: body.geoLat ?? null,
        geoLng: body.geoLng ?? null,
      });
      throw PrescriptionServiceError.conflict(
        "token_expired",
        "Delivery token has expired; pharmacy must re-seal the package.",
      );
    }

    // Terminal-state guard — flip an already-delivered or
    // already-failed delivery is a "single use" violation. We
    // surface that BEFORE doing tx work so the response code is
    // accurate.
    if (
      delivery.status === "delivered" ||
      delivery.status === "failed" ||
      delivery.status === "returned_to_pharmacy"
    ) {
      await this.logAttempt({
        deliveryId: delivery.id,
        scannedTokenHash: tokenHash,
        outcome: "already_used",
        caller,
        geoLat: body.geoLat ?? null,
        geoLng: body.geoLng ?? null,
      });
      throw PrescriptionServiceError.conflict(
        `delivery_${delivery.status}`,
        `Delivery is already in status "${delivery.status}".`,
        { currentStatus: delivery.status },
      );
    }

    if (body.intent === "pickup" || body.intent === "deliver") {
      await this.assertChainOfCustody(delivery, caller, body.intent);
    }

    // Per-intent transition. Each branch is fully self-contained:
    // it produces its own audit row, its own state mutation, and
    // its own outbox event.
    switch (body.intent) {
      case "pickup":
        return await this.handlePickup(delivery.id, tokenHash, caller, body);
      case "deliver":
        return await this.handleDeliver(delivery.id, tokenHash, caller, body);
      case "fail":
        return await this.handleFail(delivery.id, tokenHash, caller, body);
    }
  }

  // ===========================================================
  // Per-intent handlers
  // ===========================================================

  private async handlePickup(
    deliveryId: string,
    tokenHash: string,
    caller: DeliveryScanCaller,
    body: DeliveryScanBody,
  ): Promise<DeliveryScanSuccessResponse> {
    const result = await this.txRunner(async (runner) => {
      const transitioned = await this.deliveryRepo.markPickedUp(
        { deliveryId, deliveryProviderId: caller.providerId },
        runner,
      );
      if (!transitioned) {
        const fresh = await this.deliveryRepo.findById(deliveryId, runner);
        // already_picked_up vs delivered vs failed — surface the
        // current status so the driver app can branch.
        throw PrescriptionServiceError.conflict(
          `delivery_${fresh?.status ?? "unknown"}`,
          `Cannot pickup: delivery is in status "${
            fresh?.status ?? "unknown"
          }".`,
          { currentStatus: fresh?.status ?? "unknown" },
        );
      }

      // Mirror to the package row (best-effort guard).
      let pkg: Package | null = null;
      pkg = await this.packageRepo.transitionStatus(
        {
          packageId: transitioned.packageId,
          expectedStatus: "sealed",
          newStatus: "picked_up",
        },
        runner,
      );
      if (!pkg) {
        // Package was in some other state — race or pre-existing
        // state drift. The delivery row is the source of truth for
        // the driver flow, so we DON'T fail. We log to console
        // for ops to follow up.
        console.warn(
          `[DeliveryScanService] package_${transitioned.packageId}_not_sealed during pickup`,
        );
      }

      await this.outbox.appendEvent(
        {
          eventType: "delivery.started",
          aggregateType: "delivery",
          aggregateId: transitioned.id,
          tenantId: pkg?.pharmacyTenantId ?? null,
          payload: {
            deliveryId: transitioned.id,
            orderId: transitioned.orderId,
            packageId: transitioned.packageId,
            packageReference: pkg?.packageReference ?? null,
            pharmacyTenantId: pkg?.pharmacyTenantId ?? null,
            deliveryProviderId: caller.providerId,
            driverExternalId: caller.driverExternalId ?? null,
            pickedUpAt: transitioned.pickedUpAt,
          },
        },
        runner,
      );

      return { transitioned, pkg };
    });

    await this.logAttempt({
      deliveryId: result.transitioned.id,
      scannedTokenHash: tokenHash,
      outcome: "valid",
      caller,
      geoLat: body.geoLat ?? null,
      geoLng: body.geoLng ?? null,
    });

    return this.toMinimalResponse(result.transitioned.id, result);
  }

  private async handleDeliver(
    deliveryId: string,
    tokenHash: string,
    caller: DeliveryScanCaller,
    body: DeliveryScanBody,
  ): Promise<DeliveryScanSuccessResponse> {
    const recipientType: DeliveryRecipientType = body.recipientType ?? "patient";
    const recipientName = body.recipientName ?? null;

    const result = await this.txRunner(async (runner) => {
      const transitioned = await this.deliveryRepo.markDelivered(
        { deliveryId, recipientType, recipientName },
        runner,
      );
      if (!transitioned) {
        const fresh = await this.deliveryRepo.findById(deliveryId, runner);
        throw PrescriptionServiceError.conflict(
          `delivery_${fresh?.status ?? "unknown"}`,
          `Cannot deliver: delivery is in status "${
            fresh?.status ?? "unknown"
          }". Pickup must happen first.`,
          { currentStatus: fresh?.status ?? "unknown" },
        );
      }

      const pkg = await this.packageRepo.transitionStatus(
        {
          packageId: transitioned.packageId,
          expectedStatus: "picked_up",
          newStatus: "delivered",
        },
        runner,
      );
      if (!pkg) {
        console.warn(
          `[DeliveryScanService] package_${transitioned.packageId}_not_picked_up during deliver`,
        );
      }

      await this.outbox.appendEvent(
        {
          eventType: "delivery.completed",
          aggregateType: "delivery",
          aggregateId: transitioned.id,
          tenantId: pkg?.pharmacyTenantId ?? null,
          payload: {
            deliveryId: transitioned.id,
            orderId: transitioned.orderId,
            packageId: transitioned.packageId,
            packageReference: pkg?.packageReference ?? null,
            pharmacyTenantId: pkg?.pharmacyTenantId ?? null,
            deliveryProviderId: caller.providerId,
            driverExternalId: caller.driverExternalId ?? null,
            recipientType,
            recipientName,
            deliveredAt: transitioned.deliveredAt,
          },
        },
        runner,
      );

      return { transitioned, pkg };
    });

    await this.logAttempt({
      deliveryId: result.transitioned.id,
      scannedTokenHash: tokenHash,
      outcome: "valid",
      caller,
      geoLat: body.geoLat ?? null,
      geoLng: body.geoLng ?? null,
    });

    return this.toMinimalResponse(result.transitioned.id, result);
  }

  private async handleFail(
    deliveryId: string,
    tokenHash: string,
    caller: DeliveryScanCaller,
    body: DeliveryScanBody,
  ): Promise<DeliveryScanSuccessResponse> {
    if (!body.failureReason) {
      throw PrescriptionServiceError.badRequest(
        "missing_failure_reason",
        "failureReason is required when intent=fail.",
      );
    }
    const failureReason: DeliveryFailureReason = body.failureReason;

    const result = await this.txRunner(async (runner) => {
      const transitioned = await this.deliveryRepo.markFailed(
        { deliveryId, failureReason },
        runner,
      );
      if (!transitioned) {
        const fresh = await this.deliveryRepo.findById(deliveryId, runner);
        throw PrescriptionServiceError.conflict(
          `delivery_${fresh?.status ?? "unknown"}`,
          `Cannot fail: delivery is in status "${
            fresh?.status ?? "unknown"
          }".`,
          { currentStatus: fresh?.status ?? "unknown" },
        );
      }

      // Read package for tenant id in the outbox payload. We do
      // NOT mirror failed state onto the package row — ops will
      // decide whether the package goes back to the pharmacy.
      const pkg = await this.packageRepo.findById(
        transitioned.packageId,
        runner,
      );

      await this.outbox.appendEvent(
        {
          eventType: "delivery.failed",
          aggregateType: "delivery",
          aggregateId: transitioned.id,
          tenantId: pkg?.pharmacyTenantId ?? null,
          payload: {
            deliveryId: transitioned.id,
            orderId: transitioned.orderId,
            packageId: transitioned.packageId,
            packageReference: pkg?.packageReference ?? null,
            pharmacyTenantId: pkg?.pharmacyTenantId ?? null,
            deliveryProviderId: caller.providerId,
            driverExternalId: caller.driverExternalId ?? null,
            failureReason,
            failedAt: transitioned.failedAt,
          },
        },
        runner,
      );

      return { transitioned, pkg };
    });

    await this.logAttempt({
      deliveryId: result.transitioned.id,
      scannedTokenHash: tokenHash,
      outcome: "valid",
      caller,
      geoLat: body.geoLat ?? null,
      geoLng: body.geoLng ?? null,
    });

    return this.toMinimalResponse(result.transitioned.id, result);
  }

  // ===========================================================
  // Internals
  // ===========================================================

  private async assertChainOfCustody(
    delivery: Delivery,
    caller: DeliveryScanCaller,
    intent: "pickup" | "deliver",
  ): Promise<void> {
    const profile = await this.providerProfileRepo.findById(
      caller.providerId,
    );
    if (!profile || profile.onboardingStatus === "suspended") {
      throw PrescriptionServiceError.forbidden(
        "delivery_provider_inactive",
        "Delivery provider is not active.",
      );
    }
    if (!profile.policyAcceptedAt) {
      throw PrescriptionServiceError.forbidden(
        "delivery_policy_not_accepted",
        "Delivery provider has not acknowledged the partner policy.",
      );
    }

    if (
      delivery.deliveryProviderId &&
      delivery.deliveryProviderId !== caller.providerId
    ) {
      throw PrescriptionServiceError.forbidden(
        "delivery_provider_mismatch",
        "This delivery is assigned to another provider.",
      );
    }

    const assignedCourier = delivery.assignedCourierUserId;
    if (!assignedCourier) {
      return;
    }

    if (!delivery.assignmentConfirmedAt) {
      throw PrescriptionServiceError.conflict(
        "courier_not_confirmed",
        "Assigned courier has not confirmed. Do not hand over the package.",
      );
    }

    const source = caller.scanActorSource ?? "provider_api_key";
    if (source === "mediloop_courier_jwt") {
      if (caller.authenticatedCourierUserId !== assignedCourier) {
        throw PrescriptionServiceError.forbidden(
          "not_assigned_courier",
          "Only the assigned courier may scan this delivery.",
        );
      }
      const courier = await this.courierRepo.findByProviderAndUser(
        caller.providerId,
        assignedCourier,
      );
      if (!courier || courier.status !== "active") {
        throw PrescriptionServiceError.forbidden(
          "courier_not_active",
          "Assigned courier is not active.",
        );
      }
      return;
    }

    if (intent === "pickup") {
      return;
    }

    if (
      caller.driverExternalId &&
      caller.driverExternalId === assignedCourier
    ) {
      return;
    }
  }

  private validateBody(body: DeliveryScanBody): void {
    if (!body.token || typeof body.token !== "string") {
      throw PrescriptionServiceError.badRequest(
        "missing_token",
        "token is required.",
      );
    }
    if (!body.intent || typeof body.intent !== "string") {
      throw PrescriptionServiceError.badRequest(
        "missing_intent",
        "intent is required.",
      );
    }
    if (
      body.intent !== "pickup" &&
      body.intent !== "deliver" &&
      body.intent !== "fail"
    ) {
      throw PrescriptionServiceError.badRequest(
        "invalid_intent",
        `intent must be one of pickup, deliver, fail.`,
        { value: body.intent },
      );
    }
  }

  private toMinimalResponse(
    _deliveryId: string,
    result: {
      transitioned: {
        packageId: string;
        status: import("../types/index.ts").DeliveryStatus;
        recipientType: DeliveryRecipientType;
        recipientName: string | null;
        pickedUpAt: string | null;
        deliveredAt: string | null;
        failedAt: string | null;
      };
      pkg: Package | null;
    },
  ): DeliveryScanSuccessResponse {
    const t = result.transitioned;
    const transitionedAt = t.deliveredAt ?? t.failedAt ?? t.pickedUpAt ??
      new Date().toISOString();

    return {
      packageReference: result.pkg?.packageReference ?? "",
      deliveryStatus: t.status,
      recipientType: t.recipientType,
      recipientName: t.recipientName,
      transitionedAt,
    };
  }

  private async logAttempt(input: {
    deliveryId: string | null;
    scannedTokenHash: string;
    outcome: "valid" | "invalid" | "expired" | "already_used";
    caller: DeliveryScanCaller;
    geoLat: number | null;
    geoLng: number | null;
  }): Promise<void> {
    try {
      await this.scanAttemptRepo.log({
        deliveryId: input.deliveryId,
        scannedTokenHash: input.scannedTokenHash,
        outcome: input.outcome,
        deliveryProviderId: input.caller.providerId,
        driverExternalId: input.caller.driverExternalId ?? null,
        courierUserId: input.caller.authenticatedCourierUserId ?? null,
        scanActorSource: input.caller.scanActorSource ?? null,
        ipAddress: input.caller.ipAddress ?? null,
        userAgent: input.caller.userAgent ?? null,
        geoLat: input.geoLat,
        geoLng: input.geoLng,
      });
    } catch (err) {
      console.warn(
        `[DeliveryScanService] failed to log scan attempt: ${
          err instanceof Error ? err.message : String(err)
        }`,
      );
    }
  }
}

export const deliveryScanService = new DeliveryScanService();
