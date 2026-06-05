import { redirect } from "next/navigation";
import { getMarketplaceSession } from "@/lib/marketplaceSessionServer";
import { MarketplacePaymentMethodsManager } from "@/components/MarketplacePaymentMethodsManager";

export const metadata = { title: "Payment methods" };

export default async function MarketplacePaymentMethodsPage() {
  const session = await getMarketplaceSession();
  if (!session.authenticated) {
    redirect("/auth/sso-start?returnTo=/account/payment-methods");
  }

  return (
    <main className="mx-auto max-w-2xl px-6 py-10">
      <MarketplacePaymentMethodsManager />
    </main>
  );
}
