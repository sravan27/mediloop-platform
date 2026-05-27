import { Link } from "react-router-dom";
import { Sparkles } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import type { PharmacyMarketplaceEntitlements } from "@/services/pharmacyMarketplaceApi";

type Props = {
  entitlements: PharmacyMarketplaceEntitlements | undefined;
  loading?: boolean;
};

export function MarketplaceEntitlementBanner({ entitlements, loading }: Props) {
  if (loading || !entitlements) return null;

  if (entitlements.enabled) {
    return (
      <Card className="border-emerald-200 bg-emerald-50/80">
        <CardContent className="flex flex-wrap items-center justify-between gap-3 py-4">
          <div>
            <p className="font-medium text-emerald-900">Marketplace publishing is active</p>
            <p className="text-sm text-emerald-800/90">
              {entitlements.planName ?? "Your plan"} ·{" "}
              {entitlements.currentPublishedListings}
              {entitlements.listingLimit != null
                ? ` / ${entitlements.listingLimit} published listings`
                : " published listings"}
            </p>
          </div>
        </CardContent>
      </Card>
    );
  }

  return (
    <Card className="border-violet-200 bg-gradient-to-r from-violet-50 to-fuchsia-50">
      <CardContent className="flex flex-wrap items-center justify-between gap-4 py-4">
        <div className="flex gap-3">
          <Sparkles className="mt-0.5 h-5 w-5 shrink-0 text-violet-600" />
          <div>
            <p className="font-medium text-violet-950">
              Marketplace publishing is available with Pharma Max
            </p>
            <p className="text-sm text-violet-900/80">
              Sell eligible parapharmacy products on the Mediloop marketplace. Compliance rules
              still apply — Rx and controlled products cannot be published.
            </p>
          </div>
        </div>
        <Button asChild className="bg-violet-600 hover:bg-violet-700">
          <Link to="/upgrade">View plans</Link>
        </Button>
      </CardContent>
    </Card>
  );
}
