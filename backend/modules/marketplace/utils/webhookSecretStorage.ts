/**
 * PR-18 — Encrypt webhook secrets at rest for outbound signing.
 * Raw secret is shown once at endpoint creation; only ciphertext is stored.
 */

const DEV_FALLBACK_KEY = "mediloop-dev-webhook-secret-key-32b!";

function getEncryptionKey(): ArrayBuffer {
  const raw = Deno.env.get("WEBHOOK_SECRET_ENCRYPTION_KEY") ?? DEV_FALLBACK_KEY;
  const bytes = new TextEncoder().encode(raw.padEnd(32, "0").slice(0, 32));
  return bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength);
}

export async function encryptWebhookSecret(plaintext: string): Promise<string> {
  const key = await crypto.subtle.importKey(
    "raw",
    getEncryptionKey(),
    { name: "AES-GCM" },
    false,
    ["encrypt"],
  );
  const iv = crypto.getRandomValues(new Uint8Array(12));
  const cipher = await crypto.subtle.encrypt(
    { name: "AES-GCM", iv },
    key,
    new TextEncoder().encode(plaintext),
  );
  const combined = new Uint8Array(iv.length + cipher.byteLength);
  combined.set(iv);
  combined.set(new Uint8Array(cipher), iv.length);
  return btoa(String.fromCharCode(...combined));
}

export async function decryptWebhookSecret(ciphertext: string): Promise<string> {
  const raw = Uint8Array.from(atob(ciphertext), (c) => c.charCodeAt(0));
  const iv = raw.slice(0, 12);
  const data = raw.slice(12);
  const key = await crypto.subtle.importKey(
    "raw",
    getEncryptionKey(),
    { name: "AES-GCM" },
    false,
    ["decrypt"],
  );
  const plain = await crypto.subtle.decrypt({ name: "AES-GCM", iv }, key, data);
  return new TextDecoder().decode(plain);
}
