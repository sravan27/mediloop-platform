import React from "react";
import { Gift, Star } from "lucide-react";
import { cn } from "@/lib/utils";
import type { LoyaltyStatus } from "@/hooks/loyalty/useLoyaltyStatus";
import {
  walletCardCompactClass,
  walletCardFullClass,
} from "@/components/payments/walletCardDimensions";
import {
  formatLoyaltyLevel,
  pointsToEuros,
  totalSpendableEuros,
} from "./loyaltyWalletConstants";

type LoyaltyWalletCardProps = {
  loyalty: LoyaltyStatus;
  className?: string;
  compact?: boolean;
  formatCurrency?: (amount: number) => string;
};

export function LoyaltyWalletCard({
  loyalty,
  className,
  compact = false,
  formatCurrency = (n) => `€${n.toFixed(2)}`,
}: LoyaltyWalletCardProps) {
  const pointsValue = pointsToEuros(loyalty.availablePoints);
  const spendable = totalSpendableEuros(
    loyalty.walletBalance,
    loyalty.availablePoints,
  );

  return (
    <div
      className={cn(
        "relative overflow-hidden rounded-2xl bg-gradient-to-br from-emerald-600 via-teal-600 to-cyan-700 text-white shadow-md",
        compact ? walletCardCompactClass : walletCardFullClass,
        className,
      )}
    >
      <div
        className="pointer-events-none absolute -right-6 -top-6 h-24 w-24 rounded-full bg-white/10"
        aria-hidden
      />

      <div className="relative flex h-full min-h-0 flex-col justify-between p-4">
        <div className="flex items-center justify-between gap-2">
          <div className="flex min-w-0 items-center gap-1.5">
            <Gift className="h-4 w-4 shrink-0 text-emerald-100" aria-hidden />
            <span className="truncate text-xs font-semibold sm:text-sm">
              Mediloop Rewards
            </span>
          </div>
          <span className="shrink-0 rounded-full bg-white/15 px-2 py-0.5 text-[9px] font-medium uppercase tracking-wide">
            {formatLoyaltyLevel(loyalty.currentLevel || loyalty.level)}
          </span>
        </div>

        <div className="py-0.5">
          <p className="text-[9px] uppercase tracking-wider text-white/60">
            Available to spend
          </p>
          <p
            className={cn(
              "font-bold tabular-nums leading-tight",
              compact ? "text-xl" : "text-2xl sm:text-3xl",
            )}
          >
            {formatCurrency(spendable)}
          </p>
        </div>

        <div className="grid grid-cols-2 gap-2 border-t border-white/15 pt-2">
          <div className="min-w-0">
            <p className="text-[9px] uppercase tracking-wider text-white/55">
              Wallet
            </p>
            <p className="truncate text-xs font-semibold tabular-nums sm:text-sm">
              {formatCurrency(loyalty.walletBalance)}
            </p>
          </div>
          <div className="min-w-0 text-right">
            <p className="flex items-center justify-end gap-0.5 text-[9px] uppercase tracking-wider text-white/55">
              <Star className="h-2.5 w-2.5 text-amber-200" aria-hidden />
              Points
            </p>
            <p className="truncate text-xs font-semibold tabular-nums sm:text-sm">
              {loyalty.availablePoints.toLocaleString()}
            </p>
            {!compact ? (
              <p className="truncate text-[9px] text-white/65 tabular-nums">
                ≈ {formatCurrency(pointsValue)}
              </p>
            ) : null}
          </div>
        </div>
      </div>
    </div>
  );
}
