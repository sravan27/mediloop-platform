import { NextResponse } from "next/server";
import { cookies } from "next/headers";
import { createPkcePair } from "@/lib/oauthPkce";
import { getMediloopApiBase } from "@/lib/publicAppUrls";

const PKCE_COOKIE = "mediloop_oauth_pkce_verifier";
const STATE_COOKIE = "mediloop_oauth_state";
const COOKIE_MAX_AGE = 300;

export async function GET(request: Request) {
  const url = new URL(request.url);
  const returnTo = url.searchParams.get("returnTo")?.trim() || "/products";
  const safeReturnTo =
    returnTo.startsWith("/") && !returnTo.startsWith("//") && !returnTo.includes("://")
      ? returnTo
      : "/products";

  const redirectUri =
    `${url.origin}/auth/callback`;
  const { codeVerifier, codeChallenge } = await createPkcePair();
  const state = crypto.randomUUID();

  const cookieStore = await cookies();
  cookieStore.set(PKCE_COOKIE, codeVerifier, {
    httpOnly: true,
    secure: process.env.NODE_ENV === "production",
    sameSite: "lax",
    path: "/",
    maxAge: COOKIE_MAX_AGE,
  });
  cookieStore.set(STATE_COOKIE, state, {
    httpOnly: true,
    secure: process.env.NODE_ENV === "production",
    sameSite: "lax",
    path: "/",
    maxAge: COOKIE_MAX_AGE,
  });

  const authorize = new URL(`${getMediloopApiBase()}/api/auth/oauth/authorize`);
  authorize.searchParams.set("client_id", "marketplace");
  authorize.searchParams.set("redirect_uri", redirectUri);
  authorize.searchParams.set("response_type", "code");
  authorize.searchParams.set("state", state);
  authorize.searchParams.set("code_challenge", codeChallenge);
  authorize.searchParams.set("code_challenge_method", "S256");
  authorize.searchParams.set("returnTo", safeReturnTo);

  return NextResponse.redirect(authorize.toString());
}
