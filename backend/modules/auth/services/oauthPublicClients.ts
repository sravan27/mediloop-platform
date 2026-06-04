/**
 * Static OAuth client allowlist for Mediloop public apps (PR-3).
 * No wildcard redirect URIs.
 */

export type OAuthPublicClient = {
  client_id: string;
  redirect_uris: readonly string[];
};

export const OAUTH_PUBLIC_CLIENTS: readonly OAuthPublicClient[] = [
  {
    client_id: "marketplace",
    redirect_uris: [
      "http://localhost:3004/auth/callback",
      "http://127.0.0.1:3004/auth/callback",
      "https://shop.mediloop.com/auth/callback",
    ],
  },
  // Future PRs: developers, careers, website
] as const;

export function getOAuthClient(clientId: string): OAuthPublicClient | undefined {
  return OAUTH_PUBLIC_CLIENTS.find((c) => c.client_id === clientId);
}

export function isRedirectUriAllowed(
  client: OAuthPublicClient,
  redirectUri: string,
): boolean {
  const normalized = redirectUri.trim();
  return client.redirect_uris.some((u) => u === normalized);
}
