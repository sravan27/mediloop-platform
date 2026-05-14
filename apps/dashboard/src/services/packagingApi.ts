/**
 * Frontend PR 7 — pharmacy packaging + delivery scan clients.
 *
 * Covers:
 *   POST /api/pharmacy/orders/:orderId/packages   — create package
 *   POST /api/pharmacy/packages/:packageId/seal   — seal (one-shot QR)
 *   POST /api/delivery/scan                       — driver-facing scan
 *
 * The GET-package read endpoint already lives in `ordersApi.ts`
 * (PR 2) and stays untouched here — this module is purely about
 * write actions plus the standalone driver scan.
 *
 * Privacy invariants (HARD)
 * ----------------------------------------------------------------------
 *   - The raw QR token returned by `sealPackage()` MUST be treated
 *     as ephemeral memory. Callers must never persist it to
 *     localStorage / sessionStorage / cookies and never write it
 *     to any logging surface. The page that calls `sealPackage()`
 *     surfaces the token exactly once and lets the operator print
 *     / save / acknowledge; once acknowledged the token must be
 *     cleared from JS memory.
 *   - `getPharmacyPackage()` (in ordersApi.ts) intentionally NEVER
 *     returns a raw token. After page reload the token is gone.
 *   - The driver scan endpoint authenticates with a provider key
 *     supplied via the `x-delivery-provider-key` header — the
 *     driver brings their own key, there is no Mediloop login.
 *     The key is held in component state on `/delivery/scan` and
 *     is NOT persisted across reloads either.
 */

import { MEDILOOP_API_BASE } from "@/lib/activeContext";
import { buildAuthHeaders } from "@/lib/activeContext";
import { PrescriptionsApiError } from "@/services/prescriptionsApi";
import type {
  ApiPackage,
  ApiDelivery,
  ApiPharmacyPackageView,
  DeliveryStatus,
  DeliveryRecipientType,
  TemperatureRequirement,
} from "@/services/ordersApi";

// ---------------------------------------------------------------------------
// Wire types — packaging write actions
// ---------------------------------------------------------------------------

export interface CreatePackageBody {
  temperatureRequirement?: TemperatureRequirement;
  recipientType?: DeliveryRecipientType;
  recipientName?: string | null;
  metadata?: Record<string, unknown>;
}

export interface SealPackageBody {
  tamperEvidentSealCode?: string | null;
  /** Optional per-package override of the default token TTL. Backend
   *  caps at 30 days; sending more triggers `token_ttl_exceeds_cap`. */
  tokenTtlDays?: number;
}

/**
 * Wire shape of `POST /api/pharmacy/packages/:packageId/seal`.
 *
 * NOTE: `rawToken` is returned EXACTLY ONCE by the backend. Callers
 * must never persist or log it. The shared safe pattern is
 * implemented in `components/prescriptions/OneTimeQrPanel.tsx`.
 */
export interface ApiSealPackageResult {
  package: ApiPackage;
  delivery: ApiDelivery;
  rawToken: string;
  qrPayload: string;
  tokenExpiresAt: string;
}

// ---------------------------------------------------------------------------
// Wire types — delivery scan (driver-facing)
// ---------------------------------------------------------------------------

export type DeliveryScanIntent = "pickup" | "deliver" | "fail";

export type DeliveryScanFailureReason =
  | "recipient_absent"
  | "recipient_refused"
  | "wrong_address"
  | "damaged"
  | "expired_token"
  | "other";

export interface DeliveryScanBody {
  token: string;
  intent: DeliveryScanIntent;
  recipientType?: DeliveryRecipientType;
  recipientName?: string | null;
  failureReason?: DeliveryScanFailureReason | null;
  driverExternalId?: string | null;
  geoLat?: number | null;
  geoLng?: number | null;
}

/**
 * Minimal response. The driver app MUST NOT receive medication /
 * prescription / patient-address fields here — anything we want to
 * render on `/delivery/scan` has to fit this shape.
 */
