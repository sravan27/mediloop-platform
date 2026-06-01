/**
 * Cloudflare R2 via S3-compatible API (@aws-sdk/client-s3).
 * Requires: R2_ACCOUNT_ID, R2_BUCKET, R2_ACCESS_KEY_ID, R2_SECRET_ACCESS_KEY, R2_REGION (auto).
 * Optional: R2_ENDPOINT (defaults to https://<accountid>.r2.cloudflarestorage.com).
 * Optional: R2_HTTP_HANDLER=fetch (default) | node
 * Optional: R2_DENO_PLAIN_FETCH=1 — skip Deno.createHttpClient(http2=false) (debug only)
 * Optional: R2_USE_CURL=1 — upload via `curl` + presigned URL; requires --allow-run
 * Optional: R2_CURL_INSECURE=1 — adds curl -k (dev only) to test MITM/SSL inspection
 * Optional: R2_CURL_SSL_NO_REVOKE=1 — adds --ssl-no-revoke (Windows Schannel)
 * Optional: R2_CURL_EXTRA — extra curl args (space-separated), e.g. --tlsv1.2
 * Optional: R2_CURL_PATH — full path to curl (e.g. Git mingw64 curl with OpenSSL on Windows)
 * Optional: R2_TRY_SDK_IF_CURL_FAILS=1 — after a curl TLS failure (e.g. exit 35), retry upload with
 *   the S3 client (Deno). Use when only curl/Schannel breaks but the SDK path would work.
 * Dev workaround — S3_COMPAT_ENDPOINT=http://127.0.0.1:9000 (MinIO): same AWS SDK + bucket keys,
 *   but traffic stays HTTP to localhost so broken TLS to *.r2.cloudflarestorage.com is avoided.
 *   Run MinIO (example): docker run -p 9000:9000 -p 9001:9001 -e MINIO_ROOT_USER=minioadmin
 *   -e MINIO_ROOT_PASSWORD=minioadmin quay.io/minio/minio server /data --console-address ":9001"
 *   Create bucket matching R2_BUCKET. Keep R2_ACCESS_KEY_ID / R2_SECRET_ACCESS_KEY as MinIO keys.
 * See also: DENO_TLS_CA_STORE=system on Windows when rustls handshakes fail to public HTTPS.
 */
import {
  DeleteObjectCommand,
  GetObjectCommand,
  PutObjectCommand,
  S3Client,
} from "npm:@aws-sdk/client-s3@3.721.0";
import { getSignedUrl } from "npm:@aws-sdk/s3-request-presigner@3.721.0";
import { FetchHttpHandler } from "npm:@smithy/fetch-http-handler@4.1.3";
import { NodeHttpHandler } from "npm:@smithy/node-http-handler@3.3.3";

let client: S3Client | null = null;
/** `${bucket}|${R2_HTTP_HANDLER}` — invalidates cached client when bucket or handler changes */
let clientCacheKey = "";

/**
 * S3/HTTP2 + rustls in Deno can hit HandshakeFailure to Cloudflare R2. This client disables HTTP/2
 * on the connection pool so the TLS+ALPN profile matches typical S3 path-style use.
 */
let r2DenoHttp1OnlyClient: Deno.HttpClient | null = null;

function getR2DenoHttp1OnlyClient(): Deno.HttpClient {
  if (!r2DenoHttp1OnlyClient) {
    r2DenoHttp1OnlyClient = Deno.createHttpClient({
      http1: true,
      http2: false,
    });
  }
  return r2DenoHttp1OnlyClient;
}

function endpointHost(endpoint: string): string {
  try {
    return new URL(endpoint).hostname;
  } catch {
    return "(invalid endpoint)";
  }
}

function buildRequestHandler(): FetchHttpHandler | NodeHttpHandler {
  const mode = (Deno.env.get("R2_HTTP_HANDLER") || "fetch").trim().toLowerCase();
  if (mode === "node" || mode === "nodejs" || mode === "node-http") {
    return new NodeHttpHandler();
  }
  if (Deno.env.get("R2_DENO_PLAIN_FETCH") === "1") {
    return new FetchHttpHandler();
  }
  return new FetchHttpHandler({
    // Smithy/undici RequestInit typing differs from Deno’s; runtime is valid.
    requestInit: () =>
      ({ client: getR2DenoHttp1OnlyClient() } as never),
  });
}

