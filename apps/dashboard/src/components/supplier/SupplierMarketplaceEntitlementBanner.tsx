import { Sparkles } from "lucide-react";
import { Card, CardContent } from "@/components/ui/card";
import type { SupplierMarketplaceEntitlements } from "@/services/supplierMarketplaceApi";

type Props = {
  entitlements: SupplierMarketplaceEntitlements | undefined;
  loading?: boolean;
};

export function SupplierMarketplaceEntitlementBanner({ entitlements, loading }: Props) {
  if (loading || !entitlements) return null;

  if (entitlements.enabled) {
    return (
      <Card className="border-emerald-200 bg-emerald-50/80" data-testid="supplier-marketplace-entitlement-enabled">
        <CardContent className="py-4">
          <p className="font-medium text-emerald-900">Supplier marketplace publishing is active</p>
          <p className="text-sm text-emerald-800/90">
            {entitlements.planName ?? "Your plan"} · {entitlements.currentPublishedListings}
            {entitlements.listingLimit != null
              ? ` / ${entitlements.listingLimit} published listings`
              : " published listings"}
          </p>
        </CardContent>
      </Card>
    );
  }

  return (
    <Card
      className="border-violet-200 bg-gradient-to-r from-violet-50 to-fuchsia-50"
      data-testid="supplier-marketplace-entitlement-disabled"
    >
      <CardContent className="flex flex-wrap items-center gap-4 py-4">
        <Sparkles className="h-5 w-5 shrink-0 text-violet-600" />
        <div>
          <p className="font-medium text-violet-950">Marketplace publishing is not enabled</p>
          <p className="text-sm text-violet-900/80">
            Request supplier marketplace publishing from Mediloop or upgrade your supplier plan.
            Compliance rules still apply — Rx, secured, and controlled products cannot be published.
          </p>
        </div>
      </CardContent>
    </Card>
  );
}
