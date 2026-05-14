/**
 * Phase 2 PR 8 — driver-facing delivery-scan route.
 *
 *   POST /api/delivery/scan
 *
 * Auth model
 * ----------
 * No Mediloop user session is required (the driver isn't a
 * Mediloop user). Instead the delivery provider authenticates
 * via the `x-delivery-provider-key` HTTP header (PR 8 choice A2).
 *
 * Wire shape
 * ----------
 *   Request body:
 *     {
 *       token: string,                 // raw QR payload
 *       intent: 'pickup' | 'deliver' | 'fail',
 *       recipientType?: 'patient' | 'trusted_person',
 *       recipientName?: string | null,
 *       failureReason?: 'patient_absent' | 'qr_missing' | ...,
 *       driverExternalId?: string,
 *       geoLat?: number,
 *       geoLng?: number
 *     }
 *
 *   Success (200): minimal scan response — NO order details, NO
 *                  patient address, NO medication. Drivers must
 *                  use their own dispatch system for routing.
 *     {
 *       packageReference: string,
 *       deliveryStatus: 'picked_up' | 'delivered' | 'failed' | ...,
 *       recipientType: 'patient' | 'trusted_person',
 *       recipientName: string | null,
 *       transitionedAt: string (ISO 8601)
 *     }
 *
 * Auth failures return 401 with code `invalid_provider_key`. We
 * surface a generic 401 whether the key header is missing OR
 * present-but-invalid so a probe can't distinguish "wrong key" from
 * "no key required".
 *
 * Body validation failures and domain conflicts are translated by
 * `writeError` into the standard `{ error, code, details }` shape.
 *
 * EVERY request (including auth failures) is candidate for an
 * audit row. We log scan attempts at the service layer when we
 * have a provider context; auth failures land in `console.warn`
 * because there's no `delivery_provider_id` to attach them to in
 * the dedicated audit table (a generic /api access log can pick
 * these up later).
 */

import { type Context, Router } from "oak";
import {
  defaultDeliveryScanService,
  DeliveryScanService,
} from "../services/packagingServiceFactory.ts";
import type { DeliveryScanCaller } from "../services/deliveryScanService.ts";
import { PrescriptionServiceError } from "../services/errors.ts";
import {
  DeliveryProviderRepository,
  deliveryProviderRepository,
} from "../repositories/deliveryProviderRepository.ts";
import type {
  DeliveryScanBody,
  DeliveryScanSuccessResponse,
} from "../types/index.ts";

/**
 * SHA-256 hex of an arbitrary string. Used to hash the raw
 * provider API key before looking it up.
 */
async function sha256Hex(value: string): Promise<string> {
  const data = new TextEncoder().encode(value);
  const hash = await crypto.subtle.digest("SHA-256", data);
  const bytes = new Uint8Array(hash);
  let out = "";
  for (let i = 0; i < bytes.length; i++) out += bytes[i].toString(16).padStart(2, "0");
  return out;
}

function writeError(ctx: Context, err: unknown): void {
  if (err instanceof PrescriptionServiceError) {
    ctx.response.status = err.status;
    ctx.response.type = "json";
    ctx.response.body = {
      error: err.message,
      code: err.code,
      details: err.details,
    };
    return;
  }
  console.error("[deliveryScanRoute] unexpected error:", err);
  ctx.response.status = 500;
  ctx.response.type = "json";
  ctx.response.body = { error: "Internal Server Error" };
}

async function readJsonBody<T>(ctx: Context): Promise<T> {
  try {
    const value = await ctx.request.body({ type: "json" }).value;
    return (value ?? {}) as T;
  } catch {
    throw PrescriptionServiceError.badRequest(
      "invalid_json",
      "Request body must be valid JSON.",
    );
  }
}

export interface DeliveryScanRouteDeps {
  service?: DeliveryScanService;
  providerRepo?: DeliveryProviderRepository;
}

/**
 * Standalone handler — exported separately from the Router wrapper
 * so unit tests can hit it with a fabricated Oak context.
 */
export function createDeliveryScanHandler(
  deps: DeliveryScanRouteDeps = {},
): (ctx: Context) => Promise<void> {
  return async (ctx: Context): Promise<void> => {
    const providerKey = ctx.request.headers.get("x-delivery-provider-key");
    if (!providerKey || providerKey.trim().length === 0) {
      // Missing key — same response shape as a wrong key so a
      // probing client can't distinguish the two.
      ctx.response.status = 401;
      ctx.response.type = "json";
      ctx.response.body = {
        error: "Invalid delivery-provider key.",
        code: "invalid_provider_key",
      };
      return;
    }

    const providerRepo = deps.providerRepo ?? deliveryProviderRepository;

    let resolved: { providerId: string; apiKeyId: string } | null;
    try {
      const keyHash = await sha256Hex(providerKey);
      resolved = await providerRepo.verifyApiKey(keyHash);
    } catch (err) {
      console.error("[deliveryScanRoute] verifyApiKey threw:", err);
      ctx.response.status = 500;
      ctx.response.type = "json";
      ctx.response.body = { error: "Internal Server Error" };
      return;
    }

    if (!resolved) {
      ctx.response.status = 401;
      ctx.response.type = "json";
      ctx.response.body = {
        error: "Invalid delivery-provider key.",
        code: "invalid_provider_key",
      };
      return;
    }

    let body: DeliveryScanBody;
    try {
      body = await readJsonBody<DeliveryScanBody>(ctx);
    } catch (err) {
      writeError(ctx, err);
      return;
    }

    const forwarded = ctx.request.headers.get("x-forwarded-for");
    const ipAddress = forwarded?.split(",")[0]?.trim() || ctx.request.ip ||
      null;
    const userAgent = ctx.request.headers.get("user-agent") ?? null;

    const caller: DeliveryScanCaller = {
      providerId: resolved.providerId,
      apiKeyId: resolved.apiKeyId,
      driverExternalId: body.driverExternalId ?? null,
      ipAddress,
      userAgent,
    };

    const service = deps.service ?? defaultDeliveryScanService();

    try {
      const result: DeliveryScanSuccessResponse = await service.handleScan(
        caller,
        body,
      );
      ctx.response.status = 200;
      ctx.response.type = "json";
      ctx.response.body = result;
    } catch (err) {
      writeError(ctx, err);
    }
  };
}

export function createDeliveryScanRoutes(deps: DeliveryScanRouteDeps = {}): Router {
  const router = new Router();
  router.post("/api/delivery/scan", createDeliveryScanHandler(deps));
  return router;
}

export const deliveryScanRoutes = createDeliveryScanRoutes();
