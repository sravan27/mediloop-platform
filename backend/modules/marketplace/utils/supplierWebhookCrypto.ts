/**
 * PR-18 — Webhook signing (HMAC SHA256) and secret handling.
 */

export function generateWebhookSecretRaw(): string {
  const bytes = new Uint8Array(32);
  crypto.getRandomValues(bytes);
  return `whsec_${Array.from(bytes, (b) => b.toString(16).padStart(2, "0")).join("")}`;
}

export async function hashWebhookSecret(secret: string): Promise<string> {
  const data = new TextEncoder().encode(secret.trim());
  const digest = await crypto.subtle.digest("SHA-256", data);
  return Array.from(new Uint8Array(digest), (b) =>
    b.toString(16).padStart(2, "0")
  ).join("");
}

export async function signWebhookPayload(
  secret: string,
  payload: string,
  timestamp: number,
): Promise<string> {
  const key = await crypto.subtle.importKey(
    "raw",
    new TextEncoder().encode(secret),
    { name: "HMAC", hash: "SHA-256" },
    false,
    ["sign"],
  );
  const signed = `${timestamp}.${payload}`;
  const sig = await crypto.subtle.sign(
    "HMAC",
    key,
    new TextEncoder().encode(signed),
  );
  return Array.from(new Uint8Array(sig), (b) =>
    b.toString(16).padStart(2, "0")
  ).join("");
}

export function verifyWebhookUrl(url: string, requireHttps: boolean): void {
  let parsed: URL;
  try {
    parsed = new URL(url);
  } catch {
    throw new Error("Webhook URL must be a valid URL.");
  }
  if (!["http:", "https:"].includes(parsed.protocol)) {
    throw new Error("Webhook URL must use HTTP or HTTPS.");
  }
  if (requireHttps && parsed.protocol !== "https:") {
    throw new Error("Webhook URL must use HTTPS in production.");
  }
  if (parsed.hostname === "localhost" || parsed.hostname === "127.0.0.1") {
    return;
  }
}
