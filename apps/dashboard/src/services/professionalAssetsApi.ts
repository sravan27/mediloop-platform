import {
  buildAuthHeaders,
  getAccessToken,
  MEDILOOP_API_BASE,
} from "@/lib/activeContext";
import { V2_SESSION_STORAGE_KEYS } from "@/lib/auth/v2SessionStorage";

function messageForBrowserR2PutFailure(cause: string): string {
  const c = cause.toLowerCase();
  const tlsHint =
    c.includes("failed to fetch") ||
    c.includes("networkerror") ||
    c.includes("load failed");
  return (
    "Could not upload to storage (browser → Cloudflare R2). " +
    "If DevTools shows net::ERR_SSL_VERSION_OR_CIPHER_MISMATCH, that is a TLS problem on this PC or network " +
    "(not CORS): try another network (e.g. phone hotspot), turn off antivirus “HTTPS scanning” / SSL inspection, " +
    "ensure Windows has TLS 1.2+ enabled, or try Firefox/Edge. " +
    (tlsHint
      ? "A generic “Failed to fetch” often means the same TLS block. "
      : "") +
    "If the console shows a CORS error instead, add your app origin and PUT to the R2 bucket CORS policy. " +
    `(${cause})`
  );
}

/**
 * Upload doctor/pharmacist stamp or signature to R2.
 * Uses a presigned URL and a browser PUT straight to R2 so uploads work when the API
 * process cannot complete TLS to Cloudflare (common on some Windows dev machines).
 * Configure the R2 bucket CORS to allow this app’s origin and PUT (and GET for viewing).
 */
export async function uploadProfessionalAssetApi(
  assetType: "stamp" | "signature",
  file: File,
): Promise<{ url: string; key: string }> {
  const token =
    getAccessToken() ||
    (typeof localStorage !== "undefined"
      ? localStorage.getItem(V2_SESSION_STORAGE_KEYS.ACCESS_TOKEN) ||
        localStorage.getItem("auth_token")
      : null);
  if (!token) {
    throw new Error("Not signed in");
  }
  const contentType = file.type || "image/png";
  const jsonHeaders = buildAuthHeaders({
    Authorization: `Bearer ${token}`,
    "Content-Type": "application/json",
  });
  const base = `${MEDILOOP_API_BASE}/api/auth/professional-assets`;

  const pres = await fetch(`${base}/presign`, {
    method: "POST",
    headers: jsonHeaders,
    body: JSON.stringify({ assetType, contentType }),
  });
  if (!pres.ok) {
    const j = (await pres.json().catch(() => ({}))) as { error?: string };
    throw new Error(j.error || `Presign failed (${pres.status})`);
  }
  const p = (await pres.json()) as {
    putUrl: string;
    key: string;
    maxBytes: number;
    contentType: string;
  };
  if (file.size > p.maxBytes) {
    throw new Error(`File must be at most ${p.maxBytes} bytes`);
  }
  const ct = p.contentType || contentType;
  let put: Response;
  try {
    put = await fetch(p.putUrl, {
      method: "PUT",
      body: file,
      headers: { "Content-Type": ct },
    });
  } catch (e) {
    const msg = e instanceof Error ? e.message : String(e);
    throw new Error(messageForBrowserR2PutFailure(msg || "unknown error"));
  }
  if (!put.ok) {
    const t = await put.text().catch(() => "");
    throw new Error(
      `Storage returned ${put.status}. ${t ? t.slice(0, 200) : "Check R2 CORS (PUT) and that the presigned URL was not expired."}`,
    );
  }
  const done = await fetch(`${base}/complete`, {
    method: "POST",
    headers: jsonHeaders,
    body: JSON.stringify({
      assetType,
      key: p.key,
      contentType: ct,
      byteSize: file.size,
    }),
  });
  if (!done.ok) {
    const j = (await done.json().catch(() => ({}))) as { error?: string };
    throw new Error(j.error || done.statusText || "Complete failed");
  }
  const j = (await done.json()) as { url: string; key: string };
  if (!j.url) throw new Error("Invalid response");
  return { url: j.url, key: j.key };
}

export async function deleteProfessionalAssetApi(
  assetType: "stamp" | "signature",
): Promise<void> {
  const token =
    getAccessToken() ||
    (typeof localStorage !== "undefined"
      ? localStorage.getItem(V2_SESSION_STORAGE_KEYS.ACCESS_TOKEN) ||
        localStorage.getItem("auth_token")
      : null);
  if (!token) {
    throw new Error("Not signed in");
  }
  const u = new URL(
    `${MEDILOOP_API_BASE}/api/auth/professional-assets`,
  );
  u.searchParams.set("assetType", assetType);
  const res = await fetch(u.toString(), {
    method: "DELETE",
    headers: buildAuthHeaders({ Authorization: `Bearer ${token}` }),
  });
  if (!res.ok) {
    const j = (await res.json().catch(() => ({}))) as { error?: string };
    throw new Error(j.error || res.statusText || "Delete failed");
  }
}
