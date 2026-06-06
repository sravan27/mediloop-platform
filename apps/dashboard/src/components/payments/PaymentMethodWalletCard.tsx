import React from "react";
import { cn } from "@/lib/utils";
import type { PatientPaymentMethod } from "@/services/paymentMethodsApi";
import {
  walletCardCompactClass,
  walletCardFullClass,
} from "./walletCardDimensions";
import { CardBrandLogo } from "./CardBrandLogo";
import {
  cardBrandStyle,
  cardDisplayLabel,
  cardholderName,
  formatExpiry,
  resolveCardTheme,
} from "./paymentMethodDisplay";

type PaymentMethodWalletCardProps = {
  method: PatientPaymentMethod;
  holderFallback?: string;
  className?: string;
  compact?: boolean;
  selected?: boolean;
  onClick?: () => void;
};

function PanDisplay({
  last4,
  light,
}: {
  last4: string | null;
  light: boolean;
}) {
  const digits = last4?.trim() || "????";
  const groups = ["••••", "••••", "••••", digits];

  return (
    <div
      className={cn(
        "flex items-center gap-1.5 whitespace-nowrap font-mono text-[13px] tabular-nums tracking-wide sm:gap-2 sm:text-sm",
        light ? "text-slate-800" : "text-white",
      )}
      aria-label={`Card ending in ${digits}`}
    >
      {groups.map((group, i) => (
        <span key={i}>{group}</span>
      ))}
    </div>
  );
}

export function PaymentMethodWalletCard({
  method,
  holderFallback = "CARDHOLDER",
  className,
  compact = false,
  selected = false,
  onClick,
}: PaymentMethodWalletCardProps) {
  const theme = resolveCardTheme(method);
  const style = cardBrandStyle(method.brand, theme);
  const interactive = Boolean(onClick);

  return (
    <button
      type="button"
      disabled={!interactive}
      onClick={onClick}
      className={cn(
        "relative overflow-hidden rounded-2xl text-left shadow-md transition-shadow",
        style.isLight
          ? cn("border", style.lightSurface, style.lightBorder, style.accent)
          : cn("text-white", `bg-gradient-to-br ${style.gradient}`),
        compact ? walletCardCompactClass : walletCardFullClass,
        interactive &&
          "cursor-pointer hover:shadow-lg focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-violet-400 focus-visible:ring-offset-2",
        !interactive && "cursor-default",
        selected && "ring-2 ring-violet-500 ring-offset-2",
        className,
      )}
    >
      <div
        className={cn(
          "pointer-events-none absolute -right-8 -top-8 h-32 w-32 rounded-full",
          style.isLight ? "bg-black/[0.03]" : "bg-white/10",
        )}
        aria-hidden
      />

      <div className="relative flex h-full min-h-0 flex-col justify-between p-4">
        <div className="flex items-start justify-between gap-2">
          <div className="min-w-0 flex-1">
            {method.nickname ? (
              <p
                className={cn(
                  "truncate text-[10px] font-medium uppercase tracking-wider sm:text-xs",
                  style.muted,
                )}
              >
                {cardDisplayLabel(method)}
              </p>
            ) : null}
            <div className="mt-1 flex items-center gap-2">
              <div className={cn("h-7 w-10 rounded-md", style.chip)} aria-hidden />
            </div>
          </div>
          <CardBrandLogo
            brand={method.brand}
            variant={style.logoVariant}
            className="shrink-0"
          />
        </div>

        <PanDisplay last4={method.last4} light={style.isLight} />

        <div className="flex items-end justify-between gap-2">
          <div className="min-w-0 flex-1">
            <p className={cn("text-[9px] uppercase tracking-wider", style.muted)}>
              Card holder
            </p>
            <p className={cn("truncate text-xs font-medium sm:text-sm", style.accent)}>
              {cardholderName(method, holderFallback)}
            </p>
          </div>
          <div className="shrink-0 text-right">
            <p className={cn("text-[9px] uppercase tracking-wider", style.muted)}>
              Expires
            </p>
            <p className={cn("text-xs font-medium sm:text-sm", style.accent)}>
              {formatExpiry(method.expMonth, method.expYear)}
            </p>
          </div>
        </div>

        {method.isDefault ? (
          <span
            className={cn(
              "absolute right-3 top-3 rounded-full px-2 py-0.5 text-[9px] font-medium uppercase tracking-wide backdrop-blur-sm",
              style.isLight
                ? "bg-violet-100 text-violet-800"
                : "bg-white/20 text-white",
            )}
          >
            Default
          </span>
        ) : null}
      </div>
    </button>
  );
}

export function AddPaymentMethodCard({
  onClick,
  disabled,
  className,
}: {
  onClick: () => void;
  disabled?: boolean;
  className?: string;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      disabled={disabled}
      className={cn(
        "flex flex-col items-center justify-center gap-2 rounded-2xl border-2 border-dashed border-violet-300/80 bg-violet-50/50 text-violet-700 transition-colors hover:border-violet-400 hover:bg-violet-50 disabled:opacity-60",
        walletCardCompactClass,
        className,
      )}
    >
      <span className="flex h-10 w-10 items-center justify-center rounded-full bg-violet-100 text-xl font-light">
        +
      </span>
      <span className="text-sm font-medium">Add card</span>
    </button>
  );
}
