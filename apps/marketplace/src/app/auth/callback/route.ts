import { NextResponse } from "next/server";
import { cookies } from "next/headers";
import {
  MARKETPLACE_SESSION_COOKIE,
  marketplaceSessionCookieOptions,
} from "@/lib/marketplaceSession";
import { exchangeAuthorizationCode } from "@/lib/completeOAuthSession";
import { safeMarketplaceReturnTo } from "@/lib/safeReturnTo";

const PKCE_COOKIE = "mediloop_oauth_pkce_verifier";
const STATE_COOKIE = "mediloop_oauth_state";

export async function GET(request: Request) {
  const url = new URL(request.url);
  const code = url.searchParams.get("code");
  const state = url.searchParams.get("state");
  const oauthError = url.searchParams.get("error");

  if (oauthError) {
    return NextResponse.redirect(
      new URL(`/products?auth_error=${encodeURIComponent(oauthError)}`, url.origin),
    );
  }

  if (!code || !state) {
    return NextResponse.redirect(
      new URL("/products?auth_error=missing_callback_params", url.origin),
    );
  }

  const cookieStore = await cookies();
  const expectedState = cookieStore.get(STATE_COOKIE)?.value;
  const codeVerifier = cookieStore.get(PKCE_COOKIE)?.value;

  if (!expectedState || state !== expectedState || !codeVerifier) {
    return NextResponse.redirect(
      new URL("/products?auth_error=invalid_state", url.origin),
    );
  }

  const redirectUri = `${url.origin}/auth/callback`;

  cookieStore.delete(PKCE_COOKIE);
  cookieStore.delete(STATE_COOKIE);

  try {
    const data = await exchangeAuthorizationCode({
      code,
      redirectUri,
      codeVerifier,
    });

    if (!data.access_token) {
      return NextResponse.redirect(
        new URL("/products?auth_error=no_access_token", url.origin),
      );
    }

    const destination = safeMarketplaceReturnTo(data.return_to);

    const response = NextResponse.redirect(new URL(destination, url.origin));
    response.cookies.set(
      MARKETPLACE_SESSION_COOKIE,
      data.access_token,
      marketplaceSessionCookieOptions(data.expires_in ?? 86400),
    );
    return response;
  } catch {
    return NextResponse.redirect(
      new URL("/products?auth_error=token_exchange_failed", url.origin),
    );
  }
}
