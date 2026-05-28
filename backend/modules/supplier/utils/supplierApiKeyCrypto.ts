/**
 * Supplier API key generation and hashing (SHA-256 hex, same as delivery keys).
 */

const KEY_PREFIX = "mlsup_";

export function generateSupplierApiKeyRaw(): string {
  const bytes = new Uint8Array(32);
  crypto.getRandomValues(bytes);
  const hex = Array.from(bytes, (b) => b.toString(16).padStart(2, "0")).join("");
  return `${KEY_PREFIX}${hex}`;
}

export async function hashSupplierApiKey(rawKey: string): Promise<string> {
  const data = new TextEncoder().encode(rawKey.trim());
  const digest = await crypto.subtle.digest("SHA-256", data);
  return Array.from(new Uint8Array(digest), (b) =>
    b.toString(16).padStart(2, "0")
  ).join("");
}

export function isSupplierApiKeyFormat(value: string): boolean {
  return value.startsWith(KEY_PREFIX) && value.length > KEY_PREFIX.length + 16;
}
