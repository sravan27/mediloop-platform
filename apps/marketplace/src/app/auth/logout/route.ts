import { NextResponse } from "next/server";
import { cookies } from "next/headers";
import { MARKETPLACE_SESSION_COOKIE } from "@/lib/marketplaceSession";
import { getMediloopApiBase, getMarketplaceSiteUrl } from "@/lib/publicAppUrls";
import { safeMarketplaceReturnTo } from "@/lib/safeReturnTo";

export async function POST(request: Request) {
  const formData = await request.formData();
  const returnToRaw = formData.get("returnTo")?.toString();
  const destination = safeMarketplaceReturnTo(returnToRaw, "/products");
  const siteOrigin = new URL(getMarketplaceSiteUrl()).origin;

  const cookieStore = await cookies();
  const token = cookieStore.get(MARKETPLACE_SESSION_COOKIE)?.value;

  if (token) {
    try {
      await fetch(`${getMediloopApiBase()}/api/marketplace/auth/logout`, {
        method: "POST",
        headers: { Authorization: `Bearer ${token}` },
      });
    } catch {
      // Best-effort revoke; still clear local cookie.
    }
  }

  const response = NextResponse.redirect(new URL(destination, siteOrigin));
  response.cookies.set(MARKETPLACE_SESSION_COOKIE, "", {
    httpOnly: true,
    secure: process.env.NODE_ENV === "production",
    sameSite: "lax",
    path: "/",
    maxAge: 0,
  });
  return response;
}
