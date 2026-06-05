/**
 * PR-18 — Marketplace supplier API key generation (mlp_live_ prefix).
 */

const KEY_PREFIX = "mlp_live_";

export function generateMarketplaceSupplierApiKeyRaw(): string {
  const bytes = new Uint8Array(32);
  crypto.getRandomValues(bytes);
  const hex = Array.from(bytes, (b) => b.toString(16).padStart(2, "0")).join("");
  return `${KEY_PREFIX}${hex}`;
}

export async function hashMarketplaceSupplierApiKey(
  rawKey: string,
): Promise<string> {
  const data = new TextEncoder().encode(rawKey.trim());
  const digest = await crypto.subtle.digest("SHA-256", data);
  return Array.from(new Uint8Array(digest), (b) =>
    b.toString(16).padStart(2, "0")
  ).join("");
}

export function isMarketplaceSupplierApiKeyFormat(value: string): boolean {
  return value.startsWith(KEY_PREFIX) && value.length > KEY_PREFIX.length + 16;
}

export function marketplaceSupplierApiKeyPrefix(raw: string): string {
  return raw.slice(0, Math.min(raw.length, 16));
}