export interface ApiDeliveryScanSuccess {
  packageReference: string;
  deliveryStatus: DeliveryStatus;
  recipientType: DeliveryRecipientType;
  recipientName: string | null;
  transitionedAt: string;
}

// ---------------------------------------------------------------------------
// Internal fetch helpers
// ---------------------------------------------------------------------------

async function fetchJsonAuthed<T>(
  input: string,
  init?: RequestInit,
): Promise<T> {
  const res = await fetch(input, {
    ...init,
    headers: buildAuthHeaders(
      init?.method && init.method !== "GET"
        ? {
          "Content-Type": "application/json",
          ...(init?.headers as Record<string, string>),
        }
        : (init?.headers as Record<string, string>),
    ),
  });
  const data = (await res.json().catch(() => ({}))) as T & {
    error?: string;
    code?: string;
  };
  if (!res.ok) {
    const code = (data.code as string | undefined) ?? "request_failed";
    const message = data.error ?? res.statusText ?? "Request failed.";
    throw new PrescriptionsApiError(res.status, code, message);
  }
  return data as T;
}

/**
 * Driver-facing fetch — uses the provider API key in the
 * `x-delivery-provider-key` header instead of a Mediloop JWT. The
 * key is passed in from a per-request closure so it never leaves
 * the calling component's local state.
 */
async function fetchJsonProvider<T>(
  input: string,
  providerKey: string,
  init?: RequestInit,
): Promise<T> {
  const res = await fetch(input, {
    ...init,
    headers: {
      "Content-Type": "application/json",
      "x-delivery-provider-key": providerKey,
      ...(init?.headers as Record<string, string>),
    },
  });
  const data = (await res.json().catch(() => ({}))) as T & {
    error?: string;
    code?: string;
  };
  if (!res.ok) {
    const code = (data.code as string | undefined) ?? "request_failed";
    const message = data.error ?? res.statusText ?? "Request failed.";
    throw new PrescriptionsApiError(res.status, code, message);
  }
  return data as T;
}

// ---------------------------------------------------------------------------
// Endpoints
// ---------------------------------------------------------------------------

/** POST /api/pharmacy/orders/:orderId/packages */
export async function createPharmacyPackage(
  orderId: string,
  body: CreatePackageBody = {},
): Promise<ApiPackage> {
  const data = await fetchJsonAuthed<{ package: ApiPackage }>(
    `${MEDILOOP_API_BASE}/api/pharmacy/orders/${
      encodeURIComponent(orderId)
    }/packages`,
    { method: "POST", body: JSON.stringify(body) },
  );
  return data.package;
}

/**
 * POST /api/pharmacy/packages/:packageId/seal
 *
 * The returned `rawToken` is the ONLY chance the caller gets to see
 * the cleartext delivery token. Treat as sensitive. The
 * `OneTimeQrPanel` component is the single sanctioned surface for
 * rendering it; nothing else in the app should call this function.
 */
export async function sealPharmacyPackage(
  packageId: string,
  body: SealPackageBody = {},
): Promise<ApiSealPackageResult> {
  return await fetchJsonAuthed<ApiSealPackageResult>(
    `${MEDILOOP_API_BASE}/api/pharmacy/packages/${
      encodeURIComponent(packageId)
    }/seal`,
    { method: "POST", body: JSON.stringify(body) },
  );
}

/**
 * Convenience re-export of the read endpoint so a single page can
 * import only `packagingApi`. The actual implementation still
 * lives in `ordersApi.ts` to keep PR 2's privacy tests pointing
 * at one canonical source.
 */
export type { ApiPharmacyPackageView };

/** POST /api/delivery/scan — auth via `x-delivery-provider-key`. */
export async function postDeliveryScan(
  providerKey: string,
  body: DeliveryScanBody,
): Promise<ApiDeliveryScanSuccess> {
  return await fetchJsonProvider<ApiDeliveryScanSuccess>(
    `${MEDILOOP_API_BASE}/api/delivery/scan`,
    providerKey,
    { method: "POST", body: JSON.stringify(body) },
  );
}
