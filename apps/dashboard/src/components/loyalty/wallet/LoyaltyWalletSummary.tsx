import React, { useState } from "react";
import { useNavigate } from "react-router-dom";
import { ChevronDown, ChevronUp, ExternalLink } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import {
  Collapsible,
  CollapsibleContent,
  CollapsibleTrigger,
} from "@/components/ui/collapsible";
import { useCurrency } from "@/contexts/CurrencyContext";
import { useLoyaltyStatus } from "@/hooks/loyalty/useLoyaltyStatus";
import { LoyaltyWalletCard } from "./LoyaltyWalletCard";
import { PointConversion } from "./PointConversion";
import {
  LOYALTY_POINTS_PER_EUR,
  pointsToEuros,
  totalSpendableEuros,
} from "./loyaltyWalletConstants";

type LoyaltyWalletSummaryProps = {
  variant?: "full" | "compact";
  showConversion?: boolean;
  /** Hide stat blocks when overview KPIs / carousel card already show them. */
  hideOverviewStats?: boolean;
  className?: string;
};

export function LoyaltyWalletSummary({
  variant = "full",
  showConversion = true,
  hideOverviewStats = false,
  className,
}: LoyaltyWalletSummaryProps) {
  const navigate = useNavigate();
  const { formatCurrency } = useCurrency();
  const loyalty = useLoyaltyStatus();
  const [conversionOpen, setConversionOpen] = useState(false);

  const pointsValue = pointsToEuros(loyalty.availablePoints);
  const spendable = totalSpendableEuros(loyalty.walletBalance, loyalty.availablePoints);

  if (variant === "compact") {
    return (
      <div className={className}>
        <Card className="border-slate-200/80 shadow-sm">
          <CardHeader className="pb-2">
            <div className="flex items-center justify-between gap-2">
              <CardTitle className="text-sm font-medium">
                {hideOverviewStats ? "Convert rewards" : "Rewards wallet"}
              </CardTitle>
              <Button
                type="button"
                variant="ghost"
                size="sm"
                className="h-8 text-emerald-700 hover:text-emerald-900"
                onClick={() => navigate("/referral")}
              >
                Program
                <ExternalLink className="ml-1 h-3.5 w-3.5" />
              </Button>
            </div>
          </CardHeader>
          <CardContent className="space-y-3">
            {!hideOverviewStats ? (
              <>
                <div>
                  <p className="text-xs text-muted-foreground">Available to spend</p>
                  <p className="text-2xl font-bold tabular-nums text-emerald-800">
                    {formatCurrency(spendable)}
                  </p>
                  <p className="mt-0.5 text-xs text-muted-foreground">
                    {formatCurrency(loyalty.walletBalance)} wallet +{" "}
                    {loyalty.availablePoints.toLocaleString()} pts (
                    {formatCurrency(pointsValue)})
                  </p>
                </div>

                <div className="grid grid-cols-2 gap-2 text-sm">
                  <div className="rounded-lg border border-slate-100 bg-slate-50/80 p-2.5">
                    <p className="text-xs text-muted-foreground">Wallet balance</p>
                    <p className="font-semibold tabular-nums">
                      {formatCurrency(loyalty.walletBalance)}
                    </p>
                  </div>
                  <div className="rounded-lg border border-slate-100 bg-slate-50/80 p-2.5">
                    <p className="text-xs text-muted-foreground">Points value</p>
                    <p className="font-semibold tabular-nums">
                      {formatCurrency(pointsValue)}
                    </p>
                    <p className="text-[10px] text-muted-foreground">
                      {LOYALTY_POINTS_PER_EUR} pts = €1
                    </p>
                  </div>
                </div>
              </>
            ) : (
              <p className="text-xs text-muted-foreground">
                Turn loyalty points into wallet credit — {LOYALTY_POINTS_PER_EUR}{" "}
                points = €1.00.
              </p>
            )}

            {showConversion && loyalty.availablePoints > 0 ? (
              <Collapsible open={conversionOpen} onOpenChange={setConversionOpen}>
                <CollapsibleTrigger asChild>
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    className="w-full border-emerald-200 text-emerald-800 hover:bg-emerald-50"
                  >
                    Convert points to wallet
                    {conversionOpen ? (
                      <ChevronUp className="ml-2 h-4 w-4" />
                    ) : (
                      <ChevronDown className="ml-2 h-4 w-4" />
                    )}
                  </Button>
                </CollapsibleTrigger>
                <CollapsibleContent className="pt-3">
                  <PointConversion
                    compact
                    idPrefix="payments-wallet"
                    onConverted={loyalty.refetch}
                  />
                </CollapsibleContent>
              </Collapsible>
            ) : hideOverviewStats && loyalty.availablePoints === 0 ? (
              <p className="rounded-lg border border-dashed border-slate-200 bg-slate-50/50 px-3 py-4 text-center text-xs text-muted-foreground">
                Earn points through the loyalty program, then convert them here.
              </p>
            ) : null}
          </CardContent>
        </Card>
      </div>
    );
  }

  return (
    <div className={`space-y-4 ${className ?? ""}`}>
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h2 className="text-lg font-semibold text-slate-900">Rewards wallet</h2>
          <p className="text-sm text-muted-foreground">
            Loyalty points and converted wallet funds for Mediloop purchases.
          </p>
        </div>
        <Button
          type="button"
          variant="outline"
          size="sm"
          onClick={() => navigate("/referral")}
        >
          Loyalty program
          <ExternalLink className="ml-2 h-4 w-4" />
        </Button>
      </div>

      <div className="flex justify-center sm:justify-start">
        <LoyaltyWalletCard loyalty={loyalty} formatCurrency={formatCurrency} />
      </div>

      {showConversion ? (
        <PointConversion onConverted={loyalty.refetch} />
      ) : null}
    </div>
  );
}
