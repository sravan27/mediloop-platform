import type { PatientPaymentMethod } from "@/services/paymentMethodsApi";

export type CardTheme = "dark" | "light";

export function brandLabel(brand: string | null): string {
  if (!brand) return "Card";
  const normalized = brand.toLowerCase();
  if (normalized === "visa") return "Visa";
  if (normalized === "mastercard") return "Mastercard";
  if (normalized === "amex" || normalized === "american express") return "Amex";
  return brand.charAt(0).toUpperCase() + brand.slice(1);
}

export function formatExpiry(
  expMonth: number | null,
  expYear: number | null,
): string {
  const month = expMonth != null ? String(expMonth).padStart(2, "0") : "??";
  const year = expYear != null ? String(expYear).slice(-2) : "??";
  return `${month}/${year}`;
}

export function maskedPan(last4: string | null): string {
  const digits = last4?.trim() || "????";
  return `•••• •••• •••• ${digits}`;
}

export type CardBrandStyle = {
  gradient: string;
  lightSurface: string;
  lightBorder: string;
  accent: string;
  muted: string;
  chip: string;
  logoVariant: "light" | "dark";
  isLight: boolean;
};

export function resolveCardTheme(method: PatientPaymentMethod): CardTheme {
  return method.cardTheme === "light" ? "light" : "dark";
}

export function cardBrandStyle(
  brand: string | null,
  theme: CardTheme = "dark",
): CardBrandStyle {
  const normalized = brand?.toLowerCase() ?? "";
  const isLight = theme === "light";

  const darkBase = {
    accent: "text-white/90",
    muted: "text-white/60",
    chip: "bg-amber-200/90",
    logoVariant: "light" as const,
    isLight: false,
    lightSurface: "",
    lightBorder: "",
  };

  const lightBase = {
    accent: "text-slate-800",
    muted: "text-slate-500",
    chip: "bg-amber-300/90",
    logoVariant: "dark" as const,
    isLight: true,
    gradient: "",
  };

  if (normalized === "visa") {
    return {
      ...(isLight ? lightBase : darkBase),
      gradient: isLight
        ? ""
        : "from-[#1a1f71] via-[#2d4db5] to-[#4f8cff]",
      lightSurface: isLight ? "bg-slate-50" : "",
      lightBorder: isLight ? "border-[#1a1f71]/20" : "",
    };
  }
  if (normalized === "mastercard") {
    return {
      ...(isLight ? lightBase : darkBase),
      gradient: isLight
        ? ""
        : "from-[#eb001b] via-[#f79e1b] to-[#ff5f00]",
      lightSurface: isLight ? "bg-orange-50/80" : "",
      lightBorder: isLight ? "border-orange-200" : "",
    };
  }
  if (normalized === "amex" || normalized === "american express") {
    return {
      ...(isLight ? lightBase : darkBase),
      gradient: isLight
        ? ""
        : "from-[#006fcf] via-[#009cde] to-[#00c4ff]",
      lightSurface: isLight ? "bg-sky-50/80" : "",
      lightBorder: isLight ? "border-sky-200" : "",
    };
  }
  return {
    ...(isLight ? lightBase : darkBase),
    gradient: isLight ? "" : "from-violet-600 via-purple-600 to-indigo-700",
    lightSurface: isLight ? "bg-violet-50/80" : "",
    lightBorder: isLight ? "border-violet-200" : "",
  };
}

export function cardholderName(
  method: PatientPaymentMethod,
  fallback: string,
): string {
  return (method.billingName?.trim() || fallback).toUpperCase();
}

export function cardDisplayLabel(method: PatientPaymentMethod): string {
  if (method.nickname?.trim()) return method.nickname.trim();
  return brandLabel(method.brand);
}