/** Logs S3/R2 transport errors (TLS handshake, DNS, etc.) for server-side diagnosis. */
export function logR2TransportError(context: string, err: unknown): void {
  const text = err instanceof Error ? err.message : String(err);
  const lines: string[] = [`[r2] ${context}: ${text}`];
  let c: unknown = err instanceof Error ? err.cause : undefined;
  let depth = 0;
  while (c != null && depth < 5) {
    lines.push(
      `[r2]   cause[${depth}]: ${
        c instanceof Error ? c.message : String(c)
      }`,
    );
    c = c instanceof Error ? c.cause : undefined;
    depth++;
  }
  const any = err as { $metadata?: Record<string, unknown> };
  if (any.$metadata && Object.keys(any.$metadata).length > 0) {
    lines.push(`[r2]   aws $metadata: ${JSON.stringify(any.$metadata)}`);
  }
  console.error(lines.join("\n"));
  if (
    /handshakefailure|tls|ssl|alert|schannel|sec_e|curl:\s*\(/i.test(text) ||
    /schannel|SEC_E/iu.test(context)
  ) {
    const looksLikeCurl = /PutObject \(curl\)|curl: \(\d+\)/i.test(text + " " + context);
    const curlOpenSSL = /SSL routines|OpenSSL|ssl3 read/i.test(text);
    const curlSchannel = /schannel|SEC_E/i.test(text);
    if (looksLikeCurl && (curlOpenSSL || curlSchannel)) {
      const via = curlOpenSSL
        ? "OpenSSL (e.g. Git for Windows’ curl, not only Schannel)"
        : "Windows Schannel (stock curl.exe)";
      console.error(
        `[r2] TLS to R2 failed with curl (${via}). If Git curl and Deno both report handshake errors, ` +
          "it is still usually a network or TLS-inspection problem (not bad R2 keys). " +
          "Try: DENO_TLS_CA_STORE=system (set automatically on Windows in dev for Deno), another network, " +
          "R2_CURL_INSECURE=1 to test for MITM, or R2_CURL_EXTRA=--ipv4 if IPv6 is broken to Cloudflare.",
      );
    } else {
      console.error(
        "[r2] TLS to R2 from Deno (rustls). Try: DENO_TLS_CA_STORE=system; " +
          "R2_DENO_PLAIN_FETCH=0 with Deno.createHttpClient(http2=false); " +
          "R2_USE_CURL=1; disable VPN/WARP; same “both clients fail” hint applies if curl also errors.",
      );
    }
  }
}

function r2Config(): {
  accountId: string;
  bucket: string;
  accessKey: string;
  secret: string;
  region: string;
  endpoint: string;
} | null {
  const bucket = (Deno.env.get("R2_BUCKET") || Deno.env.get("R2_BUCKET_NAME") || "").trim();
  const accessKey = (Deno.env.get("R2_ACCESS_KEY_ID") || "").trim();
  const secret = (Deno.env.get("R2_SECRET_ACCESS_KEY") || "").trim();
  const regionRaw = (Deno.env.get("R2_REGION") || "auto").trim();

  /** Local MinIO / any S3-compatible store over plain HTTP(S), bypassing Cloudflare R2 HTTPS. */
  const compatRaw = (
    Deno.env.get("S3_COMPAT_ENDPOINT") ||
    Deno.env.get("MINIO_ENDPOINT") ||
    ""
  ).trim();

  if (!bucket || !accessKey || !secret) return null;

  if (compatRaw) {
    const endpoint = /^https?:\/\//i.test(compatRaw)
      ? compatRaw
      : `http://${compatRaw}`;
    const region =
      regionRaw === "" || regionRaw === "auto" ? "us-east-1" : regionRaw;
    console.log(
      "[r2] S3_COMPAT_ENDPOINT is set — using local S3-compatible API (e.g. MinIO), not Cloudflare R2 HTTPS.",
    );
    return {
      accountId: "s3-compat-local",
      bucket,
      accessKey,
      secret,
      region,
      endpoint,
    };
  }

  const accountId = (Deno.env.get("R2_ACCOUNT_ID") || "").trim();
  const explicitEndpoint = (Deno.env.get("R2_ENDPOINT") || "").trim();
  const endpoint = explicitEndpoint ||
    (accountId ? `https://${accountId}.r2.cloudflarestorage.com` : "");
  const region = regionRaw || "auto";
  if (!accountId || !endpoint) {
    return null;
  }
  return { accountId, bucket, accessKey, secret, region, endpoint };
}

function getClient(): S3Client | null {
  const c = r2Config();
  if (!c) return null;
  const handlerMode = (Deno.env.get("R2_HTTP_HANDLER") || "fetch").trim().toLowerCase() ||
    "fetch";
  const cacheKey = `${c.endpoint}|${c.bucket}|${handlerMode}`;
  if (!client || clientCacheKey !== cacheKey) {
    clientCacheKey = cacheKey;
    const host = endpointHost(c.endpoint);
    const fetchMode = handlerMode === "node"
      ? "node"
      : (Deno.env.get("R2_DENO_PLAIN_FETCH") === "1"
        ? "fetch-plain"
        : "fetch+deno http1 only (http2=off)");
    const proxyHint = ["HTTP_PROXY", "HTTPS_PROXY", "ALL_PROXY", "http_proxy", "https_proxy"]
      .filter((k) => !!(Deno.env.get(k) || "").trim());
    if (proxyHint.length) {
      console.warn(
        `[r2] proxy-related env is set (${proxyHint.join(", ")}). If R2 fails, try unset for dev or add the R2 host to NO_PROXY. `,
      );
    }
    console.log(
      `[r2] S3Client init endpoint_host=${host} bucket=${c.bucket} transport=${fetchMode} deno=${Deno.version.deno} tls_ca_store=${
        Deno.env.get("DENO_TLS_CA_STORE") ?? "(default)"
      } R2_USE_CURL=${Deno.env.get("R2_USE_CURL") ?? "0"}`,
    );
    client = new S3Client({
      region: c.region,
      endpoint: c.endpoint,
      credentials: {
        accessKeyId: c.accessKey,
        secretAccessKey: c.secret,
      },
      forcePathStyle: true,
      requestHandler: buildRequestHandler(),
    });
  }
  return client;
}

export function r2IsConfigured(): boolean {
  return r2Config() !== null;
}

export function buildProfessionalObjectKey(
  userId: string,
  role: "doctor" | "pharmacist",
  kind: "stamp" | "signature",
  ext: string,
): string {
  const safeExt = ext.replace(/^\./, "").toLowerCase() || "png";
  return `professional/${userId}/${role}-${kind}.${safeExt}`;
}

/** Profile photo for any role; one logical file per user (replaced on upload). */
export function buildAvatarObjectKey(userId: string, ext: string): string {
  const safeExt = ext.replace(/^\./, "").toLowerCase() || "png";
  return `avatars/${userId}/avatar.${safeExt}`;
}

/** Clinical imaging: one file per row id (replaced on re-upload of same id if ever needed). */
export function buildMedicalImagingObjectKey(
  patientId: string,
  itemId: string,
  ext: string,
): string {
  const safeExt = ext.replace(/^\./, "").toLowerCase() || "png";
  return `medical-imaging/${patientId}/${itemId}.${safeExt}`;
}

/** Patient-uploaded paper prescription — immutable original per document id. */
export function buildPrescriptionDocumentObjectKey(
  patientId: string,
  documentId: string,
  ext: string,
): string {
  const safeExt = ext.replace(/^\./, "").toLowerCase() || "pdf";
  return `prescription-documents/${patientId}/${documentId}.${safeExt}`;
}

/** Server-rendered attested digital copy PDF (H5). */
export function buildAttestedUploadArtifactPdfObjectKey(
  patientId: string,
  documentId: string,
  artifactId: string,
): string {
  return `prescription-document-attested-artifacts/${patientId}/${documentId}/${artifactId}.pdf`;
}

function buildCurlR2Args(contentType: string, putUrl: string): string[] {
  const base: string[] = ["-S", "-f", "-L", "--http1.1"];
  if (Deno.env.get("R2_CURL_INSECURE") === "1") {
    console.warn(
      "[r2] R2_CURL_INSECURE=1: curl will use -k (TLS verification disabled). Development only.",
    );
    base.push("-k");
  }
  if (Deno.env.get("R2_CURL_SSL_NO_REVOKE") === "1") {
    base.push("--ssl-no-revoke");
  }
  const extra = (Deno.env.get("R2_CURL_EXTRA") || "").trim();
  if (extra) {
    base.push(...extra.split(/\s+/).filter(Boolean));
  }
  base.push(
    "-X", "PUT",
    "-H", `Content-Type: ${contentType}`,
    "--data-binary", "@-",
    putUrl,
  );
  return base;
}

/**
 * Picks the curl binary: `R2_CURL_PATH` if it exists, else on Windows test common
 * [Git for Windows](https://git-scm.com/download/win) OpenSSL `curl` paths
 * (avoids built-in `curl.exe` + Schannel when it fails to R2).
 */
async function resolveCurlExecutableForR2(): Promise<string> {
  let fromEnv = (Deno.env.get("R2_CURL_PATH") || "").trim();
  if (
    (fromEnv.startsWith('"') && fromEnv.endsWith('"')) ||
    (fromEnv.startsWith("'") && fromEnv.endsWith("'"))
  ) {
    fromEnv = fromEnv.slice(1, -1);
  }
  if (fromEnv) {
    try {
      const s = await Deno.stat(fromEnv);
      if (s.isFile) return fromEnv;
      console.warn(
        `[r2] R2_CURL_PATH is not a file (${fromEnv}); remove it or fix the path. Trying auto-detect…`,
      );
    } catch {
      console.warn(
        `[r2] R2_CURL_PATH not found (${fromEnv}); remove the placeholder or install Git. Trying auto-detect…`,
      );
    }
  }
  if (Deno.build.os !== "windows") {
    return "curl";
  }
  const localApp = Deno.env.get("LOCALAPPDATA");
  const candidates = [
    "C:\\Program Files\\Git\\mingw64\\bin\\curl.exe",
    "C:\\Program Files (x86)\\Git\\mingw64\\bin\\curl.exe",
    ...(localApp
      ? [`${localApp}\\Programs\\Git\\mingw64\\bin\\curl.exe`]
      : []),
  ];
  for (const p of candidates) {
    try {
      const s = await Deno.stat(p);
      if (s.isFile) {
        console.log(`[r2] R2: using Git for Windows curl (OpenSSL), not system curl.exe: ${p}`);
        return p;
      }
    } catch {
      // not installed at this path
    }
  }
  return "curl.exe";
}

/** Curl failed after spawn; `message` is API-safe, `detail` is for server logs only. */
export class R2CurlUploadError extends Error {
  readonly exitCode: number | null;
  readonly detail: string;

  constructor(
    message: string,
    options: { exitCode: number | null; detail: string },
  ) {
    super(message);
    this.name = "R2CurlUploadError";
    this.exitCode = options.exitCode;
    this.detail = options.detail;
  }
}

function publicMessageForCurlFailure(
  exitCode: number | null,
  stderr: string,
): string {
  const t = (`${stderr} ${exitCode}`).toLowerCase();
  if (
    exitCode === 35 ||
    exitCode === 60 ||
    t.includes("schannel") ||
    t.includes("sec_e") ||
    t.includes("ssl/tls connect error") ||
    t.includes("handshake")
  ) {
    return (
      "Storage upload could not open a secure connection. This is almost always a local network " +
      "or TLS problem (VPN, Cloudflare WARP, corporate proxy, or antivirus), not your password or keys. " +
      "Try another network, turn off WARP, or on Windows set R2_CURL_PATH to Git for Windows' curl.exe. " +
      "Full technical output is in the server log."
    );
  }
  return "Storage upload failed. See the server log for details.";
}

/**
 * Upload with system `curl` (presigned PUT). Uses the OS TLS stack (Schannel on Windows
 * for stock `curl.exe`). If that still fails, the problem is often network/VPN/SSL inspection,
 * not the app. Requires `deno run --allow-run` and a working `curl` / `curl.exe` on PATH,
 * or R2_CURL_PATH (e.g. Git for Windows’ OpenSSL-based curl).
 */
export async function r2PutObjectWithCurl(
  key: string,
  body: Uint8Array,
  contentType: string,
): Promise<void> {
  const c = r2Config();
  const s3 = getClient();
  if (!c || !s3) {
    throw new Error("R2 is not configured (check R2_* environment variables).");
  }
  const putUrl = await getSignedUrl(
    s3,
    new PutObjectCommand({
      Bucket: c.bucket,
      Key: key,
      ContentType: contentType,
    }),
    { expiresIn: 300 },
  );
  const curl = await resolveCurlExecutableForR2();
  const args = buildCurlR2Args(contentType, putUrl);
  let p;
  try {
    p = new Deno.Command(curl, {
      args,
      stdin: "piped",
      stdout: "piped",
      stderr: "piped",
    }).spawn();
  } catch (e) {
    const m = e instanceof Error ? e.message : String(e);
    throw new Error(
      `Could not start curl (${curl}). For R2_USE_CURL=1 the API must be started with --allow-run. ${m}`,
    );
  }
  const w = p.stdin.getWriter();
  try {
    await w.write(body);
  } finally {
    try {
      await w.close();
    } catch {
      // ignore
    }
  }
  const [s, outText, errText] = await Promise.all([
    p.status,
    new Response(p.stdout).text().catch(() => ""),
    new Response(p.stderr).text().catch(() => ""),
  ]);
  if (!s.success) {
    const code = s.code;
    const detail =
      `curl R2 put failed: exit ${code} stderr=${
        errText.slice(0, 4_000)
      } stdout=${outText.slice(0, 500)}`;
    console.error(`[r2] ${detail.slice(0, 8_000)}`);
    throw new R2CurlUploadError(publicMessageForCurlFailure(code, errText), {
      exitCode: code,
      detail,
    });
  }
}

export async function r2PutObject(
  key: string,
  body: Uint8Array,
  contentType: string,
): Promise<void> {
  const useCurl = Deno.env.get("R2_USE_CURL") === "1";
  if (useCurl) {
    try {
      await r2PutObjectWithCurl(key, body, contentType);
      return;
    } catch (e) {
      logR2TransportError("PutObject (curl)", e);
      const canFallbackSdk = e instanceof R2CurlUploadError &&
        e.exitCode != null && [35, 60].includes(e.exitCode) &&
        Deno.env.get("R2_TRY_SDK_IF_CURL_FAILS") === "1";
      if (canFallbackSdk) {
        console.warn(
          "[r2] R2_TRY_SDK_IF_CURL_FAILS=1: retrying upload with S3 client (Deno)",
        );
        // continue to shared PutObject path below
      } else {
        throw e;
      }
    }
  }

  const c = r2Config();
  const s3 = getClient();
  if (!c || !s3) {
    throw new Error("R2 is not configured (check R2_* environment variables).");
  }
  try {
    await s3.send(
      new PutObjectCommand({
        Bucket: c.bucket,
        Key: key,
        Body: body,
        ContentType: contentType,
      }),
    );
  } catch (e) {
    logR2TransportError("PutObject", e);
    throw e;
  }
}

export async function r2DeleteObject(key: string): Promise<void> {
  const c = r2Config();
  const s3 = getClient();
  if (!c || !s3) {
    throw new Error("R2 is not configured.");
  }
  try {
    await s3.send(
      new DeleteObjectCommand({
        Bucket: c.bucket,
        Key: key,
      }),
    );
  } catch (e) {
    logR2TransportError("DeleteObject", e);
    throw e;
  }
}

const DEFAULT_SIGNED_TTL_SEC = 60 * 60 * 24 * 7; // 7 days

export async function r2PresignedGetUrl(
  key: string,
  expiresInSec: number = DEFAULT_SIGNED_TTL_SEC,
): Promise<string> {
  const c = r2Config();
  const s3 = getClient();
  if (!c || !s3) {
    throw new Error("R2 is not configured.");
  }
  const command = new GetObjectCommand({
    Bucket: c.bucket,
    Key: key,
  });
  return await getSignedUrl(s3, command, { expiresIn: expiresInSec });
}

/**
 * Presigned PUT for browser-direct uploads. Signing is local (no TLS to R2 in the API process).
 */
export async function r2PresignedPutUrl(
  key: string,
  contentType: string,
  expiresInSec: number = 600,
): Promise<string> {
  const c = r2Config();
  const s3 = getClient();
  if (!c || !s3) {
    throw new Error("R2 is not configured.");
  }
  const command = new PutObjectCommand({
    Bucket: c.bucket,
    Key: key,
    ContentType: contentType,
  });
  return await getSignedUrl(s3, command, { expiresIn: expiresInSec });
}

export async function r2UrlForKey(
  key: string | null | undefined,
): Promise<string | null> {
  if (!key) return null;
  if (!r2IsConfigured()) return null;
  try {
    return await r2PresignedGetUrl(key);
  } catch (e) {
    console.error("[r2StorageService] r2UrlForKey failed:", e);
    return null;
  }
}
