/**
 * Delivery-QR token helpers.
 *
 * Security rules (spec 08, 10):
 *   1. The plaintext token NEVER lands in the database — only its hash.
 *   2. The token is the only secret encoded in the Mediloop delivery QR.
 *      It is NOT the official prescription QR.
 *   3. Tokens are single-use; verification flips the delivery to a terminal
 *      state which prevents replay.
 *   4. Tokens expire. The default lifetime is configurable via
 *      `DELIVERY_TOKEN_TTL_DAYS` (defaults to 14 days), capped at 30 days at
 *      the lib level. A background job also purges hashes for completed
 *      deliveries to limit blast radius.
 *
 * Token format: 256-bit (32-byte) random value, encoded as base64url with
 * a 4-letter "mlp-" prefix so misrouted tokens are obvious in logs.
 */

const TOKEN_PREFIX = "mlp-";
const TOKEN_RANDOM_BYTES = 32;

const ONE_DAY_MS = 24 * 60 * 60 * 1000;
/**
 * Phase 2 PR 8 — fallback lifetime when neither
 * `DELIVERY_TOKEN_TTL_DAYS` env nor a per-call override is set.
 */
const DEFAULT_TOKEN_LIFETIME_DAYS = 14;
/**
 * Hard upper bound for ANY token lifetime, including the env override.
 * Tokens valid longer than this should be re-sealed instead.
 */
const MAX_TOKEN_LIFETIME_DAYS = 30;
const MAX_TOKEN_LIFETIME_MS = MAX_TOKEN_LIFETIME_DAYS * ONE_DAY_MS;

/**
 * Returns the configured default token lifetime in milliseconds.
 *
 * Priority:
 *   1. `DELIVERY_TOKEN_TTL_DAYS` env (parsed as integer days)
 *   2. {@link DEFAULT_TOKEN_LIFETIME_DAYS}
 *
 * Always clamped to (0, MAX_TOKEN_LIFETIME_MS].
 */
export function defaultDeliveryTokenLifetimeMs(): number {
  const raw = Deno.env.get("DELIVERY_TOKEN_TTL_DAYS");
  if (raw && raw.trim().length > 0) {
    const parsed = Number.parseInt(raw, 10);
    if (Number.isFinite(parsed) && parsed > 0) {
      return Math.min(parsed * ONE_DAY_MS, MAX_TOKEN_LIFETIME_MS);
    }
    console.warn(
      `[deliveryToken] invalid DELIVERY_TOKEN_TTL_DAYS=${raw}; falling back to ${DEFAULT_TOKEN_LIFETIME_DAYS} days`,
    );
  }
  return DEFAULT_TOKEN_LIFETIME_DAYS * ONE_DAY_MS;
}

/**
 * The absolute upper bound used when callers ask for a custom TTL,
 * exposed so the service layer doesn't have to hardcode the cap.
 */
export const MAX_DELIVERY_TOKEN_LIFETIME_MS = MAX_TOKEN_LIFETIME_MS;

export interface GeneratedDeliveryToken {
  /** Plaintext token to embed in the QR. Show once, never persist. */
  token: string;
  /** Lowercase-hex SHA-256 of `token`. Safe to store and to index. */
  tokenHash: string;
  /** ISO timestamp at which the token must no longer be honoured. */
  expiresAt: string;
}

/**
 * Create a fresh single-use delivery token with the given lifetime.
 *
 * @param lifetimeMs Token lifetime in milliseconds. Defaults to the value
 *   from {@link defaultDeliveryTokenLifetimeMs} (env-driven, 14 days
 *   fallback). Hard-capped at {@link MAX_DELIVERY_TOKEN_LIFETIME_MS} —
 *   tokens that live longer should be re-issued rather than long-lived.
 */
export async function generateDeliveryToken(
  lifetimeMs: number = defaultDeliveryTokenLifetimeMs(),
): Promise<GeneratedDeliveryToken> {
  if (lifetimeMs <= 0) {
    throw new Error("Delivery token lifetime must be positive");
  }
  const capped = Math.min(lifetimeMs, MAX_TOKEN_LIFETIME_MS);

  const bytes = new Uint8Array(TOKEN_RANDOM_BYTES);
  crypto.getRandomValues(bytes);
  const token = TOKEN_PREFIX + toBase64Url(bytes);
  const tokenHash = await sha256Hex(token);

  return {
    token,
    tokenHash,
    expiresAt: new Date(Date.now() + capped).toISOString(),
  };
}

/**
 * Hash a token the exact same way `generateDeliveryToken` does, so callers
 * can compare a token presented at scan time against the stored hash.
 */
export async function hashDeliveryToken(token: string): Promise<string> {
  return await sha256Hex(token);
}

/**
 * Lightweight format validation. Does NOT prove the token is valid in the DB —
 * only that it looks like one of ours, useful to short-circuit bogus scans
 * before doing any DB work.
 */
export function looksLikeDeliveryToken(token: string): boolean {
  if (!token.startsWith(TOKEN_PREFIX)) return false;
  // base64url(32 bytes) is 43 chars (no padding) → total length 47.
  return token.length === TOKEN_PREFIX.length + 43;
}

// ---------------------------------------------------------------------------
// Internals
// ---------------------------------------------------------------------------

async function sha256Hex(input: string): Promise<string> {
  const data = new TextEncoder().encode(input);
  const hash = await crypto.subtle.digest("SHA-256", data);
  return toHex(new Uint8Array(hash));
}

function toBase64Url(bytes: Uint8Array): string {
  // btoa is fine on the small (32-byte) input we have here.
  let binary = "";
  for (let i = 0; i < bytes.length; i++) binary += String.fromCharCode(bytes[i]);
  const b64 = btoa(binary);
  return b64.replaceAll("+", "-").replaceAll("/", "_").replaceAll("=", "");
}

function toHex(bytes: Uint8Array): string {
  const out = new Array<string>(bytes.length);
  for (let i = 0; i < bytes.length; i++) {
    out[i] = bytes[i].toString(16).padStart(2, "0");
  }
  return out.join("");
}
