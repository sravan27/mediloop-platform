import {

  buildAuthHeaders,

  getAccessToken,

  MEDILOOP_API_BASE,

} from "@/lib/activeContext";

import { V2_SESSION_STORAGE_KEYS } from "@/lib/auth/v2SessionStorage";



function messageForBrowserAvatarPutFailure(cause: string): string {

  const c = cause.toLowerCase();

  const tlsHint =

    c.includes("failed to fetch") ||

    c.includes("networkerror") ||

    c.includes("load failed");

  return (

    "Could not upload avatar to storage (browser → Cloudflare R2 / MinIO). " +

    "If DevTools shows net::ERR_SSL_VERSION_OR_CIPHER_MISMATCH, that is a TLS problem on this PC or network " +

    "(not CORS): try another network (e.g. phone hotspot), turn off antivirus “HTTPS scanning” / SSL inspection, " +

    "ensure Windows has TLS 1.2+ enabled, or try Firefox/Edge. " +

    (tlsHint

      ? "A generic “Failed to fetch” often means the same TLS block. "

      : "") +

    "If the console shows a CORS error instead, add your app origin and PUT to the bucket CORS policy (MinIO: MINIO_API_CORS_ALLOW_ORIGIN). " +

    `(${cause})`

  );

}



function bearer(): string {

  return (

    getAccessToken() ||

    (typeof localStorage !== "undefined"

      ? localStorage.getItem(V2_SESSION_STORAGE_KEYS.ACCESS_TOKEN) ||

        localStorage.getItem("auth_token")

      : null) ||

    ""

  );

}



/**

 * Profile photo: presigned PUT from browser, then /complete — avoids server-side PutObject TLS.

 */

export async function uploadUserAvatarApi(

  file: File,

): Promise<{ url: string; key: string }> {

  const token = bearer();

  if (!token) throw new Error("Not signed in");



  const jsonHeaders = buildAuthHeaders({

    Authorization: `Bearer ${token}`,

    "Content-Type": "application/json",

  });

  const base = `${MEDILOOP_API_BASE}/api/auth/avatar`;



  const contentType = file.type || "image/png";

  const pres = await fetch(`${base}/presign`, {

    method: "POST",

    headers: jsonHeaders,

    body: JSON.stringify({ contentType }),

  });

  const presData = (await pres.json().catch(() => ({}))) as {

    putUrl?: string;

    key?: string;

    maxBytes?: number;

    contentType?: string;

    error?: string;

  };

  if (!pres.ok) {

    throw new Error(presData.error || `Presign failed (${pres.status})`);

  }

  const putUrl = presData.putUrl;

  const key = presData.key;

  const maxBytes = presData.maxBytes;

  if (!putUrl || !key || maxBytes === undefined) {

    throw new Error("Presign response incomplete");

  }

  const ct = presData.contentType || contentType;

  if (file.size > maxBytes) {

    throw new Error(`Image must be at most ${maxBytes} bytes`);

  }



  let put: Response;

  try {

    put = await fetch(putUrl, {

      method: "PUT",

      body: file,

      headers: { "Content-Type": ct },

    });

  } catch (e) {

    const msg = e instanceof Error ? e.message : String(e);

    throw new Error(messageForBrowserAvatarPutFailure(msg || "unknown error"));

  }

  if (!put.ok) {

    const t = await put.text().catch(() => "");

    throw new Error(

      `Storage returned ${put.status}. ${t ? t.slice(0, 200) : "Check CORS (PUT) and that the presigned URL was not expired."}`,

    );

  }



  const done = await fetch(`${base}/complete`, {

    method: "POST",

    headers: jsonHeaders,

    body: JSON.stringify({

      key,

      contentType: ct,

      byteSize: file.size,

    }),

  });

  const j = (await done.json().catch(() => ({}))) as {

    url?: string;

    key?: string;

    error?: string;

  };

  if (!done.ok) {

    throw new Error(j.error || done.statusText || "Complete failed");

  }

  if (!j.url || !j.key) throw new Error("Invalid response");

  return { url: j.url, key: j.key };

}



export async function deleteUserAvatarApi(): Promise<void> {

  const token = bearer();

  if (!token) throw new Error("Not signed in");

  const res = await fetch(`${MEDILOOP_API_BASE}/api/auth/avatar`, {

    method: "DELETE",

    headers: buildAuthHeaders({ Authorization: `Bearer ${token}` }),

  });

  if (!res.ok) {

    const j = (await res.json().catch(() => ({}))) as { error?: string };

    throw new Error(j.error || res.statusText || "Delete failed");

  }

}


