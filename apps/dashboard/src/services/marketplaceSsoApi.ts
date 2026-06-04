const MAX_RETURN_TO_LENGTH = 2048;

const ALLOWED_PREFIXES = [
  "/products",
  "/categories",
  "/cart",
  "/account",
] as const;

export function safeMarketplaceReturnTo(
  raw: string | null | undefined,
  fallback = "/products",
): string {
  if (!raw || typeof raw !== "string") return fallback;
  const trimmed = raw.trim();
  if (!trimmed || trimmed.length > MAX_RETURN_TO_LENGTH) return fallback;

  let path: string;
  try {
    path = decodeURIComponent(trimmed);
  } catch {
    return fallback;
  }

  const lower = path.toLowerCase();
  if (
    !path.startsWith("/") ||
    path.startsWith("//") ||
    path.includes("://") ||
    path.includes("\\") ||
    lower.includes("javascript:") ||
    lower.includes("data:") ||
    lower.includes("vbscript:") ||
    /[\u0000-\u001F\u007F]/.test(path)
  ) {
    return fallback;
  }

  const allowed = ALLOWED_PREFIXES.some(
    (prefix) => path === prefix || path.startsWith(`${prefix}/`),
  );
  return allowed ? path : fallback;
}

function submitFormPost(url: string, fields: Record<string, string>): void {
  const form = document.createElement("form");
  form.method = "POST";
  form.action = url;
  for (const [key, value] of Object.entries(fields)) {
    const input = document.createElement("input");
    input.type = "hidden";
    input.name = key;
    input.value = value;
    form.appendChild(input);
  }
  document.body.appendChild(form);
  form.submit();
}

export type MarketplaceSsoLinkResponse = {
  redirect_url: string;
  code_ttl_seconds?: number;
};

export async function requestMarketplaceSsoLink(input: {
  apiBase: string;
  accessToken: string;
  redirectUri: string;
  codeChallenge: string;
  returnTo: string;
  state?: string;
}): Promise<MarketplaceSsoLinkResponse> {
  const res = await fetch(`${input.apiBase}/api/auth/oauth/authorize/link`, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      Authorization: `Bearer ${input.accessToken}`,
    },
    body: JSON.stringify({
      client_id: "marketplace",
      redirect_uri: input.redirectUri,
      response_type: "code",
      state: input.state ?? crypto.randomUUID(),
      code_challenge: input.codeChallenge,
      code_challenge_method: "S256",
      returnTo: input.returnTo,
    }),
  });

  const data = await res.json().catch(() => ({})) as Record<string, unknown>;
  if (!res.ok) {
    throw new Error(String(data.error ?? "Failed to start marketplace SSO"));
  }
  if (typeof data.redirect_url !== "string" || !data.redirect_url) {
    throw new Error("Invalid SSO link response");
  }
  return data as MarketplaceSsoLinkResponse;
}

export async function openMarketplaceSso(options?: {
  returnTo?: string;
  apiBase?: string;
  getAccessToken?: () => string | null;
  createPkcePair?: () => Promise<{ codeVerifier: string; codeChallenge: string }>;
  ssoCompleteUrl?: string;
  redirectUri?: string;
}): Promise<void> {
  const {
    returnTo = "/products",
    apiBase = "",
    getAccessToken = () => null,
    createPkcePair: createPair,
    ssoCompleteUrl,
    redirectUri,
  } = options ?? {};

  const safeReturnTo = safeMarketplaceReturnTo(returnTo);
  const token = getAccessToken();
  if (!token) {
    throw new Error("Not authenticated");
  }

  const { createPkcePair: defaultPkce } = await import("@/lib/oauthPkce");
  const { codeVerifier, codeChallenge } = await (createPair ?? defaultPkce)();

  const link = await requestMarketplaceSsoLink({
    apiBase,
    accessToken: token,
    redirectUri: redirectUri ?? "",
    codeChallenge,
    returnTo: safeReturnTo,
  });

  if (!ssoCompleteUrl) {
    throw new Error("Marketplace SSO complete URL is required");
  }

  submitFormPost(ssoCompleteUrl, {
    redirect_url: link.redirect_url,
    code_verifier: codeVerifier,
    returnTo: safeReturnTo,
  });
}

export { submitFormPost };
