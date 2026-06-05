import Link from "next/link";
import { redirect } from "next/navigation";
import { getMarketplaceSession } from "@/lib/marketplaceSessionServer";

export const metadata = {
  title: "My account",
};

export default async function AccountPage() {
  const session = await getMarketplaceSession();

  if (!session.authenticated || !session.user) {
    redirect("/auth/sso-start?returnTo=/account");
  }

  return (
    <main className="mx-auto max-w-2xl px-6 py-10">
      <h1 className="text-2xl font-semibold text-gray-900">My account</h1>
      <p className="mt-2 text-sm text-gray-600">
        Marketplace account — no clinical or workspace data is shown here.
      </p>

      <section
        className="mt-8 rounded-lg border border-gray-200 bg-white p-6"
        data-testid="marketplace-account-profile"
      >
        <dl className="space-y-4 text-sm">
          <div>
            <dt className="font-medium text-gray-500">Display name</dt>
            <dd className="text-gray-900">
              {session.user.displayName ?? "—"}
            </dd>
          </div>
          <div>
            <dt className="font-medium text-gray-500">Email</dt>
            <dd className="text-gray-900">{session.user.email}</dd>
          </div>
          {session.marketplaceProfile ? (
            <div>
              <dt className="font-medium text-gray-500">Shop profile</dt>
              <dd className="text-gray-900">
                {session.marketplaceProfile.status} ·{" "}
                {session.marketplaceProfile.profileOrigin}
              </dd>
            </div>
          ) : null}
        </dl>
      </section>

      <p className="mt-6 text-sm text-gray-500">
        After checkout you can pay for your order with Stripe from the order detail page.
      </p>

      <div className="mt-6 flex flex-wrap gap-4">
        <Link href="/products" className="text-sm text-ml-teal-700 hover:underline">
          Browse products
        </Link>
        <Link href="/account/returns" className="text-sm text-ml-teal-700 hover:underline">
          My returns
        </Link>
        <Link href="/account/reviews" className="text-sm text-ml-teal-700 hover:underline">
          My reviews
        </Link>
        <Link href="/account/saved-products" className="text-sm text-ml-teal-700 hover:underline">
          Saved products
        </Link>
        <form action="/auth/logout" method="POST" className="inline">
          <input type="hidden" name="returnTo" value="/products" />
          <button
            type="submit"
            className="text-sm text-gray-600 hover:text-ml-teal-700"
            data-testid="marketplace-account-signout"
          >
            Sign out
          </button>
        </form>
      </div>
    </main>
  );
}
