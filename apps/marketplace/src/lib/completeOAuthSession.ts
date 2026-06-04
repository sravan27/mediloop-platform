import { getMediloopApiBase } from "@/lib/publicAppUrls";

export type OAuthTokenResponse = {
  access_token?: string;
  expires_in?: number;
  return_to?: string | null;
};

export async function exchangeAuthorizationCode(params: {
  code: string;
  redirectUri: string;
  codeVerifier: string;
}): Promise<OAuthTokenResponse> {
  const tokenRes = await fetch(`${getMediloopApiBase()}/api/auth/oauth/token`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      grant_type: "authorization_code",
      code: params.code,
      redirect_uri: params.redirectUri,
      client_id: "marketplace",
      code_verifier: params.codeVerifier,
    }),
  });

  if (!tokenRes.ok) {
    throw new Error("token_exchange_failed");
  }

  return (await tokenRes.json()) as OAuthTokenResponse;
}
