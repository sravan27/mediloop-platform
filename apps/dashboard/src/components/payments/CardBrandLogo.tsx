import React from "react";
import { cn } from "@/lib/utils";

type CardBrandLogoProps = {
  brand: string | null;
  className?: string;
  /** dark = logo for light card surface; light = logo for dark gradient card. */
  variant?: "light" | "dark";
};

function normalizeBrand(brand: string | null): string {
  return brand?.toLowerCase().trim() ?? "";
}

export function CardBrandLogo({
  brand,
  className,
  variant = "light",
}: CardBrandLogoProps) {
  const normalized = normalizeBrand(brand);
  const onDarkCard = variant === "light";

  if (normalized === "visa") {
    return (
      <svg
        viewBox="0 0 48 16"
        className={cn("h-4 w-auto", className)}
        aria-label="Visa"
        role="img"
      >
        <text
          x="0"
          y="13"
          fill={onDarkCard ? "#ffffff" : "#1A1F71"}
          fontSize="15"
          fontWeight="700"
          fontStyle="italic"
          fontFamily="Arial, Helvetica, sans-serif"
        >
          VISA
        </text>
      </svg>
    );
  }

  if (normalized === "mastercard") {
    return (
      <svg
        viewBox="0 0 36 22"
        className={cn("h-5 w-auto", className)}
        aria-label="Mastercard"
        role="img"
      >
        <circle cx="13" cy="11" r="9" fill="#EB001B" />
        <circle cx="23" cy="11" r="9" fill="#F79E1B" />
        <path
          d="M18 4.8a9 9 0 0 0 0 12.4A9 9 0 0 0 18 4.8Z"
          fill="#FF5F00"
        />
      </svg>
    );
  }

  if (normalized === "amex" || normalized === "american express") {
    return (
      <svg
        viewBox="0 0 48 16"
        className={cn("h-4 w-auto", className)}
        aria-label="American Express"
        role="img"
      >
        <rect
          x="0"
          y="0"
          width="48"
          height="16"
          rx="2"
          fill={onDarkCard ? "rgba(255,255,255,0.15)" : "#006FCF"}
        />
        <text
          x="24"
          y="11.5"
          textAnchor="middle"
          fill="#ffffff"
          fontSize="7"
          fontWeight="700"
          fontFamily="Arial, Helvetica, sans-serif"
        >
          AMEX
        </text>
      </svg>
    );
  }

  return (
    <span
      className={cn(
        "text-xs font-semibold uppercase tracking-wide",
        onDarkCard ? "text-white/90" : "text-slate-700",
        className,
      )}
    >
      {brand ?? "Card"}
    </span>
  );
}
