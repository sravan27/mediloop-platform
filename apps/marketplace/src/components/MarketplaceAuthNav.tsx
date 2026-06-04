"use client";

import Link from "next/link";
import type { MarketplaceSession } from "@/lib/marketplaceSessionServer";

type Props = {
  session: MarketplaceSession;
  dashboardSignupUrl: string;
};

export function MarketplaceAuthNav({ session, dashboardSignupUrl }: Props) {
  if (session.authenticated && session.user) {
    return (
      <>
        <Link
          href="/account"
          className="text-gray-600 hover:text-ml-teal-700"
          data-testid="marketplace-nav-account"
        >
          My account
        </Link>
        <Link
          href="/account"
          className="text-gray-600 hover:text-ml-teal-700"
          data-testid="marketplace-nav-orders"
        >
          Orders
        </Link>
        <form action="/auth/logout" method="POST" className="inline">
          <input type="hidden" name="returnTo" value="/products" />
          <button
            type="submit"
            className="text-gray-600 hover:text-ml-teal-700"
            data-testid="marketplace-nav-signout"
          >
            Sign out
          </button>
        </form>
      </>
    );
  }

  return (
    <>
      <Link
        href="/auth/sso-start?returnTo=/products"
        className="text-gray-600 hover:text-ml-teal-700"
        data-testid="marketplace-nav-signin"
      >
        Sign in
      </Link>
      <a
        href={dashboardSignupUrl}
        className="text-gray-600 hover:text-ml-teal-700"
        data-testid="marketplace-nav-signup"
      >
        Create account
      </a>
    </>
  );
}
