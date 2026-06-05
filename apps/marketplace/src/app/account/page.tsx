import Link from "next/link";
import { redirect } from "next/navigation";
import { Button, Card, CardContent } from "@mediloop/ui";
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

      <Card className="mt-8" data-testid="marketplace-account-profile">
        <CardContent className="pt-6">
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
        </CardContent>
      </Card>

      <p className="mt-6 text-sm text-gray-500">
        After checkout you can pay for your order with Stripe from the order detail page.
      </p>

      <div className="mt-6 flex flex-wrap gap-4">
        <Button variant="link" asChild className="h-auto p-0 text-sm">
          <Link href="/products">Browse products</Link>
        </Button>
        <Button variant="link" asChild className="h-auto p-0 text-sm">
          <Link href="/account/returns">My returns</Link>
        </Button>
        <Button variant="link" asChild className="h-auto p-0 text-sm">
          <Link href="/account/reviews">My reviews</Link>
        </Button>
        <Button variant="link" asChild className="h-auto p-0 text-sm">
          <Link href="/account/saved-products">Saved products</Link>
        </Button>
        <Button variant="link" asChild className="h-auto p-0 text-sm">
          <Link href="/account/subscriptions">Subscriptions</Link>
        </Button>
        <Button variant="link" asChild className="h-auto p-0 text-sm">
          <Link href="/account/payment-methods">Payment methods</Link>
        </Button>
        <form action="/auth/logout" method="POST" className="inline">
          <input type="hidden" name="returnTo" value="/products" />
          <Button
            type="submit"
            variant="ghost"
            className="h-auto p-0 text-sm text-gray-600 hover:text-primary"
            data-testid="marketplace-account-signout"
          >
            Sign out
          </Button>
        </form>
      </div>
    </main>
  );
}
