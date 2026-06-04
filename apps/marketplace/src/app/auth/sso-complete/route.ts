import { NextResponse } from "next/server";
import { cookies } from "next/headers";
import {
  MARKETPLACE_SESSION_COOKIE,
  marketplaceSessionCookieOptions,
} from "@/lib/marketplaceSession";
import { exchangeAuthorizationCode } from "@/lib/completeOAuthSession";
import { safeMarketplaceReturnTo } from "@/lib/safeReturnTo";
import { getMarketplaceSiteUrl } from "@/lib/publicAppUrls";

/**
 * Dashboard → shop handoff: receives OAuth callback params + PKCE verifier via POST
 * (cross-origin; verifier never in URL).
 */
export async function POST(request: Request) {
  const formData = await request.formData();
  const redirectUrlRaw = formData.get("redirect_url")?.toString()?.trim() ?? "";
  const codeVerifier = formData.get("code_verifier")?.toString()?.trim() ?? "";
  const returnToRaw = formData.get("returnTo")?.toString();

  if (!redirectUrlRaw || !codeVerifier) {
    return NextResponse.redirect(
      new URL("/products?auth_error=missing_sso_params", getMarketplaceSiteUrl()),
    );
  }

  let redirectUrl: URL;
  try {
    redirectUrl = new URL(redirectUrlRaw);
  } catch {
    return NextResponse.redirect(
      new URL("/products?auth_error=invalid_redirect_url", getMarketplaceSiteUrl()),
    );
  }

  const siteOrigin = new URL(getMarketplaceSiteUrl()).origin;
  if (redirectUrl.origin !== siteOrigin || redirectUrl.pathname !== "/auth/callback") {
    return NextResponse.redirect(
      new URL("/products?auth_error=invalid_redirect_url", getMarketplaceSiteUrl()),
    );
  }

  const code = redirectUrl.searchParams.get("code");
  if (!code) {
    return NextResponse.redirect(
      new URL("/products?auth_error=missing_code", getMarketplaceSiteUrl()),
    );
  }

  try {
    const data = await exchangeAuthorizationCode({
      code,
      redirectUri: redirectUrl.origin + redirectUrl.pathname,
      codeVerifier,
    });

    if (!data.access_token) {
      return NextResponse.redirect(
        new URL("/products?auth_error=no_access_token", getMarketplaceSiteUrl()),
      );
    }

    const destination = safeMarketplaceReturnTo(
      data.return_to ?? returnToRaw,
      safeMarketplaceReturnTo(returnToRaw),
    );

    const response = NextResponse.redirect(new URL(destination, siteOrigin));
    response.cookies.set(
      MARKETPLACE_SESSION_COOKIE,
      data.access_token,
      marketplaceSessionCookieOptions(data.expires_in ?? 86400),
    );

    const cookieStore = await cookies();
    cookieStore.delete("mediloop_oauth_pkce_verifier");
    cookieStore.delete("mediloop_oauth_state");

    return response;
  } catch {
    return NextResponse.redirect(
      new URL("/products?auth_error=token_exchange_failed", getMarketplaceSiteUrl()),
    );
  }
}
